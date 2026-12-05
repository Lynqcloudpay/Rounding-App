// Run from Rounding-App: node tests/sync/sync.test.mjs
// Two simulated devices sync through the real relay logic (api/sync.js) with an in-memory store.
import assert from 'node:assert/strict';
import { handleSync, memoryStore } from '../../api/sync.js';
await import('../../sync-core.js');
const S = globalThis.RLSync;

const store = memoryStore();
const api = async (body) => {
  const [status, json] = await handleSync(store, JSON.parse(JSON.stringify(body)));
  return { status, json };
};
let clock = 1_700_000_000_000;
const realNow = Date.now;
Date.now = () => (clock += 1000);

function device(name) {
  const d = {
    name,
    state: { patients: [], team: [], archive: [], settings: { timestamps: true }, lastRollover: '' },
    meta: null, key: null, editing: false
  };
  d.client = S.createClient({
    api,
    getState: () => d.state,
    applyState: (s) => { d.state = JSON.parse(JSON.stringify(s)); },
    canApply: () => !d.editing,
    loadMeta: () => d.meta && JSON.parse(JSON.stringify(d.meta)),
    saveMeta: (m) => { d.meta = JSON.parse(JSON.stringify(m)); },
    getKey: () => d.key
  });
  return d;
}
const pt = (id, name, extra = {}) => ({ id, label: id.toUpperCase(), name, ageSex: '70M', oneliner: 'CHF', code: 'Full', todos: [], log: [], updatedAt: 1, ...extra });
const names = (d) => d.state.patients.map(p => p.name).sort();
let passed = 0;
const test = async (title, fn) => { await fn(); passed++; console.log('ok -', title); };

const ipad = device('ipad');
const pc = device('pc');

await test('iPad creates a vault and pushes', async () => {
  ipad.key = S.newVaultKey();
  ipad.state.settings = { timestamps: false, specialty: 'cardiology' };
  ipad.state.lastRollover = '2026-12-04';
  ipad.state.patients.push(pt('a1', 'Zbigniew Wroblewski', { todos: [{ id: 't1', text: 'repeat BMP', done: false }, { id: 't2', text: 'echo', done: false }] }), pt('a2', 'Rose Baker'), pt('a4', 'Ali Hassan'), pt('a5', 'Mei Chen'));
  ipad.state.patients.push(pt('demo', 'Demo Person', { demo: true }));
  const r = await ipad.client.sync();
  assert.equal(r.pushed, true);
});

await test('server holds only ciphertext (no names, no clinical text)', async () => {
  const dump = JSON.stringify([...store._map.values()].map(v => v.body));
  for (const s of ['Zbigniew', 'Wroblewski', 'Rose Baker', 'CHF', 'Demo Person', '70M']) assert.ok(!dump.includes(s), 'leaked ' + s);
});

await test('PC links with a pairing code (wrong code fails, fingerprint matches)', async () => {
  const offer = await S.newEcdh();
  const code = S.pairCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal((await api({ op: 'pair-offer', code, pub: offer.pub })).status, 200);
  assert.equal((await api({ op: 'pair-get', code: code === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA' })).status, 404);
  const got = await api({ op: 'pair-get', code });
  assert.equal(await S.fingerprint(got.json.pub), await S.fingerprint(offer.pub));
  const ans = await S.answerPairing(got.json.pub, ipad.key);
  assert.equal((await api({ op: 'pair-answer', code, ...ans })).status, 200);
  const poll = await api({ op: 'pair-poll', code });
  pc.key = await S.finishPairing(offer, poll.json);
  pc.meta = S.emptyMeta({ join: true });
  assert.match(await S.fingerprint(offer.pub), /^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
  assert.equal(pc.key, ipad.key);
  assert.equal((await api({ op: 'pair-get', code })).status, 404, 'offer must be deleted after use');
  const dump = JSON.stringify([...store._map.values()].map(v => v.body));
  assert.ok(!dump.includes(ipad.key), 'vault key must never reach the server in clear');
});

await test('PC pulls the list; demo patients stay local; PC defaults do not overwrite iPad settings', async () => {
  pc.state.patients.push(pt('pcdemo', 'PC Demo', { demo: true }));
  pc.state.settings = { timestamps: true };   // fresh-device defaults
  pc.state.lastRollover = '';
  await pc.client.sync();
  assert.deepEqual(names(pc), ['Ali Hassan', 'Mei Chen', 'PC Demo', 'Rose Baker', 'Zbigniew Wroblewski']);
  assert.deepEqual(pc.state.settings, { timestamps: false, specialty: 'cardiology' });
  assert.equal(pc.state.lastRollover, '2026-12-04');
  await ipad.client.sync();
  assert.deepEqual(ipad.state.settings, { timestamps: false, specialty: 'cardiology' });
});

await test('edits on both devices merge (different patients)', async () => {
  ipad.state.patients.find(p => p.id === 'a1').oneliner = 'CHF, diuresed 2L';
  pc.state.patients.find(p => p.id === 'a2').oneliner = 'NSTEMI s/p PCI';
  pc.state.patients.push(pt('a3', 'Ngozi Okonkwo'));
  await ipad.client.sync();
  await pc.client.sync();
  await ipad.client.sync();
  const strip = (d) => JSON.stringify(d.state.patients.filter(p => !p.demo).sort((a, b) => a.id < b.id ? -1 : 1));
  assert.equal(strip(ipad), strip(pc));
  assert.equal(ipad.state.patients.find(p => p.id === 'a2').oneliner, 'NSTEMI s/p PCI');
  assert.equal(pc.state.patients.find(p => p.id === 'a1').oneliner, 'CHF, diuresed 2L');
  assert.ok(names(ipad).includes('Ngozi Okonkwo'));
});

await test('same patient, different fields edited on each device offline: both edits kept', async () => {
  ipad.state.patients.find(p => p.id === 'a1').code = 'DNR';          // iPad, offline
  pc.state.patients.find(p => p.id === 'a1').drips = 'heparin gtt';   // PC, meanwhile
  await pc.client.sync();
  const r = await ipad.client.sync();
  await pc.client.sync();
  for (const d of [ipad, pc]) {
    const p = d.state.patients.find(x => x.id === 'a1');
    assert.equal(p.code, 'DNR'); assert.equal(p.drips, 'heparin gtt');
  }
  assert.equal(r.conflicts, 0);
});

await test('to-dos merge item by item: one device adds, the other checks one off', async () => {
  ipad.state.patients.find(p => p.id === 'a1').todos.push({ id: 't3', text: 'call cards fellow', done: false });
  pc.state.patients.find(p => p.id === 'a1').todos.find(t => t.id === 't1').done = true;
  await ipad.client.sync(); await pc.client.sync(); await ipad.client.sync();
  for (const d of [ipad, pc]) {
    const t = d.state.patients.find(x => x.id === 'a1').todos;
    assert.deepEqual(t.map(x => x.id + ':' + x.done), ['t1:true', 't2:false', 't3:false']);
  }
});

await test('same field changed on both: newer edit wins everywhere and is reported as a conflict', async () => {
  ipad.state.patients.find(p => p.id === 'a1').oneliner = 'ipad version';
  await ipad.client.sync();
  pc.state.patients.find(p => p.id === 'a1').oneliner = 'pc version';   // PC had not pulled yet
  const r = await pc.client.sync();
  await ipad.client.sync();
  assert.equal(r.conflicts, 1);
  assert.equal(ipad.state.patients.find(p => p.id === 'a1').oneliner, pc.state.patients.find(p => p.id === 'a1').oneliner);
});

await test('lost local storage (list suddenly empty) restores from the vault instead of deleting everywhere', async () => {
  const before = names(ipad);
  pc.state.patients = pc.state.patients.filter(p => p.demo);   // e.g. evicted storage, key + meta survived
  await pc.client.sync();
  await ipad.client.sync();
  assert.deepEqual(names(ipad), before);
  const real = (arr) => arr.filter(n => !/Demo/.test(n));
  assert.deepEqual(real(names(pc)), real(before));
  assert.ok(real(before).length >= 4);
});

await test('deleting one patient on purpose still syncs', async () => {
  ipad.state.patients = ipad.state.patients.filter(p => p.id !== 'a5');
  await ipad.client.sync(); await pc.client.sync();
  assert.ok(!names(pc).includes('Mei Chen'));
});

await test('archive on iPad removes the patient on the PC; restore brings it back', async () => {
  const p = ipad.state.patients.find(x => x.id === 'a2');
  ipad.state.patients = ipad.state.patients.filter(x => x.id !== 'a2');
  ipad.state.archive.unshift({ ...p, archivedAt: Date.now() });
  await ipad.client.sync();
  await pc.client.sync();
  assert.ok(!names(pc).includes('Rose Baker'));
  assert.equal(pc.state.archive.length, 1);
  // restore on PC
  const a = pc.state.archive.shift();
  delete a.archivedAt;
  pc.state.patients.push(a);
  await pc.client.sync();
  await ipad.client.sync();
  assert.ok(names(ipad).includes('Rose Baker'));
  assert.equal(ipad.state.archive.length, 0);
});

await test('remote changes wait while an inline edit is open, then apply; nothing lost', async () => {
  pc.state.patients.find(p => p.id === 'a3').oneliner = 'AF RVR';
  await pc.client.sync();
  ipad.editing = true;
  const r = await ipad.client.sync();
  assert.equal(r.deferred, true);
  ipad.editing = false;
  await ipad.client.sync();
  assert.equal(ipad.state.patients.find(p => p.id === 'a3').oneliner, 'AF RVR');
});

await test('push race: stale base gets 409 and the client retries to convergence', async () => {
  ipad.state.patients.find(p => p.id === 'a1').meds = 'lasix 40';
  pc.state.patients.find(p => p.id === 'a3').drips = 'dilt gtt';
  await Promise.all([ipad.client.sync(), pc.client.sync()]);
  await ipad.client.sync(); await pc.client.sync();
  const strip = (d) => JSON.stringify(d.state.patients.filter(p => !p.demo).sort((a, b) => a.id < b.id ? -1 : 1));
  assert.equal(strip(ipad), strip(pc));
  assert.equal(pc.state.patients.find(p => p.id === 'a1').meds, 'lasix 40');
  assert.equal(ipad.state.patients.find(p => p.id === 'a3').drips, 'dilt gtt');
});

await test('wrong token is rejected; another vault cannot read', async () => {
  const v = await S.deriveVault(ipad.key);
  const bad = await api({ op: 'pull', vault: v.vault, token: 'f'.repeat(64) });
  assert.equal(bad.status, 403);
  const other = await S.deriveVault(S.newVaultKey());
  const r = await api({ op: 'pull', vault: other.vault, token: other.token });
  assert.equal(r.json.empty, true);
});

await test('forget removes the vault from the server', async () => {
  const v = await S.deriveVault(ipad.key);
  const tmpKey = S.newVaultKey(); const t = await S.deriveVault(tmpKey);
  await api({ op: 'push', vault: t.vault, token: t.token, iv: 'AAAA', ct: 'AAAA' });
  assert.equal((await api({ op: 'forget', vault: t.vault, token: v.token })).status, 403);
  assert.equal((await api({ op: 'forget', vault: t.vault, token: t.token })).json.forgotten, true);
  assert.equal((await api({ op: 'pull', vault: t.vault, token: t.token })).json.empty, true);
});

await test('a device with no changes and nothing new does not push', async () => {
  const r = await pc.client.sync();
  assert.equal(r.pushed, false);
});

Date.now = realNow;
console.log(`\n${passed} tests passed`);
