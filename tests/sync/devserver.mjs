// Local test server: serves the app and /api/sync with an in-memory store (no Vercel token used).
// Usage: node tests/sync/devserver.mjs <static-dir> [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = path.resolve(process.argv[2] || '.');
const port = Number(process.env.PORT || process.argv[3] || 8777);
const { handleSync, memoryStore } = await import(pathToFileURL(path.join(dir, 'api', 'sync.js')).href);
const store = memoryStore();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/sync') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    let body = '';
    for await (const c of req) body += c;
    const [status, json] = await handleSync(store, JSON.parse(body || '{}'));
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(json));
  }
  if (url.pathname === '/__store') { // test-only: dump what the server holds
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify([...store._map.entries()].map(([k, v]) => [k, v.body])));
  }
  let p = path.join(dir, decodeURIComponent(url.pathname));
  if (!p.startsWith(dir)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('devserver on', port));
