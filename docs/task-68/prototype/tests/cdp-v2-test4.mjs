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
async function key(k, code, vk){ await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk}); await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk}); await sleep(200); }
const QS=`({log:document.querySelector('#logCount').textContent,last:[...document.querySelectorAll('.log-chip')].slice(-1)[0]?.innerText.replace(/\\s+/g,' ')||'',cur:document.querySelector('#tlCurrent').textContent,qSel:document.querySelector('#btnBasic').classList.contains('selected'),eSel:document.querySelector('#btnResonance').classList.contains('selected'),qMain:document.querySelector('#basicMain').textContent,eMain:document.querySelector('#resMain').textContent,toast:document.querySelector('#toast').textContent,active:(document.activeElement&&document.activeElement.id)||document.activeElement?.tagName})`;
const out={};
await ev(`location.reload()`); await sleep(800);
// Click Q (focus stays on Q), then real Space; then click E (focus E), then real Enter
await ev(`document.querySelector('#btnBasic').click()`); await sleep(100);
await key(' ','Space',32);
out.spaceOnFocusedQ = await ev(QS);
await ev(`document.querySelector('#btnResonance').click()`); await sleep(100);
await key('Enter','Enter',13);
out.enterOnFocusedE = await ev(QS);

// 半能量开局：回配置->选半能量->开始
await ev(`document.querySelector('#btnBackSetup').click()`); await sleep(180);
await ev(`document.querySelector('#btnSample').click()`); await sleep(120);
await ev(`document.querySelector('#viewSetup [data-energy="half"]').click()`); await sleep(120);
await ev(`document.querySelector('#btnStart').click()`); await sleep(250);
out.halfEnergy = await ev(`({energies:[...document.querySelectorAll('.member')].map(m=>m.querySelector('.member-name')?.textContent+' :: '+m.querySelector('.energy-row')?.innerText.replace(/\\s+/g,' ')+' :: '+(m.querySelector('.ult-sub')?.textContent||'')), cur:document.querySelector('#tlCurrent').textContent})`);
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true}))`); await sleep(180);
out.halfUlt = await ev(QS);

// 模式：回配置，清空，选守约人（默认风涌），开始；检查名称/目标，再切风蚀
await ev(`document.querySelector('#btnBackSetup').click()`); await sleep(180);
await ev(`document.querySelector('#btnClear').click()`); await sleep(120);
await ev(`document.querySelector('[data-roster-id="char-shouyueren"]').click()`); await sleep(160);
out.shouyuerenAdded = await ev(`({modes:[...document.querySelectorAll('select[data-mode-slot] option')].map(o=>o.value+'|'+o.textContent), count:document.querySelector('#teamCount').textContent, hint:document.querySelector('#startHint').textContent})`);
await ev(`document.querySelector('#btnStart').click()`); await sleep(250);
out.shouyuerenBattle = await ev(`({cur:document.querySelector('#tlCurrent').textContent,q:$('#basicMain').textContent,e:$('#resMain').textContent,confirm:document.querySelector('#confirmLabel').textContent,energies:[...document.querySelectorAll('.energy-row')].map(x=>x.innerText.replace(/\\s+/g,' ')),ult:[...document.querySelectorAll('.ult-main')].map(x=>x.textContent)})`.replace(/\$\(/g,'document.querySelector('));
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true}))`); await sleep(180);
out.emptySlot2 = await ev(QS);

console.log(JSON.stringify(out,null,2));
ws.close();
