import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';
const server=await startServer(); const edge=await launchEdge(); let p;
try {
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html?demo=result');
 await waitFor(()=>p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'),30000); await p.wait(500);
 for (const [w,h,tag] of [[1920,1080,'1920x1080'],[1366,768,'1366x768'],[390,844,'390x844']]) {
  await p.setViewport(w,h); await p.wait(600);
  const r=await p.ev(`(()=>{const m=document.querySelector('#resultModal'); const card=m.querySelector('.modal-card'); const cs=getComputedStyle(card); const foot=card.querySelector('.modal-foot'); const before=card.scrollTop; card.scrollTop=999999; const moved=card.scrollTop>before; const fr=foot.getBoundingClientRect(); const close=card.querySelector('#modalClose').getBoundingClientRect(); const wide=[...card.querySelectorAll('*')].filter(el=>el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).overflowX==='visible').slice(0,5).map(el=>el.className||el.tagName); return {vw:innerWidth,vh:innerHeight, cardClientH:card.clientHeight, cardScrollH:card.scrollHeight, cardScrollable:card.scrollHeight>card.clientHeight+1, overflowY:cs.overflowY, moved, cardScrollTop:card.scrollTop, footTopAfter:Math.round(fr.top), footVisibleAfter:fr.top<innerHeight&&fr.bottom<=innerHeight, cardClientW:card.clientWidth, cardScrollW:card.scrollWidth, cardHScroll:card.scrollWidth>card.clientWidth+1, docScrollW:document.documentElement.scrollWidth, bodyOverflow:getComputedStyle(document.body).overflow, wide};})()`);
  console.log(tag, JSON.stringify(r));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/responsive-recheck-'+tag+'.png');
 }
 p.close();
} catch(e){ console.error(e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} server.close(); }
