import Anthropic from '@anthropic-ai/sdk';
import net from 'node:net';

const ANTHROPIC_DEFAULT_BASE_URL = 'https://api.anthropic.com';
const ANTHROPIC_VERSION = '2023-06-01';

export function normalizeAnthropicBaseUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return ANTHROPIC_DEFAULT_BASE_URL;
  u = u.replace(/^(?:export\s+ANTHROPIC_BASE_URL|base_url)\s*=\s*/i, '').trim();
  u = u.replace(/^["']+|["']+$/g, '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/v1\/messages$/i, '');
  u = u.replace(/\/v1$/i, '');
  u = u.replace(/\/+$/, '');
  return u || ANTHROPIC_DEFAULT_BASE_URL;
}

export function isPrivateOrLocalHostname(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVer === 6) {
    if (host === '::' || host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
    if (host.startsWith('::ffff:')) {
      return isPrivateOrLocalHostname(host.slice(7));
    }
  }
  return false;
}

export function validateGatewayBaseUrl(rawBaseUrl) {
  const normalized = normalizeAnthropicBaseUrl(rawBaseUrl);
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Invalid Anthropic base URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Gateway base URL must use https://.');
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error('Gateway host is not allowed.');
  }
  return normalized;
}

export function parseCustomHeaders(raw, baseURL = '') {
  const out = {};
  if (!raw) return out;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      const name = String(k || '').trim();
      const val = String(v ?? '').trim().replace(/^["']+|["']+$/g, '').trim();
      if (name && val) out[name] = val;
    }
    return out;
  }
  let s = String(raw).trim();
  if (!s) return out;
  s = s.replace(/^(?:export\s+ANTHROPIC_CUSTOM_HEADERS|default_headers)\s*=\s*/i, '').trim();
  s = s.replace(/^["']+|["']+$/g, '').trim();
  if (s.startsWith('{')) {
    try {
      const obj = JSON.parse(s);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return parseCustomHeaders(obj, baseURL);
      }
    } catch {
      try {
        const obj2 = JSON.parse(s.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"'));
        if (obj2 && typeof obj2 === 'object' && !Array.isArray(obj2)) {
          return parseCustomHeaders(obj2, baseURL);
        }
      } catch {
        // fall through to line-by-line parsing
      }
    }
  }
  for (const line of s.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let idx = trimmed.indexOf(':');
    if (idx <= 0) idx = trimmed.indexOf('=');
    if (idx > 0) {
      const name = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim().replace(/^["']+|["']+$/g, '').trim();
      if (name && val) out[name] = val;
    } else if (/charterward/i.test(String(baseURL || '')) && !/\s/.test(trimmed)) {
      out['x-charterward-key'] = trimmed;
    }
  }
  return out;
}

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

  const {
    baseURL,
    apiKey,
    customHeaders,
    model,
    max_tokens,
    temperature,
    system,
    messages,
  } = body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: { message: 'messages array is required.' } });
    return;
  }

  let normalizedBaseURL;
  try {
    normalizedBaseURL = validateGatewayBaseUrl(baseURL);
  } catch (err) {
    res.status(400).json({ error: { message: err.message } });
    return;
  }

  const cleanKey = String(apiKey || '').trim();
  const hdrs = parseCustomHeaders(customHeaders, normalizedBaseURL);
  if (!cleanKey && Object.keys(hdrs).length === 0) {
    res.status(400).json({ error: { message: 'Provide an Anthropic API key or gateway custom header.' } });
    return;
  }

  const hasCustomAuth = Object.keys(hdrs).some((k) => k.toLowerCase() === 'authorization');
  const hasCustomXApiKey = Object.keys(hdrs).some((k) => k.toLowerCase() === 'x-api-key');
  const hasCustomVersion = Object.keys(hdrs).some((k) => k.toLowerCase() === 'anthropic-version');

  const defaultHeaders = { ...hdrs };
  if (!hasCustomVersion) defaultHeaders['anthropic-version'] = ANTHROPIC_VERSION;
  if (cleanKey && !hasCustomXApiKey) defaultHeaders['x-api-key'] = cleanKey;
  if (!hasCustomAuth) defaultHeaders.authorization = null;

  try {
    const client = new Anthropic({
      apiKey: cleanKey || 'gateway-managed',
      baseURL: normalizedBaseURL,
      defaultHeaders,
      maxRetries: 0,
      timeout: 55000,
    });
    const params = {
      model: String(model || 'claude-sonnet-4-5').trim() || 'claude-sonnet-4-5',
      max_tokens: Number(max_tokens) || 4096,
      messages,
    };
    if (typeof temperature === 'number') params.temperature = temperature;
    if (system) params.system = system;

    const response = await client.messages.create(params);
    res.status(200).json(response);
  } catch (err) {
    const status = Number(err?.status) || 502;
    const message =
      err?.error?.error?.message ||
      err?.apiMessage ||
      err?.message ||
      'Anthropic gateway request failed.';
    res.status(status).json({ error: { message } });
  }
}
