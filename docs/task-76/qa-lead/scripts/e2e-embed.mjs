import { launchEdge, newPage } from './e2e-harness.mjs';
const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18877/');
  await p.wait(4000);
  console.log('title:', await p.ev('document.title'));
  console.log('bridge?', await p.ev('typeof window.__DCCH_TEAM_BRIDGE__'));
  console.log('bridge sample:', await p.ev('(()=>{try{const b=window.__DCCH_TEAM_BRIDGE__(); return JSON.stringify({keys:Object.keys(b),name:b.form&&b.form.name,skills:b.form&&b.form.skills&&b.form.skills.length,worlds:b.worlds&&b.worlds.length,worldName:b.worldName,err:b.error})}catch(e){return "ERR "+e.stack}})()'));
  console.log('tabs:', await p.ev('[...document.querySelectorAll("button")].map(b=>b.innerText.trim()).filter(x=>x.includes("队伍模拟战")).join("|")'));
  const clicked = await p.ev('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.innerText.includes("队伍模拟战")&&x.innerText.length<30); if(b){b.click(); return b.id||b.className||"clicked"} return "none"})()');
  console.log('clicked:', clicked);
  await p.wait(5000);
  console.log('iframe count:', await p.ev('document.querySelectorAll("iframe").length'));
  console.log('iframe info:', await p.ev('(()=>{const f=document.querySelector("iframe"); if(!f)return "no iframe"; const d=f.contentDocument; let out={src:f.getAttribute("src"),title:d&&d.title,ready:d&&d.readyState,roster:d&&d.querySelector("#rosterCount")?.textContent,team:d&&d.querySelectorAll("#teamSlots .team-name").length,err:d&&d.querySelector("#viewSetup")?.innerText.slice(0,80)}; return JSON.stringify(out)})()'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-embed-main.png');
  // from iframe: bridge + workspace candidates refresh
  console.log('iframe bridge:', await p.ev('(()=>{const f=document.querySelector("iframe"); const w=f.contentWindow; return JSON.stringify({bridge:typeof w.parent.__DCCH_TEAM_BRIDGE__, ws:typeof w.DCCHWorkspace, state:!!w.__DCCH_TEAM_SIM__, roster: w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.state.roster.length, wsWarnings: w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.state.wsSources&&w.__DCCH_TEAM_SIM__.state.wsSources.warnings, wsCands: w.__DCCH_TEAM_SIM__&&w.__DCCH_TEAM_SIM__.state.wsCandidates&&w.__DCCH_TEAM_SIM__.state.wsCandidates.map(c=>c.name)})})()'));
  // report errors (filter benign)
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,2000));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} }
