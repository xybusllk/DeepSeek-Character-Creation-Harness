import fs from 'node:fs';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';
const server=await startServer(); const edge=await launchEdge(); let p;
const log=[]; const emit=(k,ok,d)=>{log.push({k,ok:!!ok,detail:d==null?'':String(d)}); console.log((ok?'PASS ':'FAIL ')+k+' :: '+d);};
try {
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html'); await p.wait(2600);
 // A) fresh page + Node-G1-style loop for darknight+aino → disorder → settle
 await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(200);
 for (const id of ['char-xingyao-darknight','char-hoshimi-aino']) { await p.ev(`document.querySelector('.roster-card[data-roster-id="${id}"]').click()`); await p.wait(200); }
 await p.ev(`document.querySelector('[data-count="1"]').click()`); await p.wait(250);
 await p.ev(`document.querySelector('#btnStart').click()`); await waitFor(()=>p.ev('window.__DCCH_TEAM_SIM__.state.view==="battle"'),6000); await p.wait(500);
 const d1=await p.ev(`(()=>{const S=window.__DCCH_TEAM_SIM__, b=S.state.battle; let guard=0; while(b.awaiting && guard++<50){ const acts=b.availableActions(b.awaiting.actorId)||[]; const ult=acts.find(a=>a.playable&&(a.isUltimate||/ultimate$/.test(a.skillKey))); const rAct=acts.find(a=>a.playable&&(a.kind==='resonance'||a.kind==='enhanced_resonance')); const bAct=acts.find(a=>a.playable&&(a.kind==='basic'||a.kind==='enhanced_basic')); const pick=ult||rAct||bAct; if(!pick) break; const ti=b.getTargetInfo(b.awaiting.actorId,pick.skillKey); const target=ti.targetMode==='enemy'?(ti.validTargets[0]||'dummy-1'):ti.targetMode==='ally'?(ti.validTargets[0]||b.awaiting.actorId):undefined; const r=b.performPlayerAction({actor:b.awaiting.actorId,skillKey:pick.skillKey,target,insert:!!ult}); if(!r||!r.ok) break; if(b.ended) break; } return {srcs:b.damageLedger.bySource().map(x=>x.key), ended:b.ended, acts:(b.actionHistory||[]).length, guard};})()`);
 emit('P1 fresh-page Darknight+Aino (G1 loop) triggers disorder', d1.srcs.includes('disorder'), JSON.stringify(d1));
 await p.ev('window.__DCCH_TEAM_SIM__.openResult()'); await p.wait(600);
 const d2=await p.ev(`(()=>{const rows=[...document.querySelectorAll('#resSources .src-table tbody tr')].map(tr=>tr.innerText.replace(/\\s+/g,' ')); const total=Number(document.querySelector('#resTotal').textContent.replace(/,/g,'')); return {hidden:document.querySelector('#resultModal').hidden, view:window.__DCCH_TEAM_SIM__.state.view, total, rows};})()`);
 emit('P2 settlement UI shows 元素紊乱 row', d2.hidden===false && d2.rows.some(r=>/元素紊乱/.test(r)), JSON.stringify(d2.rows).slice(0,700));
 await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-32-disorder-result.png');
 await p.ev('document.querySelector("#modalClose").click()'); await p.wait(200);
 fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-disorder-results.json', JSON.stringify(log,null,2));
 p.close(); p=null;
 // B) 1920x1080 demo result: footer reachable / scroll?
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html?demo=result'); await p.send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
 await waitFor(()=>p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'),30000); await p.wait(700);
 const m=await p.ev(`(()=>{const m=document.querySelector('#resultModal'); const card=m.querySelector('.modal-card'); const foot=m.querySelector('.modal-foot').getBoundingClientRect(); const close=m.querySelector('#modalClose').getBoundingClientRect(); const cs=getComputedStyle(m); const br=document.body; return {vh:innerHeight, docH:document.documentElement.scrollHeight, mScrollH:m.scrollHeight, mClientH:m.clientHeight, overflow:cs.overflowY, bodyOverflow:getComputedStyle(br).overflow, cardBottom:Math.round(card.getBoundingClientRect().bottom), footTop:Math.round(foot.top), footBottom:Math.round(foot.bottom), footVisible:foot.top<innerHeight&&foot.bottom<=innerHeight, closeVisible:close.top>=0&&close.bottom<=innerHeight, scrollable:m.scrollHeight>m.clientHeight+1};})()`);
 emit('P3 1920x1080 demo(10 sources) result modal: footer visible / scrollable', m.footVisible || (m.scrollable), JSON.stringify(m));
 await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-37-demo-result-1920x1080.png');
 fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-disorder-results.json', JSON.stringify(log,null,2));
 p.close();
} catch(e){ console.error(e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} server.close(); }
