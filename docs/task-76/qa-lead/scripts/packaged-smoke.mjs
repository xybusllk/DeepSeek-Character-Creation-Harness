import fs from 'node:fs';
const list = await (await fetch('http://127.0.0.1:9241/json/list')).json();
const target = list.find(t => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const errs = [];
ws.onmessage = m => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result); } else if (msg.method === 'Runtime.exceptionThrown') errs.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result?.value; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); };
try {
  console.log('title:', await ev('document.title'));
  console.log('version fallback:', await ev('document.querySelector("#home-app-version")?.textContent'), await ev('document.querySelector("#changelog-version")?.textContent'));
  console.log('bridge:', await ev('typeof window.__DCCH_TEAM_BRIDGE__'));
  console.log('click team:', await ev('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.innerText.includes("队伍模拟战")&&x.innerText.length<30); if(b){b.click(); return b.id||b.className||"clicked"} return "none"})()'));
  await wait(4500);
  console.log('iframe:', await ev('(()=>{const f=document.querySelector("iframe[src*=\\"team-sim\\"]"); if(!f)return "no iframe"; const d=f.contentDocument; const w=f.contentWindow; return JSON.stringify({src:f.getAttribute("src"),ready:d.readyState,title:d.title,roster:d.querySelector("#rosterCount")?.textContent,team:[...d.querySelectorAll("#teamSlots .team-name")].map(x=>x.textContent.trim()),sim:!!w.__DCCH_TEAM_SIM__,simVer:w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.version,wsCands:w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.state.wsCandidates.length,wsWarn:w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.state.wsSources&&w.__DCCH_TEAM_SIM__.state.wsSources.warnings})})()'));
  await shot('C:/Users/mc/Desktop/game/.tmp/shot-packaged-team.png');
  // run demo via iframe hook
  console.log('run demo in iframe...');
  await ev('(()=>{const f=document.querySelector("iframe[src*=\\"team-sim\\"]"); f.contentWindow.__DCCH_TEAM_SIM__.runDemoResult(); return true})()');
  let done = false;
  for (let i = 0; i < 40; i++) { await wait(1000); done = await ev('(()=>{const f=document.querySelector("iframe[src*=\\"team-sim\\"]"); const d=f.contentDocument; return !d.querySelector("#resultModal").hidden})()'); if (done) break; }
  console.log('demo done:', done, 'dpr:', await ev('(()=>{const d=document.querySelector("iframe[src*=\\"team-sim\\"]").contentDocument; return d.querySelector("#resDpr")?.textContent})()'));
  console.log('src rows:', await ev('(()=>{const d=document.querySelector("iframe[src*=\\"team-sim\\"]").contentDocument; return [...d.querySelectorAll("#resSources .src-table tbody tr")].map(x=>x.innerText.replace(/\\s+/g," ")).join(" || ").slice(0,500)})()'));
  await shot('C:/Users/mc/Desktop/game/.tmp/shot-packaged-result.png');
  console.log('exception count:', errs.length, JSON.stringify(errs).slice(0, 600));
  ws.close();
} catch (e) { console.error('ERR', e.stack); process.exitCode = 1; }
