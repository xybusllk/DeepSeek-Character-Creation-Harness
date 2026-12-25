const targets = await (await fetch('http://127.0.0.1:9232/json/list')).json();
const t = targets.find(x => x.type === 'page' && x.url.includes('/prototype/index.html'));
if (!t) throw new Error('page target missing');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id=0; const pending=new Map();
ws.onmessage = ev => { const m=JSON.parse(ev.data); if(m.id && pending.has(m.id)){ pending.get(m.id)(m); pending.delete(m.id);} };
function send(method, params={}) { return new Promise((resolve,reject)=>{ const i=++id; pending.set(i,m=>m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result)); ws.send(JSON.stringify({id:i,method,params})); }); }
async function ev(expression){ const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails)); return r.result.value; }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S = `(() => { const $=s=>document.querySelector(s); return {
 viewSetup: $('#viewSetup').hidden===false, viewBattle: $('#viewBattle').hidden===false,
 current:$('#tlCurrent').textContent, log:$('#logCount').textContent, last:[...document.querySelectorAll('.log-chip')].slice(-1)[0]?.innerText.replace(/\\s+/g,' ')||'',
 res:$('#resReadout').textContent, qMain:$('#basicMain').textContent, qSel:$('#btnBasic').classList.contains('selected'), eMain:$('#resMain').textContent, eSel:$('#btnResonance').classList.contains('selected'),
 confirm:$('#confirmLabel').textContent, inRange:[...document.querySelectorAll('.dummy.in-range .dummy-no')].map(x=>x.textContent), rangeHint:$('#rangeHint').textContent,
 targets:$('#targetReadout').textContent, targetCards:document.querySelectorAll('#targets .dummy').length, teamCards:[...document.querySelectorAll('.member-name')].map(x=>x.textContent),
 invest:$('#battleInvest').textContent,
 energies:[...document.querySelectorAll('.member')].map(m=>m.querySelector('.member-name')?.textContent+' :: '+m.querySelector('.energy-row')?.innerText.replace(/\\s+/g,' ')+' :: '+(m.querySelector('.ult-main')?.textContent||'')+' | '+(m.querySelector('.ult-sub')?.textContent||'')),
 timeline:[...document.querySelectorAll('.tl-card')].slice(0,5).map(x=>x.innerText.replace(/\\s+/g,' ')),
 toast:$('#toast').textContent, modal: $('#resultModal').hidden===false, startDisabled:$('#btnStart').disabled, startHint:$('#startHint').textContent,
 teamCount:$('#teamCount')?.textContent, gold:[...document.querySelectorAll('#viewSetup [data-invest]')].map(b=>b.textContent+(b.classList.contains('active')?'*':'')).join(','), energyOpts:[...document.querySelectorAll('#viewSetup [data-energy]')].map(b=>b.textContent).join('/')
 }; })()`;
const snap=()=>ev(S);
const out={};
// --- 1) 回配置：清空 -> 1 人队 / 空能量 / 6+5 / 3 目标 ---
await ev(`document.querySelector('#btnBackSetup').click()`); await sleep(200);
out.afterBack = await snap();
await ev(`document.querySelector('#btnClear').click()`); await sleep(180);
out.afterClear = await snap();
await ev(`document.querySelector('[data-roster-id="char-alice"]').click()`); await sleep(180);
out.oneAlice = await snap();
await ev(`document.querySelector('#viewSetup [data-invest="6+5"]').click(); document.querySelector('#viewSetup [data-energy="empty"]').click(); document.querySelector('#viewSetup [data-count="3"]').click();`); await sleep(180);
out.configSet = await snap();
await ev(`document.querySelector('#btnStart').click()`); await sleep(250);
out.battleOneEmpty = await snap();
await ev(`document.querySelector('#btnResonance').click()`); await sleep(120);
out.oneEmptyE = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(250);
out.oneEmptyAfterE = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(180);
out.oneEmptyUlt = await snap();

// --- 2) 战场改成满能量（会重来）-> 终结技在木桩回合插队 ---
await ev(`document.querySelector('#viewBattle [data-energy="full"]').click()`); await sleep(250);
out.afterEnergyFull = await snap();
// 当前 爱丽丝；直接按 1 插队，再按 1 应 pending；随后等木桩自动跳过
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(200);
out.fullUlt = await snap();
await sleep(3400);
out.fullAfterDummies = await snap();

// --- 3) 改目标数（3 -> 2）应重来、木桩变 2 ---
await ev(`document.querySelector('#viewBattle [data-count="2"]').click()`); await sleep(220);
out.target2Reset = await snap();
await sleep(2000);
out.target2AfterDummies = await snap();

// --- 4) 重来、结算、继续、返回配置 ---
await ev(`document.querySelector('#btnReset').click()`); await sleep(180);
out.afterReset = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(1600);
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(1600);
await ev(`document.querySelector('#btnSettle').click()`); await sleep(220);
out.resultShown = await ev(`({modal:!document.querySelector('#resultModal').hidden, gen:document.querySelector('#resGen').innerText.trim(), dpr:document.querySelector('#resDpr').textContent, rows:document.querySelectorAll('#resRows tr').length, energy:document.querySelector('#resEnergy').textContent})`);
await ev(`document.querySelector('#modalBackSetup').click()`); await sleep(200);
out.backFromResult = await snap();

console.log(JSON.stringify(out,null,2));
ws.close();
