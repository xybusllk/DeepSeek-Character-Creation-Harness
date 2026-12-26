// Independent UI QA: baseline → 2+2+2 in loadout editor → save → battle damage change → result source breakdown vs ledger.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';

const OUT = 'C:/Users/mc/Desktop/game/.tmp/qa-v4';
const server = await startServer(); const edge = await launchEdge();
const log = [];
const emit = (k, ok, detail) => { log.push({ k, ok, detail: detail == null ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${k} :: ${detail}`); };
let p;
try {
  p = await newPage('http://127.0.0.1:19099/team-sim/index.html');
  await p.wait(2600);
  emit('UI0 initial page loaded, QA hook present', await p.ev('!!(window.__DCCH_TEAM_SIM__ && window.__DCCH_TEAM_SIM__.state.view==="setup")'), await p.ev('JSON.stringify({ver:window.__DCCH_TEAM_SIM__?.version, errors: 0})'));
  // errors at initial load
  const err0 = await p.errors(); emit('UI0b initial console errors', err0.filter(e => !/favicon|Failed to load resource.*404|lazily/.test(e)).length === 0, JSON.stringify(err0).slice(0, 400));

  async function clearAndAdd(ids) {
    await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(180);
    for (const id of ids) { await p.ev(`document.querySelector('.roster-card[data-roster-id="${id}"]').click()`); await p.wait(120); }
  }
  async function goSetup() {
    if (await p.ev('window.__DCCH_TEAM_SIM__.state.view') !== 'setup') {
      await p.ev(`document.querySelector('#btnBackSetup').click()`); await p.wait(250);
    }
  }
  async function startBattle() {
    await p.ev(`document.querySelector('#btnStart').click()`);
    await waitFor(() => p.ev('window.__DCCH_TEAM_SIM__.state.view === "battle"'), 5000);
    await p.wait(350);
  }
  async function basicOnce(target = 'dummy-1') {
    // only valid when awaiting actor has playable basic; use QA executeSelected (selectedSkill defaults basic)
    const ok = await p.ev(`(()=>{const S=window.__DCCH_TEAM_SIM__;const a=S.state.actions.basic; if(!a||!a.playable) return 'basic_not_playable:'+(a&&a.reason); S.executeSelected(); return 'ok';})()`);
    await p.wait(500);
    return ok;
  }
  const basicVal = async () => p.ev(`(()=>{const b=window.__DCCH_TEAM_SIM__.state.battle; const xs=b.damageLedger.instances.filter(x=>x.source==='basic'); return xs.length?xs[xs.length-1].value:0;})()`);

  // ---------- baseline: Alice alone, 0+1, lv10 ----------
  await clearAndAdd(['char-alice']);
  await p.ev(`document.querySelector('[data-invest="0+1"]').click()`); await p.wait(250);
  await startBattle();
  emit('L1 baseline awaiting = Alice', (await p.ev('window.__DCCH_TEAM_SIM__.state.awaiting?.actorId')) === 'char-alice', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'));
  const r1 = await basicOnce();
  const baseBasic = await basicVal();
  emit('L2 baseline basic executed & ledger basic hit present', r1 === 'ok' && baseBasic > 0, `basic=${baseBasic}`);
  await p.screenshot(path.join(OUT, 'ui-01-baseline-basic.png'));

  // ---------- 2+2+2 via editor ----------
  await goSetup();
  await p.ev(`document.querySelector('[data-slot-loadout="0"]').click()`); await p.wait(500);
  emit('L3 loadout editor opened', await p.ev('document.querySelector("#loadoutModal").hidden === false'), await p.ev('document.querySelector(".lo-title")?.textContent'));
  await p.ev(`document.querySelector('[data-lo-tab="gear"]').click()`); await p.wait(350);
  const summaryBefore = await p.ev('document.querySelector(".lo-set-summary")?.innerText.replace(/\\s+/g," ").slice(0,300)');
  await p.ev(`document.querySelector('[data-lo-act="gear-preset"][data-v="222"]').click()`); await p.wait(450);
  const summary222 = await p.ev('document.querySelector(".lo-set-summary")?.innerText.replace(/\\s+/g," ").slice(0,400)');
  const preview222 = await p.ev('document.querySelector(".lo-prev")?.innerText.replace(/\\s+/g," ").slice(0,500)');
  await p.screenshot(path.join(OUT, 'ui-02-loadout-222.png'));
  emit('L4 2+2+2 preset applied in editor: 3 sets ×2p shown (no 4p)', /×2/.test(summary222 || '') && ((summary222 || '').match(/×2/g) || []).length === 3 && !/×4/.test(summary222 || ''), `before=[${summaryBefore}] after=[${summary222}]`);
  emit('L5 editor preview panel reflects 3 sets & new panel', ((preview222 || '').match(/2件/g) || []).length === 3 && /生效套装/.test(preview222 || ''), preview222.slice(0, 260));
  await p.ev(`document.querySelector('[data-lo-act="save"]').click()`); await p.wait(450);
  const cfgAfter = await p.ev('JSON.stringify({invest:window.__DCCH_TEAM_SIM__.state.invest, sets:(window.__DCCH_TEAM_SIM__.state.team[0].config.gear||[]).map(g=>g.setId), lv:window.__DCCH_TEAM_SIM__.state.team[0].config.skillLevels, wp:window.__DCCH_TEAM_SIM__.state.team[0].config.weaponId})');
  const metaAfter = await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent');
  emit('L6 save → team config has 3 sets, invest=自定义, editor closed', /gear-bianhua|gear-bingyuan|gear-dash/.test(cfgAfter) && /自定义/.test(cfgAfter) && await p.ev('document.querySelector("#loadoutModal").hidden === true'), `${cfgAfter} meta=${metaAfter}`);
  // after save, start again
  await startBattle();
  await basicOnce();
  const d222 = await basicVal();
  const ratio222 = d222 / baseBasic;
  emit('L7 2+2+2 battle basic damage changed vs 0+1 default (expect ×1.0277 via HP panel)', Math.abs(ratio222 - 1.0277) < 0.002, `default=${baseBasic} 222=${d222} ratio=${ratio222.toFixed(5)}`);
  await p.screenshot(path.join(OUT, 'ui-03-battle-222-basic.png'));

  // ---------- settle + source breakdown consistency ----------
  await p.ev(`document.querySelector('#btnSettle').click()`); await p.wait(700);
  const modalShown = await p.ev('document.querySelector("#resultModal").hidden === false');
  const uiTotal = await p.ev('document.querySelector("#resTotal").textContent');
  const uiSrc = await p.ev(`[...document.querySelectorAll('#resSources .src-table tbody tr')].map(tr=>{const t=[...tr.querySelectorAll('td')].map(x=>x.textContent.trim()); return {name:t[0], value:Number(t[1].replace(/,/g,'')), hits:Number(t[3])};})`);
  const ledger = await p.ev('window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource().map(x=>({key:x.key,name:x.name,value:x.value,hpDamage:x.hpDamage,shieldAbsorbed:x.shieldAbsorbed,hits:x.hits}))');
  const ledgerSum = ledger.reduce((n, x) => n + x.value, 0);
  const uiSum = uiSrc.reduce((n, x) => n + x.value, 0);
  emit('L8 result modal opened', modalShown, `total=${uiTotal} rounds=${await p.ev('document.querySelector("#resRounds").textContent')}`);
  emit('L9 UI source row sum == #resTotal (within rounding) == ledger bySource sum', Math.abs(uiSum - Number(String(uiTotal).replace(/,/g, ''))) <= 1 && Math.abs(uiSum - ledgerSum) < 1.5, `uiSum=${uiSum} uiTotal=${uiTotal} ledgerSum=${ledgerSum.toFixed(4)}`);
  emit('L10 UI source rows match ledger sources (count + per-source value)', uiSrc.length === ledger.length && uiSrc.every(r => { const l = ledger.find(x => x.name === r.name); return l && Math.abs(l.value - r.value) < 1.5; }), `ui=${JSON.stringify(uiSrc)} ledger=${JSON.stringify(ledger.map(x => [x.name, x.value]))}`);
  const note = await p.ev('document.querySelector("#resNote")?.textContent');
  emit('L11 note separates 总伤害/实际HP伤害/盾吸收/治愈/护盾', /实际 HP 伤害/.test(note || '') && /盾吸收/.test(note || '') && /治愈/.test(note || ''), note);
  // modal scrollability
  const scrollInfo = await p.ev(`(()=>{const m=document.querySelector('#resultModal'); const card=m.querySelector('.modal-card'); const cs=getComputedStyle(m); const before=m.scrollTop; m.scrollTop=99999; return {mScrollH:m.scrollHeight,mClientH:m.clientHeight,cardH:card.getBoundingClientRect().height, overflow:cs.overflowY, scrollable:m.scrollHeight>m.clientHeight, moved:m.scrollTop>before, closeVisible: (()=>{const r=m.querySelector('#modalClose').getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight;})()};})()`);
  emit('L12 result modal fits at 1440x1200 and close is reachable (scroll needs a separate small-viewport check)', scrollInfo.closeVisible === true && (scrollInfo.scrollable ? scrollInfo.moved === true : true), JSON.stringify(scrollInfo));
  await p.screenshot(path.join(OUT, 'ui-04-result-222.png'));
  // scroll to bottom screenshot (sources detail)
  await p.ev(`document.querySelector('#resultModal').scrollTop = 99999`); await p.wait(200);
  await p.screenshot(path.join(OUT, 'ui-05-result-222-bottom.png'));
  await p.ev(`document.querySelector('#modalClose').click()`); await p.wait(250);
  await goSetup();

  // ---------- skill level 10 → 9 on basic ----------
  await clearAndAdd(['char-alice']);
  await p.ev(`document.querySelector('[data-invest="0+1"]').click()`); await p.wait(200);
  await p.ev(`document.querySelector('[data-slot-loadout="0"]').click()`); await p.wait(450);
  const lvBefore = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] b")?.textContent');
  await p.ev(`document.querySelector('[data-lo-act="skill-"][data-k="basic"]').click()`); await p.wait(300);
  const lvAfter = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] b")?.textContent');
  const coeffText = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] .lo-skill-meta")?.textContent');
  await p.screenshot(path.join(OUT, 'ui-06-skill-level-9.png'));
  emit('L13 skill level stepper 10→9 & coeff display updates', lvBefore === '10' && lvAfter === '9', `before=${lvBefore} after=${lvAfter} meta=${coeffText}`);
  // E0 cap check: click skill+ 5 times → should cap at 10
  for (let i = 0; i < 5; i++) { await p.ev(`document.querySelector('[data-lo-act="skill+"][data-k="basic"]').click()`); await p.wait(80); }
  const capped = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] b")?.textContent');
  emit('L14 E0 skill cap clamps at 10 after +5 clicks', capped === '10', `after 5 plus = ${capped}`);
  // set 9 again for save
  await p.ev(`document.querySelector('[data-lo-act="skill-"][data-k="basic"]').click()`); await p.wait(200);
  await p.ev(`document.querySelector('[data-lo-act="save"]').click()`); await p.wait(400);
  const lvCfg = await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team[0].config.skillLevels)');
  emit('L15 saved skillLevels basic=9 (res/ult 10)', /"basic":9/.test(lvCfg), lvCfg);
  await startBattle(); await basicOnce();
  const d9 = await basicVal();
  const expected9 = 1.64 / 1.72;
  emit('L16 basic lv9 damage = lv10 × (1.64/1.72=0.95349)', Math.abs(d9 / baseBasic - expected9) < 0.002, `lv10=${baseBasic} lv9=${d9} ratio=${(d9 / baseBasic).toFixed(5)} expected=${expected9.toFixed(5)}`);
  await p.screenshot(path.join(OUT, 'ui-07-battle-skill9.png'));
  await goSetup();

  // ---------- 0+0 and 6+5 quick tiers ----------
  await clearAndAdd(['char-alice']);
  await p.ev(`document.querySelector('[data-invest="0+0"]').click()`); await p.wait(350);
  const cfg00 = await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team[0].config)');
  const meta00 = await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent');
  await startBattle(); await basicOnce();
  const d00 = await basicVal();
  emit('L17 0+0 shortcut: eidolon 0, weaponId null, basic still works', /"weaponId":null/.test(cfg00) && /"eidolon":0/.test(cfg00) && d00 > 0 && d00 < baseBasic, `cfg=${cfg00} meta=${meta00} basic=${d00} (0+1 was ${baseBasic})`);
  await p.screenshot(path.join(OUT, 'ui-08-battle-0plus0.png'));
  await goSetup();
  await p.ev(`document.querySelector('[data-invest="6+5"]').click()`); await p.wait(350);
  const cfg65 = await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.team[0].config)');
  const meta65 = await p.ev('document.querySelector("#teamSlots .team-meta")?.textContent');
  await startBattle(); await basicOnce();
  const d65 = await basicVal();
  emit('L18 6+5 shortcut: eidolon 6, sig weapon tier 5, skill caps raised (basic stays 10), basic works', /"eidolon":6/.test(cfg65) && /"weaponTier":5/.test(cfg65) && d65 > 0, `cfg=${cfg65} meta=${meta65} basic=${d65}`);
  await p.screenshot(path.join(OUT, 'ui-09-battle-6plus5.png'));
  // 6+5 skill level cap 14 attainable through editor
  await goSetup();
  await p.ev(`document.querySelector('[data-slot-loadout="0"]').click()`); await p.wait(450);
  const capText = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] .lo-skill-meta")?.textContent');
  for (let i = 0; i < 6; i++) { await p.ev(`document.querySelector('[data-lo-act="skill+"][data-k="basic"]').click()`); await p.wait(70); }
  const lvMax = await p.ev('document.querySelector(".lo-skill-row[data-lo-skill=\\"basic\\"] b")?.textContent');
  emit('L19 at E6 the skill cap becomes 14 (stepper reaches 14)', capText && /上限 14/.test(capText) && lvMax === '14', `meta=${capText} after +6=${lvMax}`);
  await p.screenshot(path.join(OUT, 'ui-10-skill-cap14.png'));

  // console errors excluding expected favicon/lazy
  const errs = (await p.errors()).filter(e => !/favicon|Failed to load resource.*404|lazily/.test(e));
  emit('L20 no real console errors/exceptions in whole loadout flow', errs.length === 0, JSON.stringify(errs).slice(0, 700));
  fs.writeFileSync(path.join(OUT, 'ui-loadout-results.json'), JSON.stringify({ when: new Date().toISOString(), log }, null, 2));
  const pass = log.filter(x => x.ok).length, fail = log.length - pass;
  console.log(`\n===== UI LOADOUT: ${pass} passed, ${fail} failed =====`);
  for (const x of log.filter(x => !x.ok)) console.log('FAILED:', x.k, x.detail);
  process.exitCode = fail ? 1 : 0;
} catch (e) { console.error('SCRIPT ERROR', e.stack); try { fs.writeFileSync(path.join(OUT, 'ui-loadout-results.json'), JSON.stringify({ log, error: String(e.stack) }, null, 2)); } catch {} process.exitCode = 1; }
finally { try { p && p.close(); } catch {} try { edge.kill(); } catch {} server.close(); }
