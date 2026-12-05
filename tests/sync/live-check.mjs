// Live smoke test against a deployed sync API, with fake patients and a throwaway vault that is
// deleted at the end. Usage: node tests/sync/live-check.mjs [https://rounding-list-app.vercel.app]
import assert from 'node:assert/strict';
await import('../../sync-core.js');
const S = globalThis.RLSync;
const BASE = (process.argv[2] || 'https://rounding-list-app.vercel.app').replace(/\/$/, '');
let lastBody = '';
const api = async (body) => {
  const r = await fetch(BASE + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await r.text();
  lastBody = text;
  let json = {}; try { json = JSON.parse(text); } catch (_) {}
  return { status: r.status, json };
};
function device() {
  const d = { state: { patients: [], team: [], archive: [], settings: { timestamps: true }, lastRollover: '' }, meta: null, key: null };
  d.client = S.createClient({
    api, getState: () => d.state, applyState: (s) => { d.state = JSON.parse(JSON.stringify(s)); }, canApply: () => true,
    loadMeta: () => d.meta && JSON.parse(JSON.stringify(d.meta)), saveMeta: (m) => { d.meta = JSON.parse(JSON.stringify(m)); }, getKey: () => d.key
  });
  return d;
}
const ipad = device(), pc = device();
const FAKE = 'Testpatient Qwertyuiop';
ipad.key = S.newVaultKey();
ipad.state.patients.push({ id: 'live1', label: '999-Z', name: FAKE, oneliner: 'synthetic test record', todos: [{ id: 'x1', text: 'check sync', done: false }], log: [] });
const t0 = Date.now();
try {
  let r = await ipad.client.sync();
  assert.equal(r.pushed, true);
  const v = await S.deriveVault(ipad.key);
  const raw = await api({ op: 'pull', vault: v.vault, token: v.token });
  assert.ok(!lastBody.includes('Testpatient') && !lastBody.includes('synthetic'), 'server returned plaintext');
  assert.ok(raw.json.ct && raw.json.iv);

  const offer = await S.newEcdh(); const code = S.pairCode();
  assert.equal((await api({ op: 'pair-offer', code, pub: offer.pub })).status, 200);
  const got = await api({ op: 'pair-get', code });
  assert.equal(await S.fingerprint(got.json.pub), await S.fingerprint(offer.pub));
  assert.equal((await api({ op: 'pair-answer', code, ...(await S.answerPairing(got.json.pub, ipad.key)) })).status, 200);
  const poll = await api({ op: 'pair-poll', code });
  pc.key = await S.finishPairing(offer, poll.json);
  pc.meta = S.emptyMeta({ join: true });
  await pc.client.sync();
  assert.equal(pc.state.patients[0].name, FAKE);

  pc.state.patients[0].todos[0].done = true;                 // PC checks the to-do
  ipad.state.patients[0].oneliner = 'edited on iPad';         // iPad edits another field
  await pc.client.sync(); await ipad.client.sync(); await pc.client.sync();
  for (const d of [ipad, pc]) {
    assert.equal(d.state.patients[0].oneliner, 'edited on iPad');
    assert.equal(d.state.patients[0].todos[0].done, true);
  }
  assert.equal((await api({ op: 'pull', vault: v.vault, token: 'b'.repeat(64) })).status, 403);
  console.log('LIVE OK: push, pull, pairing, two-way merge, token check (' + (Date.now() - t0) + ' ms)');
} finally {
  if (ipad.key) {
    const v = await S.deriveVault(ipad.key);
    const f = await api({ op: 'forget', vault: v.vault, token: v.token });
    const after = await api({ op: 'pull', vault: v.vault, token: v.token });
    console.log('cleanup: forget', f.status, f.json.forgotten ? 'deleted' : '', '| vault now empty:', !!after.json.empty);
  }
}
