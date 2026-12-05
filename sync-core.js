/**
 * End-to-end encrypted sync for the Rounding List (browser + Node 20+ via WebCrypto).
 * The relay server only ever sees AES-GCM ciphertext. Design:
 * docs/superpowers/specs/2026-12-04-encrypted-sync-design.md
 * UMD: window.RLSync in browsers, module.exports in CommonJS.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RLSync = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const TOMB_TTL_MS = 30 * 864e5;
  const PAIR_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1

  // ---------------------------------------------------------------- encoding helpers
  function b64(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(String(str));
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function hex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function randomBytes(n) {
    const u = new Uint8Array(n);
    globalThis.crypto.getRandomValues(u);
    return u;
  }
  // Stable stringify (sorted keys) so the same record hashes the same on every device
  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  }
  function fnv(str) {
    let h1 = 0x811c9dc5, h2 = 0x01000193 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }
  const hashRec = (r) => fnv(stable(r));

  // ---------------------------------------------------------------- vault keys
  function newVaultKey() {
    return b64(randomBytes(32));
  }
  async function deriveVault(rawKeyB64) {
    const raw = unb64(rawKeyB64);
    if (raw.length !== 32) throw new Error('bad vault key');
    const idHash = await subtle.digest('SHA-256', enc.encode('rl-vault-v1|' + rawKeyB64));
    const hmacKey = await subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const token = hex(await subtle.sign('HMAC', hmacKey, enc.encode('rl-token-v1')));
    const aesKey = await subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    return { vault: hex(idHash).slice(0, 32), token, aesKey };
  }
  const canGzip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  async function streamBytes(bytes, stream) {
    const out = await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
    return new Uint8Array(out);
  }
  // gzip before encrypting (lists with weeks of logs compress ~8x); JSON never starts with 0x1f 0x8b
  async function encryptJSON(aesKey, obj) {
    let pt = enc.encode(JSON.stringify(obj));
    if (canGzip) pt = await streamBytes(pt, new CompressionStream('gzip'));
    const iv = randomBytes(12);
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, pt);
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function decryptJSON(aesKey, iv, ct) {
    let pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, aesKey, unb64(ct)));
    if (pt[0] === 0x1f && pt[1] === 0x8b) {
      if (!canGzip) throw new Error('this browser cannot read compressed sync data; update it');
      pt = await streamBytes(pt, new DecompressionStream('gzip'));
    }
    return JSON.parse(dec.decode(pt));
  }

  // ---------------------------------------------------------------- records <-> state
  // Keys: p:<patientId>, t:<teamId>, a:<archiveId>, s:settings, s:lastRollover. Demo patients never sync.
  function recordsFromState(state) {
    const out = {};
    (state.patients || []).forEach(p => { if (p && p.id && !p.demo) out['p:' + p.id] = p; });
    (state.team || []).forEach(t => { if (t && t.id) out['t:' + t.id] = t; });
    (state.archive || []).forEach(a => { if (a && a.id && !a.demo) out['a:' + a.id] = a; });
    if (state.settings) out['s:settings'] = state.settings;
    out['s:lastRollover'] = { v: state.lastRollover || '' };
    return out;
  }
  function stateFromRecords(recs, prevState) {
    const prev = prevState || {};
    const pick = (prefix) => Object.keys(recs).filter(k => k.startsWith(prefix)).map(k => recs[k]);
    // keep the local display order for records that already existed, append new ones
    const ordered = (prefix, prevList) => {
      const got = pick(prefix);
      const byId = new Map(got.map(r => [r.id, r]));
      const out = [];
      (prevList || []).forEach(r => { if (r && byId.has(r.id)) { out.push(byId.get(r.id)); byId.delete(r.id); } });
      byId.forEach(r => out.push(r));
      return out;
    };
    const demo = (prev.patients || []).filter(p => p && p.demo);
    return Object.assign({}, prev, {
      patients: ordered('p:', prev.patients).concat(demo),
      team: ordered('t:', prev.team),
      archive: ordered('a:', prev.archive),
      settings: recs['s:settings'] || prev.settings || { timestamps: true },
      lastRollover: (recs['s:lastRollover'] && recs['s:lastRollover'].v) || ''
    });
  }

  // ---------------------------------------------------------------- change detection
  function emptyMeta(opts) {
    // joinZero: this device is joining an existing vault, so whatever it already holds must not
    // beat the vault's copy (its default settings would otherwise overwrite the iPad's).
    return { stamps: {}, tombs: {}, snap: {}, base: {}, etag: null, everSynced: false, joinZero: !!(opts && opts.join) };
  }
  // A big share of synced patients vanishing at once almost always means lost/evicted local storage,
  // not deliberate deletion. Report it instead of broadcasting deletions to every device.
  function massDeleteCount(meta, state) {
    const m = meta || emptyMeta();
    const recs = recordsFromState(state);
    const prevP = Object.keys(m.snap).filter(k => k.startsWith('p:'));
    const gone = prevP.filter(k => !recs[k] && !recs['a:' + k.slice(2)]);
    return (gone.length >= 3 && gone.length >= prevP.length * 0.5) ? gone.length : 0;
  }
  // Compare current records with the last synced snapshot: changed/new -> fresh stamp, gone -> tombstone.
  function stampLocal(meta, state, now) {
    const m = meta || emptyMeta();
    const recs = recordsFromState(state);
    const seen = new Set();
    let changed = false;
    Object.keys(recs).forEach(k => {
      seen.add(k);
      const h = hashRec(recs[k]);
      if (m.snap[k] !== h) {
        m.snap[k] = h;
        m.stamps[k] = (m.joinZero && !m.everSynced) ? 0 : Math.max(now, (m.stamps[k] || 0) + 1, (m.tombs[k] || 0) + 1);
        delete m.tombs[k];
        changed = true;
      }
    });
    Object.keys(m.snap).forEach(k => {
      if (!seen.has(k)) {
        m.tombs[k] = Math.max(now, (m.stamps[k] || 0) + 1);
        delete m.stamps[k];
        delete m.snap[k];
        changed = true;
      }
    });
    Object.keys(m.tombs).forEach(k => { if (now - m.tombs[k] > TOMB_TTL_MS) delete m.tombs[k]; });
    return { meta: m, recs, changed };
  }

  function envelopeFrom(recs, meta) {
    const stamps = {};
    Object.keys(recs).forEach(k => { stamps[k] = meta.stamps[k] || 0; });
    return { v: 1, recs, stamps, tombs: Object.assign({}, meta.tombs) };
  }

  const same = (a, b) => stable(a) === stable(b);
  // Three-way merge of one record against the last version both devices agreed on (base).
  // Fields changed on only one side are kept; `todos`/`log`-style arrays of {id} items merge item by
  // item; a field changed differently on both sides takes the newer side and is counted as a conflict.
  // hasBase: whether `b` is a real ancestor value (a key absent from the base object counts as a
  // known "undefined" ancestor, e.g. a field one device newly added).
  function merge3(l, r, b, lNewer, stats, hasBase) {
    if (hasBase === undefined) hasBase = b !== undefined;
    if (same(l, r)) return l;
    if (hasBase && same(l, b)) return r;
    if (hasBase && same(r, b)) return l;
    const isIdList = (x) => Array.isArray(x) && x.length > 0 && x.every(it => it && typeof it === 'object' && it.id);
    if ((isIdList(l) || isIdList(r)) && (Array.isArray(l) || l === undefined) && (Array.isArray(r) || r === undefined)) {
      const L = new Map((l || []).map(it => [it.id, it]));
      const R = new Map((r || []).map(it => [it.id, it]));
      const B = new Map((Array.isArray(b) ? b : []).filter(it => it && it.id).map(it => [it.id, it]));
      const order = [];
      (l || []).forEach(it => order.push(it.id));
      (r || []).forEach(it => { if (!L.has(it.id)) order.push(it.id); });
      const out = [];
      order.forEach(id => {
        const li = L.get(id), ri = R.get(id), bi = B.get(id);
        if (li && ri) out.push(merge3(li, ri, bi, lNewer, stats, B.has(id)));
        else if (li) { if (!(bi && same(li, bi))) out.push(li); }      // removed on the other side
        else if (ri) { if (!(bi && same(ri, bi))) out.push(ri); }
      });
      return out;
    }
    if (l && r && typeof l === 'object' && typeof r === 'object' && !Array.isArray(l) && !Array.isArray(r)) {
      const baseIsObj = hasBase && b && typeof b === 'object' && !Array.isArray(b);
      const bo = baseIsObj ? b : {};
      const out = {};
      new Set([].concat(Object.keys(l), Object.keys(r))).forEach(k => {
        const v = merge3(l[k], r[k], bo[k], lNewer, stats, baseIsObj);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    if (stats) stats.conflicts++;
    return lNewer ? l : r;
  }

  // Per key, newest timestamp wins (a record or its tombstone); when both devices changed the same
  // record since their last agreement, it is merged field by field (merge3). Ties break on content
  // hash so every device converges to the same result.
  function mergeEnvelopes(local, remote, base, stats) {
    const L = local || { recs: {}, stamps: {}, tombs: {} };
    const R = remote || { recs: {}, stamps: {}, tombs: {} };
    const keys = new Set([].concat(Object.keys(L.recs), Object.keys(L.tombs), Object.keys(R.recs || {}), Object.keys(R.tombs || {})));
    const out = { v: 1, recs: {}, stamps: {}, tombs: {} };
    keys.forEach(k => {
      const lt = L.recs[k] ? (L.stamps[k] || 0) : -1;
      const ld = L.tombs[k] || -1;
      const rt = R.recs && R.recs[k] ? ((R.stamps || {})[k] || 0) : -1;
      const rd = (R.tombs || {})[k] || -1;
      const best = Math.max(lt, ld, rt, rd);
      if (best === ld || best === rd) {
        // deletion wins only if strictly newer than every live copy
        if (best > lt && best > rt) { out.tombs[k] = best; return; }
      }
      let use;
      if (lt === rt && lt >= 0) use = hashRec(L.recs[k]) >= hashRec(R.recs[k]) ? 'L' : 'R';
      else use = lt > rt ? 'L' : 'R';
      if (lt >= 0 && rt >= 0 && base && base[k] && hashRec(L.recs[k]) !== hashRec(R.recs[k])) {
        out.recs[k] = merge3(L.recs[k], R.recs[k], base[k], use === 'L', stats, true);
        out.stamps[k] = Math.max(lt, rt);
        return;
      }
      out.recs[k] = use === 'L' ? L.recs[k] : R.recs[k];
      out.stamps[k] = use === 'L' ? lt : rt;
    });
    return out;
  }
  function envSignature(env) {
    const keys = Object.keys(env.recs).sort();
    return fnv(keys.map(k => k + '=' + (env.stamps[k] || 0) + '#' + hashRec(env.recs[k])).join('|') + '||' + Object.keys(env.tombs).sort().map(k => k + '=' + env.tombs[k]).join('|'));
  }

  // ---------------------------------------------------------------- pairing (ECDH P-256 + HKDF)
  function pairCode() {
    const r = randomBytes(6);
    let s = '';
    for (let i = 0; i < 6; i++) s += PAIR_ALPHABET[r[i] % PAIR_ALPHABET.length];
    return s;
  }
  async function fingerprint(pubB64) {
    const h = hex(await subtle.digest('SHA-256', unb64(pubB64))).toUpperCase();
    return h.slice(0, 4) + ' ' + h.slice(4, 8) + ' ' + h.slice(8, 12);
  }
  async function newEcdh() {
    const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const pub = b64(await subtle.exportKey('raw', kp.publicKey));
    return { kp, pub };
  }
  async function pairKey(privateKey, theirPubB64, offerPub, answerPub) {
    const theirs = await subtle.importKey('raw', unb64(theirPubB64), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const bits = await subtle.deriveBits({ name: 'ECDH', public: theirs }, privateKey, 256);
    const ikm = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    const salt = await subtle.digest('SHA-256', enc.encode(offerPub + '|' + answerPub));
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('rl-pair-v1') }, ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  // Linked device: wrap the vault key for the new device's public key
  async function answerPairing(offerPubB64, vaultKeyB64) {
    const mine = await newEcdh();
    const key = await pairKey(mine.kp.privateKey, offerPubB64, offerPubB64, mine.pub);
    const box = await encryptJSON(key, { k: vaultKeyB64 });
    return { pub: mine.pub, iv: box.iv, ct: box.ct };
  }
  // New device: unwrap the vault key
  async function finishPairing(offer, answer) {
    const key = await pairKey(offer.kp.privateKey, answer.pub, offer.pub, answer.pub);
    const obj = await decryptJSON(key, answer.iv, answer.ct);
    if (!obj || typeof obj.k !== 'string' || unb64(obj.k).length !== 32) throw new Error('bad pairing payload');
    return obj.k;
  }

  // ---------------------------------------------------------------- sync client
  /**
   * opts: { api(body) -> Promise<{status, json}>, getState(), applyState(newState), canApply(),
   *         loadMeta(), saveMeta(meta), getKey(), onStatus(status) }
   */
  function createClient(opts) {
    let running = false, queued = false, ids = null, idsFor = null;
    async function getIds() {
      const k = opts.getKey();
      if (!k) return null;
      if (idsFor !== k) { ids = await deriveVault(k); idsFor = k; }
      return ids;
    }
    async function syncOnce() {
      const v = await getIds();
      if (!v) return { skipped: 'no key' };
      const now = Date.now();
      let meta0 = opts.loadMeta() || emptyMeta();
      const mass = massDeleteCount(meta0, opts.getState());
      if (mass) {
        const ok = opts.confirmMassDelete ? await opts.confirmMassDelete(mass) : false;
        if (!ok) meta0 = emptyMeta({ join: true }); // re-join: the vault's copy restores what is missing here
      }
      const st = stampLocal(meta0, opts.getState(), now);
      const meta = st.meta;
      opts.saveMeta(meta);
      const localEnv = envelopeFrom(st.recs, meta);

      for (let attempt = 0; attempt < 4; attempt++) {
        const pr = await opts.api({ op: 'pull', vault: v.vault, token: v.token });
        if (pr.status !== 200) throw new Error('pull failed (' + pr.status + ')');
        let remote = null, etag = null;
        if (!pr.json.empty) {
          remote = await decryptJSON(v.aesKey, pr.json.iv, pr.json.ct);
          etag = pr.json.etag;
        }
        const stats = { conflicts: 0 };
        const merged = mergeEnvelopes(localEnv, remote, meta.base || {}, stats);
        const sigMerged = envSignature(merged);
        const localChanged = sigMerged !== envSignature(localEnv);
        if (localChanged) {
          if (!opts.canApply()) return { deferred: true };
          const prev = opts.getState();
          opts.applyState(stateFromRecords(merged.recs, prev));
          // the merged result is now the local baseline: re-snapshot so remote edits are not re-stamped
          meta.snap = {};
          Object.keys(merged.recs).forEach(k => { meta.snap[k] = hashRec(merged.recs[k]); });
        }
        meta.stamps = Object.assign({}, merged.stamps);
        meta.tombs = Object.assign({}, merged.tombs);
        const needPush = !remote || envSignature(remote) !== sigMerged;
        if (!needPush) {
          meta.etag = etag; meta.base = merged.recs; meta.everSynced = true;
          opts.saveMeta(meta);
          return { pulled: localChanged, pushed: false, conflicts: stats.conflicts };
        }
        opts.saveMeta(meta);
        const box = await encryptJSON(v.aesKey, merged);
        const ps = await opts.api({ op: 'push', vault: v.vault, token: v.token, iv: box.iv, ct: box.ct, baseEtag: etag });
        if (ps.status === 409) continue; // someone pushed in between: pull, merge, retry
        if (ps.status !== 200) throw new Error('push failed (' + ps.status + ')');
        meta.etag = ps.json.etag; meta.base = merged.recs; meta.everSynced = true;
        opts.saveMeta(meta);
        return { pulled: localChanged, pushed: true, conflicts: stats.conflicts };
      }
      throw new Error('sync conflict did not settle');
    }
    async function sync() {
      if (running) { queued = true; return { queued: true }; }
      running = true;
      try {
        opts.onStatus && opts.onStatus({ state: 'syncing' });
        let r = await syncOnce();
        while (queued) { queued = false; r = await syncOnce(); }
        opts.onStatus && opts.onStatus({ state: r.deferred ? 'deferred' : 'ok', at: Date.now(), result: r });
        return r;
      } catch (e) {
        opts.onStatus && opts.onStatus({ state: 'error', error: e.message, at: Date.now() });
        throw e;
      } finally {
        running = false;
      }
    }
    return { sync, getIds };
  }

  return {
    version: '1.1.0',
    newVaultKey, deriveVault, encryptJSON, decryptJSON,
    recordsFromState, stateFromRecords, emptyMeta, stampLocal, envelopeFrom, mergeEnvelopes, envSignature, merge3, massDeleteCount,
    pairCode, fingerprint, newEcdh, answerPairing, finishPairing,
    createClient, _hashRec: hashRec
  };
});
