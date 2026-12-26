import { startServer, launchEdge, newPage, waitFor } from './e2e-harness.mjs';
const server=await startServer(); const edge=await launchEdge();
try {
  const p=await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(3500);
  console.log('title:', await p.ev('document.title'));
  console.log('readyState:', await p.ev('document.readyState'));
  console.log('rosterCount:', await p.ev('document.querySelector("#rosterCount")?.textContent'));
  console.log('rosterCards:', await p.ev('document.querySelectorAll("#rosterGrid .roster-card").length'));
  console.log('teamSlots:', await p.ev('document.querySelectorAll("#teamSlots .team-slot").length'));
  console.log('teamNames:', await p.ev('[...document.querySelectorAll("#teamSlots .team-name")].map(x=>x.textContent.trim()).join("|")'));
  console.log('startDisabled:', await p.ev('document.querySelector("#btnStart")?.disabled'));
  console.log('wsBar:', await p.ev('document.querySelector("#wsBar")?.innerText.slice(0,200)'));
  console.log('errors:', JSON.stringify(await p.errors(),null,1).slice(0,3000));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-setup.png');
  p.close();
} catch(e){ console.error('ERR',e.stack); }
finally { try{edge.kill()}catch{}; server.close(); }
