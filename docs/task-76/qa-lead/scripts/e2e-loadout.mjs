import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server=await startServer(); const edge=await launchEdge();
try {
  const p=await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(2500);
  await p.ev('document.querySelector(`[data-slot-loadout="0"]`).click()');
  await p.wait(700);
  console.log('lo hidden?', await p.ev('document.querySelector("#loadoutModal").hidden'));
  console.log('lo title:', await p.ev('document.querySelector(".lo-title")?.textContent'));
  console.log('lo tabs:', await p.ev('[...document.querySelectorAll(".lo-tab")].map(x=>x.textContent).join("|")'));
  console.log('lo body text head:', await p.ev('document.querySelector(".lo-main")?.innerText.slice(0,400)'));
  console.log('lo preview:', await p.ev('document.querySelector(".lo-prev")?.innerText.slice(0,500)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-loadout-basic.png');
  // gear tab
  await p.ev('document.querySelector(`[data-lo-tab="gear"]`).click()');
  await p.wait(500);
  console.log('gear cards:', await p.ev('document.querySelectorAll(".lo-gear-card").length'));
  console.log('gear summary:', await p.ev('document.querySelector(".lo-set-summary")?.innerText.slice(0,300)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-loadout-gear.png');
  // 2+2+2 preset
  await p.ev('document.querySelector(`[data-lo-preset="222"]`)?.click() || document.querySelector(`[data-lo-act="gear-preset"][data-v="222"]`).click()');
  await p.wait(400);
  console.log('after 222 summary:', await p.ev('document.querySelector(".lo-set-summary")?.innerText.slice(0,400)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-loadout-222.png');
  console.log('errors:', JSON.stringify(await p.errors(),null,1).slice(0,1500));
  p.close();
} catch(e){ console.error('ERR',e.stack); }
finally { try{edge.kill()}catch{}; server.close(); }
