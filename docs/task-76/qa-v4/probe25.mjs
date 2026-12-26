import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';
const server=await startServer(); const edge=await launchEdge(); let p;
try {
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html?demo=result'); await p.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await waitFor(()=>p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'),30000); await p.wait(600);
 const r=await p.ev(`(()=>{const out=[]; for(const el of document.querySelectorAll('body *')){ const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden') continue; const r=el.getBoundingClientRect(); if(r.width>0 && r.right>391) out.push({tag:el.tagName, cls:String(el.className).slice(0,60), right:Math.round(r.right), w:Math.round(r.width), pos:s.position, inModal:!!el.closest('#resultModal')}); } return {docW:document.documentElement.scrollWidth, bodyW:document.body.scrollWidth, top:out.filter(x=>!x.inModal).slice(0,12), modal:out.filter(x=>x.inModal).slice(0,12)};})()`);
 console.log(JSON.stringify(r,null,1).slice(0,3000));
 await p.ev(`document.querySelector('#resultModal').scrollTop=0`); await p.wait(200);
 await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/cssfix-390x844-top.png');
 p.close();
} catch(e){ console.error(e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} server.close(); }
