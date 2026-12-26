import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';
const server=await startServer(); const edge=await launchEdge(); let p;
try {
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html?demo=result');
 await waitFor(()=>p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'),30000); await p.wait(500);
 for (const [w,h,tag] of [[1920,1080,'1920x1080'],[1366,768,'1366x768'],[390,844,'390x844']]) {
  await p.setViewport(w,h); await p.wait(600);
  const r=await p.ev(`(()=>{const m=document.querySelector('#resultModal'); const card=m.querySelector('.modal-card'); const mc=getComputedStyle(m), cc=getComputedStyle(card); const foot=card.querySelector('.modal-foot'); const b1=m.scrollTop; m.scrollTop=999999; const moved=m.scrollTop>b1; const fr=foot.getBoundingClientRect(); return {vw:innerWidth,vh:innerHeight, mOverflow:mc.overflowY, mClientH:m.clientHeight, mScrollH:m.scrollHeight, mScrollable:m.scrollHeight>m.clientHeight+1, mMoved:moved, mTop:m.scrollTop, cardH:Math.round(card.getBoundingClientRect().height), cardOverflow:cc.overflowY, footTopAfter:Math.round(fr.top), footVisibleAfter:fr.top<innerHeight&&fr.bottom<=innerHeight, docW:document.documentElement.scrollWidth, cardW:card.clientWidth, cardSW:card.scrollWidth, bodyOverflow:getComputedStyle(document.body).overflow};})()`);
  console.log(tag, JSON.stringify(r));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/cssfix-'+tag+'.png');
 }
 p.close();
} catch(e){ console.error(e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} server.close(); }
