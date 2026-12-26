import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(2500);
  // 1) quick tiers
  await p.ev('document.querySelector(`[data-invest="6+5"]`).click()'); await p.wait(500);
  console.log('invest 6+5:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&({id:t.id,e:t.config.eidolon,w:t.config.weaponId,tier:t.config.weaponTier,lv:t.config.skillLevels})))'));
  console.log('team meta:', await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent'));
  await p.ev('document.querySelector(`[data-invest="0+0"]`).click()'); await p.wait(500);
  console.log('invest 0+0:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&({id:t.id,e:t.config.eidolon,w:t.config.weaponId,tier:t.config.weaponTier})))'));
  console.log('team meta 0+0:', await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent'));
  // 2) Vera team limit
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(300);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-vera"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-alice"]`).click()'); await p.wait(200);
  console.log('2-person with Vera:', await p.ev('JSON.stringify({team:window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&t.id),hint:document.querySelector("#startHint")?.textContent})'));
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-belrand"]`).click()'); await p.wait(500);
  console.log('after adding 3rd (expect block):', await p.ev('JSON.stringify({team:window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&t.id),toast:document.querySelector("#toast")?.textContent,hint:document.querySelector("#startHint")?.textContent})'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-vera-limit.png');
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-vera"]`).click()'); await p.wait(300); // remove Vera
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-belrand"]`).click()'); await p.wait(300);
  console.log('3-person no Vera:', await p.ev('JSON.stringify({team:window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&t.id),hint:document.querySelector("#startHint")?.textContent})'));
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-vera"]`).click()'); await p.wait(500);
  console.log('add Vera to 3 (expect block):', await p.ev('JSON.stringify({team:window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&t.id),toast:document.querySelector("#toast")?.textContent,hint:document.querySelector("#startHint")?.textContent})'));
  // 3) dual mode
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(250);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-lin-jingyuan"]`).click()'); await p.wait(300);
  console.log('lin added mode:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team[0])'), 'chips:', await p.ev('[...document.querySelectorAll("#teamSlots [data-team-mode]")].map(x=>x.textContent).join("|")'));
  await p.ev('document.querySelector(`#teamSlots [data-team-mode][data-mode-id="lightning"]`).click()'); await p.wait(400);
  console.log('lin switched:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team[0])'), 'meta:', await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-dualmode.png');
  // 4) ally-target ult: Belrand + Aino
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(250);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-belrand"]`).click()'); await p.wait(200);
  await p.ev('document.querySelector(`.roster-card[data-roster-id="char-hoshimi-aino"]`).click()'); await p.wait(300);
  await p.ev('document.querySelector("#btnStart").click()'); await p.wait(1800);
  console.log('ally-ult battle awaiting:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'), 'ults:', await p.ev('JSON.stringify(Object.entries(window.__DCCH_TEAM_SIM__.state.ultOptions).map(([k,v])=>[k,v.name,v.playable,v.targetMode]))'));
  const ultRow = await p.ev('(()=>{const s=window.__DCCH_TEAM_SIM__.state; for(const [k,v] of Object.entries(s.ultOptions)){ if(k==="char-belrand"||k==="char-hoshimi-aino") return k; } return "";})()');
  console.log('picked ally ult actor:', ultRow);
  if (ultRow) {
    await p.ev(`document.querySelector('[data-ult="${ultRow}"]').click()`); await p.wait(2700);
    console.log('ult phase:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'), 'label:', await p.ev('document.querySelector("#ultExecLabel")?.textContent'), 'hint:', await p.ev('document.querySelector("#ultExecHint")?.textContent'));
    await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ally-ult-target.png');
    await p.ev('document.querySelector("#ultExecBtn").click()'); await p.wait(1200);
    console.log('after ally ult:', await p.ev('JSON.stringify({aw:window.__DCCH_TEAM_SIM__.state.awaiting, src:window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource().map(x=>[x.key,Math.round(x.value)]), hp:window.__DCCH_TEAM_SIM__.state.snap.units.filter(u=>u.side==="ally").map(u=>[u.name,Math.round(u.hp),Math.round(u.maxHp),u.shield||0])})'));
    await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ally-ult-after.png');
  }
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,1500));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
