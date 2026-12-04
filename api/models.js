import {
  parseCustomHeaders,
  validateGatewayBaseUrl,
} from './anthropic.js';
import {
  normalizeOpenAIChatUrl,
} from './openai.js';

const ANTHROPIC_DEFAULT_BASE_URL = 'https://api.anthropic.com';
const ANTHROPIC_VERSION = '2023-06-01';
const NVIDIA_DEFAULT_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const OPENROUTER_DEFAULT_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OLLAMA_MODELS_URL = 'https://ollama.com/v1/models';

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'X-Rounding-Proxy');
  res.setHeader('X-Rounding-Proxy', '1');
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function makeStatusError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function resolveModelsRequest({ provider, baseURL, apiKey, customHeaders } = {}) {
  const prov = String(provider || '').trim().toLowerCase();
  const cleanKey = String(apiKey || '').trim();

  if (prov === 'anthropic') {
    const normBase = validateGatewayBaseUrl(baseURL || ANTHROPIC_DEFAULT_BASE_URL);
    const targetUrl = normBase + '/v1/models?limit=100';
    const hdrs = parseCustomHeaders(customHeaders, normBase);
    if (!cleanKey && Object.keys(hdrs).length === 0) {
      throw makeStatusError('Provide an Anthropic API key or gateway header to fetch live models.', 400);
    }
    const lowerKeys = Object.keys(hdrs).map((k) => k.toLowerCase());
    const headers = { Accept: 'application/json', ...hdrs };
    if (!lowerKeys.includes('anthropic-version')) {
      headers['anthropic-version'] = ANTHROPIC_VERSION;
    }
    if (cleanKey && !lowerKeys.includes('x-api-key')) {
      headers['x-api-key'] = cleanKey;
    }
    return { provider: prov, targetUrl, headers };
  }

  if (prov === 'nvidia') {
    const chatUrl = normalizeOpenAIChatUrl(baseURL || NVIDIA_DEFAULT_CHAT_URL);
    validateGatewayBaseUrl(chatUrl);
    const targetUrl = chatUrl.replace(/\/chat\/completions$/i, '/models');
    const headers = { Accept: 'application/json' };
    if (cleanKey) {
      headers.Authorization = 'Bearer ' + cleanKey;
    }
    return { provider: prov, targetUrl, headers };
  }

  if (prov === 'openrouter') {
    const chatUrl = normalizeOpenAIChatUrl(baseURL || OPENROUTER_DEFAULT_CHAT_URL);
    validateGatewayBaseUrl(chatUrl);
    const targetUrl = chatUrl.replace(/\/chat\/completions$/i, '/models');
    const hdrs = parseCustomHeaders(customHeaders, targetUrl);
    const lowerKeys = Object.keys(hdrs).map((k) => k.toLowerCase());
    const headers = { Accept: 'application/json' };
    if (cleanKey && !lowerKeys.includes('authorization')) {
      headers.Authorization = 'Bearer ' + cleanKey;
    }
    Object.assign(headers, hdrs);
    return { provider: prov, targetUrl, headers };
  }

  if (prov === 'ollama') {
    const headers = { Accept: 'application/json' };
    if (cleanKey) {
      headers.Authorization = 'Bearer ' + cleanKey;
    }
    return { provider: prov, targetUrl: OLLAMA_MODELS_URL, headers };
  }

  throw makeStatusError('Unsupported provider.', 400);
}

export function normalizeModelsPayload(parsed) {
  const rawList = Array.isArray(parsed?.data)
    ? parsed.data
    : (Array.isArray(parsed?.models) ? parsed.models : []);
  const seen = new Set();
  const models = [];
  for (const m of rawList) {
    const id = String(m?.id || m?.model || m?.name || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = String(m?.display_name || (m?.name && m.name !== id ? m.name : '') || '').trim();
    const free = /:free$/i.test(id)
      || (!!m?.pricing && String(m.pricing.prompt) === '0' && String(m.pricing.completion) === '0');
    models.push({ id, name, free });
  }
  return models;
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: 'Method not allowed. Use POST.' } });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    res.status(400).json({ error: { message: 'Invalid JSON request body.' } });
    return;
  }

  let resolved;
  try {
    resolved = resolveModelsRequest(body || {});
  } catch (err) {
    res.status(Number(err?.status) || 400).json({ error: { message: err?.message || 'Invalid models request.' } });
    return;
  }

  const { provider, targetUrl, headers } = resolved;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let upstream;
    try {
      upstream = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const text = await upstream.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!upstream.ok) {
      const msg = parsed?.error?.message || parsed?.message || text.slice(0, 300) || ('HTTP ' + upstream.status);
      res.status(upstream.status).json({ error: { message: msg } });
      return;
    }

    const models = normalizeModelsPayload(parsed);
    res.status(200).json({ provider, url: targetUrl, models });
  } catch (err) {
    const status = err?.name === 'AbortError' ? 504 : 502;
    res.status(status).json({ error: { message: err?.message || 'Could not fetch models list.' } });
  }
}
