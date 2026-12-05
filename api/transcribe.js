// Speech-to-text proxy for the voice update (Deepgram Nova-3 Medical).
// The browser posts the recorded audio with the user's own Deepgram key in x-dg-key.
// Nothing is stored or logged here: the audio is forwarded and the transcript returned.
const DG_URL = 'https://api.deepgram.com/v1/listen';
const KEYTERMS = ['Entresto', 'sacubitril-valsartan', 'Lasix', 'furosemide', 'bumetanide', 'torsemide', 'spironolactone',
  'eplerenone', 'Jardiance', 'Farxiga', 'apixaban', 'Eliquis', 'Xarelto', 'amiodarone', 'diltiazem', 'metoprolol',
  'carvedilol', 'heparin', 'Plavix', 'ticagrelor', 'TTE', 'TEE', 'LVEF', 'NSTEMI', 'troponin', 'BNP', 'GDMT'];

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-dg-key');
  res.setHeader('Cache-Control', 'no-store');
}

async function readRaw(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

async function listen(audio, type, key, withTerms) {
  const q = new URLSearchParams({ model: 'nova-3-medical', smart_format: 'true', punctuate: 'true', language: 'en' });
  if (withTerms) KEYTERMS.forEach(t => q.append('keyterm', t));
  return fetch(DG_URL + '?' + q.toString(), {
    method: 'POST',
    headers: { Authorization: 'Token ' + key, 'Content-Type': type || 'audio/webm' },
    body: audio,
  });
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Use POST' }); return; }
  const key = String(req.headers['x-dg-key'] || '').trim();
  if (!key) { res.status(400).json({ error: 'Missing Deepgram key' }); return; }
  let audio;
  try { audio = await readRaw(req); } catch { res.status(400).json({ error: 'Could not read audio' }); return; }
  if (!audio || !audio.length) { res.status(400).json({ error: 'Empty audio' }); return; }
  if (audio.length > 4 * 1024 * 1024) { res.status(413).json({ error: 'Recording too long (over about 4 minutes)' }); return; }
  const type = String(req.headers['content-type'] || 'audio/webm');
  try {
    let r = await listen(audio, type, key, true);
    if (r.status === 400) r = await listen(audio, type, key, false);   // retry without key terms if the model rejects them
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { res.status(r.status).json({ error: (data && (data.err_msg || data.message)) || 'Deepgram error ' + r.status }); return; }
    const alt = data && data.results && data.results.channels && data.results.channels[0] && data.results.channels[0].alternatives && data.results.channels[0].alternatives[0];
    res.status(200).json({ transcript: (alt && alt.transcript) || '' });
  } catch (e) {
    res.status(502).json({ error: 'Could not reach Deepgram' });
  }
}
