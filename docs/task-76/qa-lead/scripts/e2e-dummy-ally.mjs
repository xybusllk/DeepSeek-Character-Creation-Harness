import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(2500);
  // test dummy toggles + rolanda
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-rolanda"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-alice"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector("#optDummyAttack").click(); document.querySelector("#optDummyFinite").click(); document.querySelector("#optDummyShield").click()'); await p.wait(300);
  console.log('toggles:', await p.ev('JSON.stringify({a:window.__DCCH_TEAM_SIM__.state.dummyAttack,f:window.__DCCH_TEAM_SIM__.state.dummyFinite,s:window.__DCCH_TEAM_SIM__.state.dummyShield})'));
  await p.ev('document.querySelector("#btnStart").click()'); await p.wait(1800);
  console.log('dummy snap:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.snap.units.filter(u=>u.side==="enemy").map(u=>({id:u.id,hp:u.hp,maxHp:u.maxHp,shield:u.shield,tier:u.tier,infinite:u.infiniteHp,def:u.stats.def})))'));
  // act a few turns via confirm (basic) — dummy attacks may happen between
  for (let i=0;i<6;i++) { const ok = await p.ev('(()=>{const s=window.__DCCH_TEAM_SIM__.state; if(!s.awaiting) return "no-awaiting"; const b=s.actions.basic; document.querySelector("#btnConfirm").click(); return "clicked";})()'); await p.wait(700); }
  console.log('after turns:', await p.ev('JSON.stringify({aw:window.__DCCH_TEAM_SIM__.state.awaiting, dummies:window.__DCCH_TEAM_SIM__.state.snap.units.filter(u=>u.side==="enemy").map(u=>({hp:u.hp,shield:u.shield,anoms:u.anomalies.map(a=>a.family+":"+a.stacks)})), alliesHp:window.__DCCH_TEAM_SIM__.state.snap.units.filter(u=>u.side==="ally").map(u=>[u.name,Math.round(u.hp),u.shield]), src:window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource().map(x=>[x.key,Math.round(x.value)])})'));
  console.log('log:', await p.ev('document.querySelector("#logChips").innerText.replace(/\\s+/g," ").slice(0,500)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-test-dummy.png');
  // ally target click while targeting
  await p.ev('document.querySelector("#btnBackSetup").click()'); await p.wait(400);
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-belrand"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-hoshimi-aino"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector("#btnStart").click()'); await p.wait(1600);
  await p.ev('document.querySelector(`[data-ult="char-belrand"]`).click()'); await p.wait(2700);
  console.log('targeting phase:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'), 'allyTarget before:', await p.ev('window.__DCCH_TEAM_SIM__.state.allyTargetId'));
  await p.ev('document.querySelector(`.member[data-ally-id="char-hoshimi-aino"]`).click()'); await p.wait(400);
  console.log('after click ally:', await p.ev('window.__DCCH_TEAM_SIM__.state.allyTargetId'), 'label:', await p.ev('document.querySelector("#ultExecLabel")?.textContent'));
  await p.ev('document.querySelector("#ultExecBtn").click()'); await p.wait(1000);
  console.log('after ult:', await p.ev('JSON.stringify({src:window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource().map(x=>[x.key,Math.round(x.value)]), aw:window.__DCCH_TEAM_SIM__.state.awaiting})'));
  // mode label
  await p.ev('document.querySelector("#btnBackSetup").click()'); await p.wait(300);
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-lin-jingyuan"]`).click()'); await p.wait(300);
  await p.ev('document.querySelector(`#teamSlots [data-team-mode][data-mode-id="lightning"]`).click()'); await p.wait(300);
  console.log('lin lightning meta:', await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent'));
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,1200));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
