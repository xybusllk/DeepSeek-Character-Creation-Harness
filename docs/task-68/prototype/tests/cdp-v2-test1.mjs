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
const snapExpr = `(() => {
 const $=s=>document.querySelector(s);
 return {
  current: $('#tlCurrent').textContent,
  log: $('#logCount').textContent,
  last: [...document.querySelectorAll('.log-chip')].slice(-1)[0]?.innerText.replace(/\\s+/g,' ') || '',
  res: $('#resReadout').textContent,
  qMain:$('#basicMain').textContent, qSub:$('#basicSub').textContent, qSel:$('#btnBasic').classList.contains('selected'), qEnh:$('#btnBasic').classList.contains('enhanced'),
  eMain:$('#resMain').textContent, eSub:$('#resSub').textContent, eSel:$('#btnResonance').classList.contains('selected'), eEnh:$('#btnResonance').classList.contains('enhanced'),
  confirm:$('#confirmLabel').textContent,
  inRange:[...document.querySelectorAll('.dummy.in-range .dummy-no')].map(x=>x.textContent),
  rangeHint:$('#rangeHint').textContent,
  energies:[...document.querySelectorAll('.member')].map(m=>m.querySelector('.member-name')?.textContent+' :: '+m.querySelector('.energy-row')?.innerText.replace(/\\s+/g,' ')+' :: '+(m.querySelector('.ult-main')?.textContent||'')+' | '+(m.querySelector('.ult-sub')?.textContent||'')+' :: '+m.querySelector('.ult-btn')?.className+' :: '+[...m.querySelectorAll('.buff-chip')].map(x=>x.textContent).join(',')),
  toast:$('#toast').textContent
 };
})()`;
const snap = () => ev(snapExpr);
const out = {};
await send('Page.enable');
await ev(`location.reload()`); await sleep(800);
out.initial = await snap();
out.energyOptions = await ev(`[...document.querySelectorAll('#viewBattle [data-energy]')].map(b=>b.textContent)`);

// Q/E 切换不动手：初始 镜星 默认普攻
await ev(`document.querySelector('#btnResonance').click()`); await sleep(150);
out.afterEClick = await snap();
await ev(`document.querySelector('#btnResonance').click()`); await sleep(120);
out.afterESecondClick = await snap();
await ev(`document.querySelector('#btnBasic').click()`); await sleep(150);
out.afterQClick = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(200);
out.afterSpaceBasic = await snap();

// 当前应为 爱丽丝：切 E 看群攻高亮（普通 E，aoe）；不执行
await ev(`document.querySelector('#btnResonance').click()`); await sleep(150);
out.aliceE = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',bubbles:true}))`); await sleep(120);
out.aliceEtoD = await snap();
await ev(`document.querySelector('#btnBasic').click()`); await sleep(120);
out.aliceBackQ = await snap();

// 重新载入，测终结技插队/资源门槛
await ev(`location.reload()`); await sleep(800);
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(220);
out.ult1_instant = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(180);
out.ult1_again = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true}))`); await sleep(180);
out.ult3 = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true}))`); await sleep(180);
out.ult3_again = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true}))`); await sleep(180);
out.ult2 = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true}))`); await sleep(180);
out.ult2_again = await snap();

// 镜星行动（E，team有群星所以共鸣消耗免除） -> 爱丽丝回合
await ev(`document.querySelector('#btnResonance').click(); window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(300);
out.afterJingxingE = await snap();
// 爱丽丝：强化 E 高亮/文字；切 E，看全体高亮
await ev(`document.querySelector('#btnResonance').click()`); await sleep(180);
out.aliceEnhancedE = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(300);
out.afterAliceEnhancedE = await snap();
// 二段终结技应立即就绪（2回合=2次行动）
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(250);
out.afterSecondUlt = await snap();

// 群星回合：Q/E 强化 + blast 高亮
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',bubbles:true}))`); await sleep(120);
out.qunxingD = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(600);
out.afterQunxingBasic = await snap();
await sleep(4200);
out.afterDummies = await snap();

console.log(JSON.stringify(out,null,2));
ws.close();
