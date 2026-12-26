// QA-owned copy of .tmp/e2e-harness.mjs with independent ports/profile (19099/9347), so it can run alongside lead's harness.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 19099;
const CDP_PORT = 9347;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

export async function startServer(opts = {}) {
  const port = opts.port || PORT;
  const server = http.createServer((req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = opts.rootIndex ? '/index.html' : '/team-sim/index.html';
      if (p === '/api/worlds') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ worlds: [] })); return; }
      if (p.startsWith('/api/worlds/characters')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ characters: [], rows: [] })); return; }
      const abs = path.join(ROOT, p);
      if (!abs.startsWith(path.resolve(ROOT)) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(abs)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(abs).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return server;
}

export async function launchEdge(opts = {}) {
  const profile = opts.profile || path.join('C:/Users/mc/Desktop/game/.tmp/qa-v4', 'edge-profile');
  const cdpPort = opts.cdpPort || CDP_PORT;
  fs.rmSync(profile, { recursive: true, force: true });
  const child = spawn(EDGE, [`--headless=new`, `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', `--window-size=${opts.width || 1440},${opts.height || 1200}`, 'about:blank'], { stdio: 'ignore', detached: false });
  let ok = false;
  for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`); if (r.ok) { ok = true; break; } } catch { /* wait */ } await new Promise(r => setTimeout(r, 250)); }
  if (!ok) throw new Error('Edge CDP did not start');
  child.__cdpPort = cdpPort;
  return child;
}

export async function newPage(url, cdpPort = CDP_PORT) {
  const r = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const events = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  const ev = (expression, awaitPromise = true) => send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true }).then(r => { if (r.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result?.value; });
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const screenshot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; };
  const errors = () => events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded' || (e.method === 'Runtime.consoleAPICalled' && ['error'].includes(e.params.type))).map(e => e.method === 'Runtime.exceptionThrown' ? (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text) : e.method === 'Log.entryAdded' ? e.params.entry.text : e.params.args.map(a => a.value ?? a.description).join(' '));
  const setViewport = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  return { send, ev, wait, screenshot, errors, events, ws, setViewport, close: () => ws.close() };
}

export async function waitFor(fn, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return true; } catch { /* retry */ } await new Promise(r => setTimeout(r, 200)); }
  return false;
}
