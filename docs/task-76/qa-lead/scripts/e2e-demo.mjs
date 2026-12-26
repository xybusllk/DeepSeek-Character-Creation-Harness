import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html?demo=result');
  for (let i = 0; i < 40; i++) { await p.wait(1000); const done = await p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'); if (done) break; }
  console.log('result hidden:', await p.ev('document.querySelector("#resultModal").hidden'));
  console.log('state:', await p.ev('JSON.stringify({view:window.__DCCH_TEAM_SIM__.state.view, running:window.__DCCH_TEAM_SIM__.state.demoRunning, ended:window.__DCCH_TEAM_SIM__.state.snap&&window.__DCCH_TEAM_SIM__.state.snap.ended, round:window.__DCCH_TEAM_SIM__.state.snap&&window.__DCCH_TEAM_SIM__.state.snap.round, acts:window.__DCCH_TEAM_SIM__.state.snap&&window.__DCCH_TEAM_SIM__.state.snap.actionHistory.length})'));
  console.log('dpr:', await p.ev('document.querySelector("#resDpr")?.textContent'), 'total:', await p.ev('document.querySelector("#resTotal")?.textContent'), 'rounds:', await p.ev('document.querySelector("#resRounds")?.textContent'));
  console.log('src:', await p.ev('[...document.querySelectorAll("#resSources .src-table tbody tr")].map(x=>x.innerText.replace(/\\s+/g," ")).join(" || ").slice(0,1600)'));
  console.log('rows:', await p.ev('[...document.querySelectorAll("#resRows tr")].map(x=>x.innerText.replace(/\\s+/g," ")).join(" || ").slice(0,1200)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-demo-result.png');
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,2000));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
