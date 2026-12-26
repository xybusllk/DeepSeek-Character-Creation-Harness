import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(2800);
  console.log('panel visible text:', await p.ev('document.querySelector("#loadoutPanel")?.innerText.replace(/\\s+/g," ").slice(0,500)'));
  console.log('entry buttons:', await p.ev('JSON.stringify({overview:[...document.querySelectorAll("#loadoutOverview [data-loadout-open]")].map(x=>x.textContent.trim()), slot:[...document.querySelectorAll("#teamSlots [data-slot-loadout]")].map(x=>x.textContent.trim())})'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-1.2.1-setup-loadout-panel.png');
  // open gear via overview
  await p.ev('document.querySelector(`#loadoutOverview [data-loadout-open][data-tab="gear"]`).click()');
  await p.wait(600);
  console.log('gear modal:', await p.ev('JSON.stringify({hidden:document.querySelector("#loadoutModal").hidden,active:document.querySelector("#loadoutModal .lo-tab.active")?.textContent,gearCards:document.querySelectorAll("#loadoutModal .lo-gear-card").length,title:document.querySelector("#loadoutModal .lo-title")?.textContent})'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-1.2.1-gear-modal.png');
  // 2+2+2 preset then save
  await p.ev('document.querySelector(`#loadoutModal [data-lo-act="gear-preset"][data-v="222"]`).click()'); await p.wait(400);
  console.log('summary after 222:', await p.ev('document.querySelector("#loadoutModal .lo-set-summary")?.innerText.replace(/\\s+/g," ").slice(0,300)'));
  await p.ev('document.querySelector(`#loadoutModal [data-lo-act="save"]`).click()'); await p.wait(700);
  console.log('after save overview row:', await p.ev('document.querySelector("#loadoutOverview .lo-ov-row")?.innerText.replace(/\\s+/g," ").slice(0,500)'));
  console.log('after save invest:', await p.ev('window.__DCCH_TEAM_SIM__.state.invest'));
  // open weapon via overview
  await p.ev('document.querySelector(`#loadoutOverview [data-loadout-open][data-tab="weapon"]`).click()'); await p.wait(600);
  console.log('weapon modal:', await p.ev('JSON.stringify({hidden:document.querySelector("#loadoutModal").hidden,active:document.querySelector("#loadoutModal .lo-tab.active")?.textContent,weaponOptions:document.querySelectorAll("#loadoutModal select[data-lo-change=weapon] option").length,current:document.querySelector("#loadoutModal select[data-lo-change=weapon]")?.value})'));
  await p.ev('(()=>{const s=document.querySelector(`#loadoutModal select[data-lo-change="weapon"]`); s.value="weap-torquemada"; s.dispatchEvent(new Event("change",{bubbles:true})); return s.value})()'); await p.wait(500);
  console.log('selected other weapon:', await p.ev('document.querySelector("#loadoutModal .lo-weapon-name")?.innerText.replace(/\\s+/g," ").slice(0,200)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-1.2.1-weapon-modal.png');
  await p.ev('document.querySelector(`#loadoutModal [data-lo-act="save"]`).click()'); await p.wait(700);
  console.log('overview after weapon:', await p.ev('document.querySelector("#loadoutOverview .lo-ov-row")?.innerText.replace(/\\s+/g," ").slice(0,500)'));
  console.log('team meta after weapon:', await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-1.2.1-setup-after.png');
  // slot-level weapon button direct
  await p.ev('document.querySelector(`#teamSlots [data-slot-loadout][data-tab="weapon"]`).click()'); await p.wait(600);
  console.log('slot weapon direct active:', await p.ev('document.querySelector("#loadoutModal .lo-tab.active")?.textContent'), 'hidden:', await p.ev('document.querySelector("#loadoutModal").hidden'));
  await p.ev('document.querySelector(`#loadoutModal [data-lo-act="cancel"]`).click()'); await p.wait(300);
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,800));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
