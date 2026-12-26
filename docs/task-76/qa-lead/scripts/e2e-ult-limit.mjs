import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html'); await p.wait(2600);
  // select 群星誓约 + 常态星遥 + 镜星 + 爱乃，满能量开局
  await p.ev('document.querySelector("#btnClear").click()'); await p.wait(300);
  for (const id of ['char-xingyao-star-oath', 'char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-hoshimi-aino']) {
    await p.ev(`document.querySelector('.roster-card[data-roster-id="${id}"]').click()`); await p.wait(200);
  }
  console.log('team:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team.map(x=>x.charId||x.id))'));
  console.log('energy mode:', await p.ev('document.querySelector("[data-energy=full]").classList.contains("active")'));
  await p.ev('document.querySelector("#btnStart").click()'); await p.wait(3500);
  console.log('view:', await p.ev('window.__DCCH_TEAM_SIM__.state.view'), 'awaiting:', await p.ev('window.__DCCH_TEAM_SIM__.state.snap?.currentActor'));
  console.log('ult options:', await p.ev('JSON.stringify(Object.values(window.__DCCH_TEAM_SIM__.state.ultOptions).map(o=>({actor:o.actorId||o.actor,name:o.name,playable:o.playable,reason:o.reason})))'));
  const ainoId = await p.ev('(()=>{const u=window.__DCCH_TEAM_SIM__.state.snap.units.find(x=>x.name.includes("爱乃"));return u.id})()');
  console.log('aino:', ainoId);
  // cast Aino ultimate via UI hook
  await p.ev(`window.__DCCH_TEAM_SIM__.beginUltimate(${JSON.stringify(ainoId)})`);
  await p.wait(2700);
  console.log('phase after begin:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'));
  await p.ev('window.__DCCH_TEAM_SIM__.confirmUltimate()'); await p.wait(900);
  console.log('after Aino ult:', await p.ev(`JSON.stringify({opt:window.__DCCH_TEAM_SIM__.state.ultOptions[${JSON.stringify(ainoId)}], energy:window.__DCCH_TEAM_SIM__.state.snap.units.find(u=>u.id===${JSON.stringify(ainoId)}).energy, view:window.__DCCH_TEAM_SIM__.state.view})`));
  // attempt again → toast must explain
  await p.ev(`window.__DCCH_TEAM_SIM__.beginUltimate(${JSON.stringify(ainoId)})`); await p.wait(300);
  console.log('toast after 2nd attempt:', await p.ev('document.querySelector("#toast")?.innerText.replace(/\\s+/g," ")'));
  console.log('phase unchanged:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'));
  // cast Xingyao ultimate (should still be allowed once)
  const xyId = await p.ev('(()=>{const u=window.__DCCH_TEAM_SIM__.state.snap.units.find(x=>x.name==="千语星遥");return u.id})()');
  console.log('xy:', xyId);
  await p.ev(`window.__DCCH_TEAM_SIM__.beginUltimate(${JSON.stringify(xyId)})`); await p.wait(2700);
  console.log('xy phase:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'));
  await p.ev('window.__DCCH_TEAM_SIM__.confirmUltimate()'); await p.wait(900);
  console.log('after XY ult:', await p.ev(`JSON.stringify({opt:window.__DCCH_TEAM_SIM__.state.ultOptions[${JSON.stringify(xyId)}], view:window.__DCCH_TEAM_SIM__.state.view})`));
  console.log('Aino energy after XY ult:', await p.ev(`window.__DCCH_TEAM_SIM__.state.snap.units.find(u=>u.id===${JSON.stringify(ainoId)}).energy.current`));
  console.log('Aino opt after XY ult:', await p.ev(`JSON.stringify(window.__DCCH_TEAM_SIM__.state.ultOptions[${JSON.stringify(ainoId)}])`));
  await p.ev(`window.__DCCH_TEAM_SIM__.beginUltimate(${JSON.stringify(ainoId)})`); await p.wait(400);
  console.log('toast Aino again after XY:', await p.ev('document.querySelector("#toast")?.innerText.replace(/\\s+/g," ")'));
  console.log('phase still:', await p.ev('window.__DCCH_TEAM_SIM__.state.ultPhase'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-1.2.2-ult-blocked.png');
  console.log('errors:', JSON.stringify((await p.errors()).filter(e=>!/favicon|404|Images loaded/.test(e))).slice(0,500));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
