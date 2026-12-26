import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server=await startServer(); const edge=await launchEdge();
try {
  const p=await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(3000);
  console.log('initial errors:', JSON.stringify(await p.errors()).slice(0,1200));
  await p.ev('document.querySelector("#btnStart").click()');
  await p.wait(1800);
  console.log('view:', await p.ev('window.__DCCH_TEAM_SIM__.state.view'));
  console.log('awaiting:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'));
  console.log('actions:', await p.ev('JSON.stringify({b:window.__DCCH_TEAM_SIM__.state.actions.basic?.name, bp:window.__DCCH_TEAM_SIM__.state.actions.basic?.playable, r:window.__DCCH_TEAM_SIM__.state.actions.resonance?.name, rp:window.__DCCH_TEAM_SIM__.state.actions.resonance?.playable, ult:Object.entries(window.__DCCH_TEAM_SIM__.state.ultOptions).map(([k,v])=>k+":"+v.name+":"+v.playable)})'));
  console.log('confirm:', await p.ev('document.querySelector("#confirmLabel")?.textContent'));
  console.log('teamNames:', await p.ev('[...document.querySelectorAll("#teamRow .member-name")].map(x=>x.textContent).join("|")'));
  console.log('targets:', await p.ev('[...document.querySelectorAll("#targets .dummy")].map(x=>({id:x.dataset.target,tag:x.querySelector(".dummy-tag")?.textContent,cap:x.querySelector(".dummy-caption")?.textContent})).slice(0,3)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-battle-start.png');
  await p.ev('document.querySelector("#btnConfirm").click()');
  await p.wait(1400);
  console.log('after basic awaiting:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'));
  console.log('ledger:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource()).slice(0,700)'));
  console.log('logChips:', await p.ev('document.querySelector("#logChips")?.innerText.slice(0,300)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-battle-after-basic.png');
  // ult
  const ult = await p.ev('(()=>{const s=window.__DCCH_TEAM_SIM__.state; for(const [k,v] of Object.entries(s.ultOptions)){ if(v.playable) return k; } return "";})()');
  console.log('playable ult:', ult);
  if (ult) { await p.ev(`window.__DCCH_TEAM_SIM__.beginUltimate(${JSON.stringify(ult)})`); await p.wait(2800); console.log('ultPhase:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'), 'label:', await p.ev('document.querySelector("#ultExecLabel")?.textContent')); await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ult-target.png'); await p.ev('window.__DCCH_TEAM_SIM__.confirmUltimate()'); await p.wait(1500); console.log('after ult awaiting:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'), 'ledger:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource()).slice(0,700)')); await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-battle-after-ult.png'); }
  // settle
  await p.ev('document.querySelector("#btnSettle").click()');
  await p.wait(800);
  console.log('result hidden:', await p.ev('document.querySelector("#resultModal").hidden'), 'dpr:', await p.ev('document.querySelector("#resDpr")?.textContent'), 'total:', await p.ev('document.querySelector("#resTotal")?.textContent'));
  console.log('srcRows:', await p.ev('[...document.querySelectorAll("#resSources .src-table tbody tr")].map(x=>x.innerText.replace(/\\s+/g," ")).slice(0,8)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-result-v4.png');
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,1500));
  p.close();
} catch(e){ console.error('ERR',e.stack); }
finally { try{edge.kill()}catch{}; server.close(); }
