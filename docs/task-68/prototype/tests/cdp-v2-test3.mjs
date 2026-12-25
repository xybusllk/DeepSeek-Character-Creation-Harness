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
const S=`(() => { const $=s=>document.querySelector(s); return {
 current:$('#tlCurrent').textContent, log:$('#logCount').textContent, last:[...document.querySelectorAll('.log-chip')].slice(-1)[0]?.innerText.replace(/\\s+/g,' ')||'',
 inRange:[...document.querySelectorAll('.dummy.in-range .dummy-no')].map(x=>x.textContent), rangeHint:$('#rangeHint').textContent,
 qSel:$('#btnBasic').classList.contains('selected'), eSel:$('#btnResonance').classList.contains('selected'), confirm:$('#confirmLabel').textContent,
 teamCards:[...document.querySelectorAll('.member')].map(m=>m.querySelector('.slot-badge')?.textContent+' '+m.querySelector('.member-name')?.textContent+' '+m.querySelector('.energy-row')?.innerText.replace(/\\s+/g,' ')),
 timeline:[...document.querySelectorAll('.tl-card')].slice(0,6).map(x=>x.innerText.replace(/\\s+/g,' ')),
 toast:$('#toast').textContent, modal:$('#resultModal').hidden===false,
 viewSetup:$('#viewSetup').hidden===false, viewBattle:$('#viewBattle').hidden===false
 }; })()`;
const snap=()=>ev(S);
const out={};
await ev(`location.reload()`); await sleep(800);
// hover preview: 群星 ult (aoe) overrides current basic single
await ev(`document.querySelector('.ult-btn[data-ult="2"]').dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}))`); await sleep(120);
out.hoverQunxingUlt = await snap();
await ev(`document.querySelector('.ult-btn[data-ult="2"]').dispatchEvent(new MouseEvent('mouseleave',{bubbles:false}))`); await sleep(100);
out.afterUltHoverLeave = await snap();
await ev(`document.querySelector('#btnResonance').dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}))`); await sleep(100);
out.hoverJingxingE = await snap();
await ev(`document.querySelector('#btnResonance').dispatchEvent(new MouseEvent('mouseleave',{bubbles:false}))`); await sleep(100);

// 3 basic turns -> dummy current
for(let i=0;i<3;i++){ await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(180); }
out.after3Basic = await snap();
// current dummy1; insert 爱丽丝 终结技 (期望 should be 12 -> after Alice basic +1 capped 12)
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(200);
out.ultDuringDummy = await snap();
await sleep(800);
out.afterOneDummy = await snap();
// wait remaining dummies
await sleep(2600);
out.afterAllDummies = await snap();

// Reload, test Enter confirm
await ev(`location.reload()`); await sleep(800);
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await sleep(200);
out.afterEnter = await snap();

// Gaps: back to setup, remove slot 2 (群星), start with 3 (slots 1,3,4)
await ev(`document.querySelector('#btnBackSetup').click()`); await sleep(180);
await ev(`document.querySelector('[data-remove-slot="1"]').click()`); await sleep(160);
out.afterRemoveSlot2 = await snap();
await ev(`document.querySelector('#btnStart').click()`); await sleep(250);
out.gapTeamBattle = await snap();
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true}))`); await sleep(180);
out.gapUltSlot3 = await snap();

console.log(JSON.stringify(out,null,2));
ws.close();
