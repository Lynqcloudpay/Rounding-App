import {
  parseCustomHeaders,
  validateGatewayBaseUrl,
} from './anthropic.js';

const OPENROUTER_DEFAULT_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

export function normalizeOpenAIChatUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return OPENROUTER_DEFAULT_CHAT_URL;
  u = u.replace(/^(?:export\s+(?:OPENAI_BASE_URL|OPENROUTER_BASE_URL|OPENAI_API_BASE|NVIDIA_BASE_URL|NVIDIA_API_BASE)|base_url)\s*=\s*/i, '').trim();
  u = u.replace(/^["']+|["']+$/g, '').trim().replace(/\/+$/, '');
  if (!u) return OPENROUTER_DEFAULT_CHAT_URL;
  if (/\/chat\/completions$/i.test(u)) {
    return u;
  }
  if (/^https?:\/\/integrate\.api\.nvidia\.com$/i.test(u)) {
    return u + '/v1/chat/completions';
  }
  return u + '/chat/completions';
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
    messages,
    temperature,
    max_tokens,
    response_format,
    chat_template_kwargs,
    stream,
  } = body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: { message: 'messages array is required.' } });
    return;
  }

  let targetUrl;
  try {
    const normalized = normalizeOpenAIChatUrl(baseURL);
    validateGatewayBaseUrl(normalized);
    targetUrl = normalized;
  } catch (err) {
    res.status(400).json({ error: { message: err.message } });
    return;
  }

  const cleanKey = String(apiKey || '').trim();
  const hdrs = parseCustomHeaders(customHeaders, targetUrl);
  if (!cleanKey && Object.keys(hdrs).length === 0) {
    res.status(400).json({ error: { message: 'Provide an API key or gateway custom header.' } });
    return;
  }

  const lowerKeys = Object.keys(hdrs).map((k) => k.toLowerCase());
  const headers = { 'Content-Type': 'application/json' };
  if (cleanKey && !lowerKeys.includes('authorization')) {
    headers.Authorization = 'Bearer ' + cleanKey;
  }
  if (/openrouter\.ai/i.test(targetUrl)) {
    if (!lowerKeys.includes('http-referer')) headers['HTTP-Referer'] = 'https://rounding-list-app.vercel.app';
    if (!lowerKeys.includes('x-title')) headers['X-Title'] = 'Rounding List';
  }
  Object.assign(headers, hdrs);

  const buildPayload = (includeResponseFormat, includeTemplateKwargs) => {
    const payload = {
      model: String(model || 'google/gemini-2.5-flash').trim() || 'google/gemini-2.5-flash',
      messages,
      stream: Boolean(stream) && false,
    };
    if (typeof temperature === 'number') payload.temperature = temperature;
    if (max_tokens) payload.max_tokens = Number(max_tokens);
    if (includeResponseFormat && response_format) payload.response_format = response_format;
    if (includeTemplateKwargs && chat_template_kwargs && typeof chat_template_kwargs === 'object') {
      payload.chat_template_kwargs = chat_template_kwargs;
    }
    return JSON.stringify(payload);
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 58000);
    let upstream;
    try {
      upstream = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: buildPayload(true, true),
        signal: controller.signal,
      });
      if (upstream.status === 400 && (response_format || chat_template_kwargs)) {
        const preview = await upstream.text();
        if (/chat_template_kwargs|enable_thinking|response_format|json_object|structured|not supported|unsupported|unknown|unrecognized|extra/i.test(preview)) {
          let keepRf = Boolean(response_format) && !/response_format|json_object|structured/i.test(preview);
          let keepTk = Boolean(chat_template_kwargs) && !/chat_template_kwargs|enable_thinking|extra/i.test(preview);
          if (keepRf === Boolean(response_format) && keepTk === Boolean(chat_template_kwargs)) {
            keepRf = false;
            keepTk = false;
          }
          upstream = await fetch(targetUrl, {
            method: 'POST',
            headers,
            body: buildPayload(keepRf, keepTk),
            signal: controller.signal,
          });
        } else {
          let parsed = null;
          try { parsed = JSON.parse(preview); } catch {}
          res.status(400).json(parsed || { error: { message: preview.slice(0, 300) } });
          return;
        }
      }
    } finally {
      clearTimeout(timer);
    }

    const text = await upstream.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!upstream.ok) {
      res.status(upstream.status).json(parsed || { error: { message: text.slice(0, 300) } });
      return;
    }
    res.status(200).json(parsed || {});
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    const status = isAbort ? 504 : 502;
    const message = isAbort
      ? 'Timed out after 58s waiting for the model. For NVIDIA Ultra/Super, keep "Fast direct mode" checked in AI Key settings or try a faster model (e.g. nvidia/nemotron-3.5-super-vl-120b-a12b or z-ai/glm-5.3-flash).'
      : (err?.message || 'OpenAI gateway request failed.');
    res.status(status).json({ error: { message } });
  }
}
