// Encrypted sync relay. The server only ever stores opaque AES-GCM ciphertext produced on the
// user's devices; it cannot read patient data. See docs/superpowers/specs/2026-12-04-encrypted-sync-design.md
import { createHash } from 'node:crypto';

const MAX_CT_BYTES = 3 * 1024 * 1024;
const PAIR_TTL_MS = 10 * 60 * 1000;
const HEX32 = /^[a-f0-9]{32}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const PAIR_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const B64 = /^[A-Za-z0-9+/=_-]+$/;

// Vercel Blob was considered and rejected: its Hobby quota (2,000 writes / 10,000 reads a month) is too small.
const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');

// ---------------------------------------------------------------- storage adapters
// Vercel Blob in production; an in-memory map when no token is configured (local tests only).
export function memoryStore() {
  const m = new Map();
  let n = 0;
  return {
    kind: 'memory',
    async read(path) {
      const v = m.get(path);
      return v ? { body: v.body, etag: v.etag, uploadedAt: v.uploadedAt } : null;
    },
    async write(path, body, ifMatch) {
      const cur = m.get(path);
      if (ifMatch !== undefined && ifMatch !== null) {
        if (!cur || cur.etag !== ifMatch) { const e = new Error('precondition'); e.code = 'PRECONDITION'; throw e; }
      }
      const etag = 'm' + (++n);
      m.set(path, { body, etag, uploadedAt: Date.now() });
      return { etag };
    },
    async remove(path) { m.delete(path); },
    _map: m
  };
}

// Service-account keys get pasted into env vars in several shapes: with literal "\n", wrapped in
// quotes, as a whole JSON value, or base64-encoded. Accept all of them.
export function normalizePrivateKey(raw) {
  let k = String(raw || '').trim();
  if (/^["']/.test(k) && /["']$/.test(k)) k = k.slice(1, -1);
  if (k.startsWith('{')) { try { k = JSON.parse(k).private_key || k; } catch (_) {} }
  if (!k.includes('BEGIN')) { try { const d = Buffer.from(k, 'base64').toString('utf8'); if (d.includes('BEGIN')) k = d; } catch (_) {} }
  // "\n", "\\n" (double-escaped), and stray backslashes or "\r" all occur in pasted keys
  return k.replace(/\\+r/g, '').replace(/\\+n/g, '\n').replace(/\r/g, '').replace(/\\/g, '');
}

// Firestore (firebase-admin). One document per stored path; the etag is the document's update
// time, and conditional writes use Firestore's lastUpdateTime precondition (compare-and-swap).
export async function firestoreStore(env) {
  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const { getFirestore, Timestamp } = await import('firebase-admin/firestore');
  const shape = (v) => { const x = String(v || ''); return { len: x.length, begin: x.includes('BEGIN'), end: x.includes('END PRIVATE'), litNL: (x.match(/\\n/g) || []).length, realNL: (x.match(/\n/g) || []).length, quoted: /^["']/.test(x.trim()), json: x.trim().startsWith('{') }; };
  let app;
  try {
  app = getApps().length ? getApps()[0] : initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: normalizePrivateKey(env.FIREBASE_PRIVATE_KEY)
    })
  });
  } catch (e) {
    // diagnostic: shape of the configured credentials only (never their content)
    let parse = 'ok';
    try { (await import('node:crypto')).createPrivateKey(normalizePrivateKey(env.FIREBASE_PRIVATE_KEY)); } catch (pe) { parse = String(pe.code || '') + ' ' + String(pe.message || '').slice(0, 160); }
    const nk = normalizePrivateKey(env.FIREBASE_PRIVATE_KEY);
    const header = (nk.match(/-----BEGIN ([A-Z ]+)-----/) || [])[1] || '?';
    const body = nk.replace(/-----[^-]+-----/g, '');
    const odd = body.replace(/[A-Za-z0-9+\/=\n]/g, '');
    console.error('[sync] key parse:', parse, '| header:', header, '| unexpected chars:', JSON.stringify([...new Set(odd)].map(c => c.charCodeAt(0))), '| base64 chars:', body.replace(/[^A-Za-z0-9+\/=]/g, '').length);
    console.error('[sync] firebase init failed; key shape', JSON.stringify(shape(env.FIREBASE_PRIVATE_KEY)), 'normalized', JSON.stringify(shape(normalizePrivateKey(env.FIREBASE_PRIVATE_KEY))), 'email', /@.+\.iam\.gserviceaccount\.com$/.test(String(env.FIREBASE_CLIENT_EMAIL || '').trim()), 'project len', String(env.FIREBASE_PROJECT_ID || '').length);
    _store = null;
    throw e;
  }
  const db = getFirestore(app);
  const col = db.collection('rl_sync');
  const ref = (path) => col.doc(String(path).replace(/\//g, '__'));
  const tag = (ts) => ts ? ts.seconds + '.' + ts.nanoseconds : null;
  const untag = (e) => { const [s, n] = String(e).split('.'); return new Timestamp(Number(s), Number(n)); };
  return {
    kind: 'firestore',
    async read(path) {
      const snap = await ref(path).get();
      if (!snap.exists) return null;
      const d = snap.data();
      return { body: d.body, etag: tag(snap.updateTime), uploadedAt: snap.updateTime.toMillis() };
    },
    async write(path, body, ifMatch) {
      try {
        const r = (ifMatch !== undefined && ifMatch !== null)
          ? await ref(path).update({ body }, { lastUpdateTime: untag(ifMatch) })
          : await ref(path).set({ body });
        return { etag: tag(r.writeTime) };
      } catch (e) {
        // 9 = FAILED_PRECONDITION, 5 = NOT_FOUND (document deleted meanwhile)
        if (e && (e.code === 9 || e.code === 5)) { const err = new Error('precondition'); err.code = 'PRECONDITION'; throw err; }
        throw e;
      }
    },
    async remove(path) { await ref(path).delete(); }
  };
}

let _store = null;
async function getStore() {
  if (_store) return _store;
  const env = process.env;
  _store = (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) ? await firestoreStore(env) : memoryStore();
  return _store;
}

// ---------------------------------------------------------------- core logic (store-agnostic)
export async function handleSync(store, body) {
  const op = String(body && body.op || '');
  const now = Date.now();

  if (op === 'push' || op === 'pull' || op === 'forget') {
    const vault = String(body.vault || '');
    const token = String(body.token || '');
    if (!HEX32.test(vault) || !HEX64.test(token)) return [400, { error: 'bad vault or token' }];
    const base = `sync/${vault}`;
    const authRec = await store.read(`${base}/auth.json`);
    const tokenHash = sha256(token);
    if (authRec) {
      let stored = '';
      try { stored = JSON.parse(authRec.body).tokenHash; } catch (_) {}
      if (stored !== tokenHash) return [403, { error: 'forbidden' }];
    } else if (op === 'pull' || op === 'forget') {
      return [200, { empty: true }];
    } else {
      await store.write(`${base}/auth.json`, JSON.stringify({ tokenHash, created: now }));
    }

    if (op === 'forget') {
      await store.remove(`${base}/data.json`);
      await store.remove(`${base}/auth.json`);
      return [200, { forgotten: true }];
    }
    if (op === 'pull') {
      const rec = await store.read(`${base}/data.json`);
      if (!rec) return [200, { empty: true }];
      if (body.etag && body.etag === rec.etag) return [200, { unchanged: true, etag: rec.etag }];
      let parsed;
      try { parsed = JSON.parse(rec.body); } catch (_) { return [500, { error: 'corrupt' }]; }
      return [200, { etag: rec.etag, iv: parsed.iv, ct: parsed.ct, at: rec.uploadedAt }];
    }

    // push
    const iv = String(body.iv || ''), ct = String(body.ct || '');
    if (!B64.test(iv) || !B64.test(ct) || iv.length > 64) return [400, { error: 'bad payload' }];
    if (ct.length > MAX_CT_BYTES) return [413, { error: 'too large' }];
    const existing = await store.read(`${base}/data.json`);
    const baseEtag = body.baseEtag ? String(body.baseEtag) : null;
    if (existing && baseEtag !== existing.etag) return [409, { error: 'conflict', etag: existing.etag }];
    try {
      const r = await store.write(`${base}/data.json`, JSON.stringify({ iv, ct }), existing ? existing.etag : undefined);
      return [200, { etag: r.etag }];
    } catch (e) {
      if (e.code === 'PRECONDITION') return [409, { error: 'conflict' }];
      throw e;
    }
  }

  if (op === 'pair-offer' || op === 'pair-get' || op === 'pair-answer' || op === 'pair-poll') {
    const code = String(body.code || '').toUpperCase();
    if (!PAIR_CODE.test(code)) return [400, { error: 'bad code' }];
    const offerPath = `pair/${code}/offer.json`;
    const answerPath = `pair/${code}/answer.json`;
    const readFresh = async (p) => {
      const r = await store.read(p);
      if (!r) return null;
      let j; try { j = JSON.parse(r.body); } catch (_) { return null; }
      if (!j.at || now - j.at > PAIR_TTL_MS) { await store.remove(p); return null; }
      return j;
    };

    if (op === 'pair-offer') {
      const pub = String(body.pub || '');
      if (!B64.test(pub) || pub.length > 200) return [400, { error: 'bad key' }];
      if (await readFresh(offerPath)) return [409, { error: 'code in use' }];
      await store.remove(answerPath);
      await store.write(offerPath, JSON.stringify({ pub, at: now }));
      return [200, { ok: true, ttlMs: PAIR_TTL_MS }];
    }
    if (op === 'pair-get') {
      const o = await readFresh(offerPath);
      if (!o) return [404, { error: 'no such code (expired?)' }];
      return [200, { pub: o.pub }];
    }
    if (op === 'pair-answer') {
      const o = await readFresh(offerPath);
      if (!o) return [404, { error: 'no such code (expired?)' }];
      if (await readFresh(answerPath)) return [409, { error: 'already answered' }];
      const pub = String(body.pub || ''), iv = String(body.iv || ''), ct = String(body.ct || '');
      if (![pub, iv, ct].every(x => B64.test(x) && x.length < 2000)) return [400, { error: 'bad payload' }];
      await store.write(answerPath, JSON.stringify({ pub, iv, ct, at: now }));
      return [200, { ok: true }];
    }
    // pair-poll
    const a = await readFresh(answerPath);
    if (!a) return [200, { pending: true }];
    await store.remove(answerPath);
    await store.remove(offerPath);
    return [200, { pub: a.pub, iv: a.iv, ct: a.ct }];
  }

  return [400, { error: 'unknown op' }];
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_CT_BYTES + 64 * 1024) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function op0(req) { try { return String((req.body && req.body.op) || '?').slice(0, 20); } catch (_) { return '?'; } }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Only ciphertext and a vault-specific token cross this endpoint, so any origin may call it
  // (the app is also served from surge.sh and from local dev servers).
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  try {
    const body = await readJsonBody(req);
    const store = await getStore();
    const [status, payload] = await handleSync(store, body);
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
  } catch (e) {
    // log only the error type, never request content (it is ciphertext anyway, but stay minimal)
    console.error('[sync] ' + op0(req) + ' failed:', e && e.name, e && e.code, String(e && e.message || '').slice(0, 300));
    res.statusCode = e.status || 500;
    res.setHeader('Content-Type', 'application/json');
    // never echo request content back
    res.end(JSON.stringify({ error: e.status === 413 ? 'too large' : 'server error' }));
  }
}
