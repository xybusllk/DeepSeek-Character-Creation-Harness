// Independent UI QA part 2: target highlight, ally-target ultimates, test dummy switches, full-energy gate, resource display.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';

const OUT = 'C:/Users/mc/Desktop/game/.tmp/qa-v4';
const server = await startServer(); const edge = await launchEdge();
const log = [];
const emit = (k, ok, detail) => { log.push({ k, ok: !!ok, detail: detail == null ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${k} :: ${detail}`); };
let p;
const S = 'window.__DCCH_TEAM_SIM__';
try {
  p = await newPage('http://127.0.0.1:19099/team-sim/index.html');
  await p.wait(2600);

  const key = async (k, code, kc) => {
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc });
    await p.wait(300);
  };
  const reload = async () => {
    try { await p.ev('location.reload()'); } catch { /* context destroyed */ }
    await waitFor(async () => { try { return await p.ev('!!(window.__DCCH_TEAM_SIM__ && window.__DCCH_TEAM_SIM__.state && window.__DCCH_TEAM_SIM__.state.view === "setup")'); } catch { return false; } }, 9000);
    await p.wait(800);
    p.events.length = 0;
  };
  const clearAndAdd = async (ids) => {
    await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(180);
    for (const id of ids) { await p.ev(`document.querySelector('.roster-card[data-roster-id="${id}"]').click()`); await p.wait(140); }
  };
  const start = async () => {
    await p.ev(`document.querySelector('#btnStart').click()`);
    await waitFor(() => p.ev('window.__DCCH_TEAM_SIM__.state.view === "battle"'), 5000);
    await p.wait(500);
  };
  const confirm = async () => { await p.ev(`document.querySelector('#btnConfirm').click()`); await p.wait(550); };
  const snapSrcs = async () => p.ev(`window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource().map(x=>x.key)`);
  const toastTxt = async () => p.ev(`document.querySelector('#toast')?.textContent || ''`);

  /* ================= A. target highlight / Q-E only switch / 0-round settle guard ================= */
  console.log('\n== A. target highlight / skill toggle / 0-round settlement guard ==');
  await clearAndAdd(['char-alice']);
  await p.ev(`document.querySelector('[data-count="5"]').click()`); await p.wait(250);
  await p.ev(`document.querySelector('[data-invest="0+1"]').click()`); await p.wait(250);
  await start();
  const a0 = await p.ev(`(()=>{const s=${S}.state; return {aw:s.awaiting&&s.awaiting.actorId, sel:s.selectedSkill, selCount:document.querySelectorAll('#targets .dummy.selected').length, inRange:document.querySelectorAll('#targets .dummy.in-range').length, acts:s.battle.actionHistory.length, hint:document.querySelector('#rangeHint').textContent};})()`);
  emit('A1 basic (single) highlights exactly 1 selected/in-range target of 5', a0.selCount === 1 && a0.inRange === 1 && a0.sel === 'basic', JSON.stringify(a0));
  await p.ev(`document.querySelector('#btnResonance').click()`); await p.wait(450);
  const a1 = await p.ev(`(()=>{const s=${S}.state; return {sel:s.selectedSkill, selCount:document.querySelectorAll('#targets .dummy.selected').length, inRange:document.querySelectorAll('#targets .dummy.in-range').length, tags:[...document.querySelectorAll('#targets .dummy .dummy-tag')].map(x=>x.textContent), acts:s.battle.actionHistory.length, hint:document.querySelector('#rangeHint').textContent, label:document.querySelector('#confirmLabel').textContent};})()`);
  emit('A2 clicking 元素共鸣 only switches (no action executed) and AOE highlights all 5 dummies', a1.sel === 'resonance' && a1.inRange === 5 && a1.selCount === 1 && a1.acts === 0, JSON.stringify(a1));
  await p.screenshot(path.join(OUT, 'ui-11-aoe-highlight.png'));
  const t0 = await p.ev(`window.__DCCH_TEAM_SIM__.state.enemyTargetId`);
  await key('d', 'KeyD', 68);
  const t1 = await p.ev(`window.__DCCH_TEAM_SIM__.state.enemyTargetId`);
  const selTarget = await p.ev(`document.querySelector('#targets .dummy.selected')?.dataset.target`);
  emit('A3 D key cycles main target (dummy-1 → dummy-2) and moves .selected', t0 === 'dummy-1' && t1 === 'dummy-2' && selTarget === 'dummy-2', `${t0} → ${t1}; selected=${selTarget}`);
  await p.ev(`document.querySelector('#targets .dummy[data-target="dummy-4"]').click()`); await p.wait(350);
  const t2 = await p.ev(`window.__DCCH_TEAM_SIM__.state.enemyTargetId`);
  emit('A4 clicking a dummy sets main target', t2 === 'dummy-4', `enemyTargetId=${t2}`);
  // 0-turn settlement guard: no turn action yet (only selection switches)
  await p.ev(`document.querySelector('#btnSettle').click()`); await p.wait(400);
  const g0 = await p.ev(`({hidden:document.querySelector('#resultModal').hidden, toast:(document.querySelector('#toast')?.textContent||'')})`);
  emit('A5 settle blocked with 0 character turn actions (toast, modal stays hidden)', g0.hidden === true && /还不能结算/.test(g0.toast), JSON.stringify(g0));
  // back to basic + execute a real turn action → settle opens
  await p.ev(`document.querySelector('#btnBasic').click()`); await p.wait(300);
  await confirm();
  const g1 = await p.ev(`({acts:window.__DCCH_TEAM_SIM__.state.battle.actionHistory.length, hidden:document.querySelector('#resultModal').hidden, awaiting:window.__DCCH_TEAM_SIM__.state.awaiting&&window.__DCCH_TEAM_SIM__.state.awaiting.actorId})`);
  emit('A6 one basic turn action executed via UI (solo Alice; dummies auto-act and Alice awaits again)', g1.acts >= 1 && g1.hidden === true, JSON.stringify(g1));
  await p.ev(`document.querySelector('#btnSettle').click()`); await p.wait(600);
  const g2 = await p.ev(`({hidden:document.querySelector('#resultModal').hidden, total:document.querySelector('#resTotal').textContent})`);
  emit('A7 settle opens after ≥1 turn action', g2.hidden === false, JSON.stringify(g2));
  await p.screenshot(path.join(OUT, 'ui-12-settle-after-1act.png'));

  /* ================= B. ally-target ultimates (Belrand / Aino) ================= */
  console.log('\n== B. ally-target ultimates: highlight, click/A-D target, Esc cancel, insert does not take turn ==');
  await reload();
  await clearAndAdd(['char-belrand', 'char-hoshimi-aino', 'char-alice', 'char-karni']);
  await start();
  const b0 = await p.ev(`(()=>{const s=${S}.state; return {aw:s.awaiting&&s.awaiting.actorId, ults:Object.fromEntries(Object.entries(s.ultOptions).map(([k,v])=>[k,{playable:v.playable,targetType:v.targetType,targetMode:v.targetMode,reason:v.reason||''}])), energy:s.snap.units.filter(u=>u.side==='ally').map(u=>[u.id,Math.round(u.energy.current),u.energy.max])};})()`);
  emit('B1 at full energy Belrand & Aino ultimate are playable with targetMode=ally', b0.ults['char-belrand'] && b0.ults['char-belrand'].playable && b0.ults['char-belrand'].targetMode === 'ally' && b0.ults['char-hoshimi-aino'] && b0.ults['char-hoshimi-aino'].playable && b0.ults['char-hoshimi-aino'].targetMode === 'ally', JSON.stringify(b0.ults));
  await p.ev(`document.querySelector('[data-ult="char-belrand"]').click()`);
  await waitFor(() => p.ev(`window.__DCCH_TEAM_SIM__.state.ultPhase === 'targeting'`), 8000);
  const b1 = await p.ev(`(()=>{const s=${S}.state; return {phase:s.ultPhase, allyTargets:document.querySelectorAll('#teamRow .member.ally-target').length, allySel:document.querySelectorAll('#teamRow .member.ally-selected').length, enemyInRange:document.querySelectorAll('#targets .dummy.in-range').length, dummyTags:[...document.querySelectorAll('#targets .dummy .dummy-tag')].map(x=>x.textContent), hint:document.querySelector('#ultExecHint').textContent, label:document.querySelector('#ultExecLabel').textContent, allyTargetId:s.allyTargetId, ultPhaseHint:document.querySelector('#rangeHint').textContent};})()`);
  emit('B2 Belrand ult targeting: 4 ally-target highlighted, 0 enemy in-range, hint says click members', b1.phase === 'targeting' && b1.allyTargets === 4 && b1.allySel === 1 && b1.enemyInRange === 0 && /点击队员/.test(b1.hint), JSON.stringify(b1));
  await p.screenshot(path.join(OUT, 'ui-13-belrand-ally-ult-target.png'));
  // A/D should cycle ally target
  const at0 = await p.ev(`window.__DCCH_TEAM_SIM__.state.allyTargetId`);
  await key('d', 'KeyD', 68);
  const at1 = await p.ev(`window.__DCCH_TEAM_SIM__.state.allyTargetId`);
  emit('B3 A/D cycles ally target during ult targeting', at0 !== at1 && !!at1, `${at0} → ${at1}`);
  // click a member: hint says click member; expect allyTargetId changes (test a different member than current)
  const clicked = await p.ev(`(()=>{const s=window.__DCCH_TEAM_SIM__.state; const cur=s.allyTargetId; const m=[...document.querySelectorAll('#teamRow .member[data-ally-id]')].find(x=>x.dataset.allyId!==cur); if(!m) return {before:cur,after:cur,id:''}; const id=m.dataset.allyId; m.click(); return {before:cur, after:window.__DCCH_TEAM_SIM__.state.allyTargetId, id};})()`);
  await p.wait(350);
  emit('B4 clicking an ally member during ult targeting selects it (as #ultExecHint says)', clicked.after === clicked.id && clicked.before !== clicked.after, JSON.stringify(clicked));
  await p.screenshot(path.join(OUT, 'ui-14-belrand-ally-ult-after-click.png'));
  // Esc cancels without spending energy
  const en0 = await p.ev(`Math.round(window.__DCCH_TEAM_SIM__.state.snap.units.find(u=>u.id==='char-belrand').energy.current)`);
  await key('Escape', 'Escape', 27);
  const b2 = await p.ev(`(()=>{const s=${S}.state; return {phase:s.ultPhase, en:Math.round(s.snap.units.find(u=>u.id==='char-belrand').energy.current), aw:s.awaiting&&s.awaiting.actorId};})()`);
  emit('B5 Esc cancels ultimate targeting without spending energy / changing actor', b2.phase == null && b2.en === en0, `phase=${b2.phase} energy ${en0}→${b2.en} actor=${b2.aw}`);
  // begin again and execute; must not take turn / not change actor
  await p.ev(`document.querySelector('[data-ult="char-belrand"]').click()`);
  await waitFor(() => p.ev(`window.__DCCH_TEAM_SIM__.state.ultPhase === 'targeting'`), 8000);
  const awBefore = await p.ev(`window.__DCCH_TEAM_SIM__.state.awaiting.actorId`);
  const enBefore = await p.ev(`Math.round(window.__DCCH_TEAM_SIM__.state.snap.units.find(u=>u.id==='char-belrand').energy.current)`);
  await p.ev(`document.querySelector('#ultExecBtn').click()`); await p.wait(700);
  const b3 = await p.ev(`(()=>{const s=${S}.state; const acts=s.battle.actionHistory; const last=acts[acts.length-1]; return {phase:s.ultPhase, aw:s.awaiting&&s.awaiting.actorId, en:Math.round(s.snap.units.find(u=>u.id==='char-belrand').energy.current), srcs:s.battle.damageLedger.bySource().map(x=>x.key), last:last&&{actor:last.actorId,kind:last.actionKind,skill:last.skillKey}, aoeHits:s.battle.damageLedger.instances.filter(i=>i.skillKey==='ultimate'&&i.actorId==='char-belrand').length};})()`);
  emit('B6 Belrand ult executes: insert (no turn), actor unchanged, energy −120, AOE dealt damage', b3.phase == null && b3.aw === awBefore && enBefore - b3.en === 120 && b3.last && b3.last.kind === 'insert' && b3.srcs.includes('ultimate') && b3.aoeHits >= 1, JSON.stringify(b3));
  await p.screenshot(path.join(OUT, 'ui-15-belrand-ult-after.png'));
  // Aino ult
  const ainoPlay = await p.ev(`({playable:${S}.state.ultOptions['char-hoshimi-aino']?.playable, en:Math.round(${S}.state.snap.units.find(u=>u.id==='char-hoshimi-aino').energy.current)})`);
  if (ainoPlay.playable) {
    await p.ev(`document.querySelector('[data-ult="char-hoshimi-aino"]').click()`);
    await waitFor(() => p.ev(`window.__DCCH_TEAM_SIM__.state.ultPhase === 'targeting'`), 8000);
    const b4 = await p.ev(`(()=>{const s=${S}.state; return {allyTargets:document.querySelectorAll('#teamRow .member.ally-target').length, hint:document.querySelector('#ultExecHint').textContent, label:document.querySelector('#ultExecLabel').textContent};})()`);
    emit('B7 Aino ult targeting (all allies highlighted) and hint', b4.allyTargets === 4, JSON.stringify(b4));
    await p.screenshot(path.join(OUT, 'ui-16-aino-ally-ult-target.png'));
    const awB = await p.ev(`window.__DCCH_TEAM_SIM__.state.awaiting.actorId`);
    await p.ev(`document.querySelector('#ultExecBtn').click()`); await p.wait(800);
    const b5 = await p.ev(`(()=>{const s=${S}.state; const u=s.snap.units.find(u=>u.id==='char-alice'); return {aw:s.awaiting&&s.awaiting.actorId, srcs:s.battle.damageLedger.bySource().map(x=>x.key), fields:(s.snap.fields||[]).map(f=>f.name||f.id), buffs:s.snap.units.filter(x=>x.side==='ally').map(x=>[x.name,x.buffs.map(b=>b.name).filter(n=>/追光/.test(n))]), chips:[...document.querySelectorAll('#teamRow .buff-chip')].map(x=>x.textContent).filter(t=>/追光/.test(t)).slice(0,3)};})()`);
    emit('B8 Aino ult executed: actor unchanged, field/buff 追光者 visible', b5.aw === awB && b5.fields.length > 0 && b5.chips.length > 0, JSON.stringify(b5).slice(0, 600));
    await p.screenshot(path.join(OUT, 'ui-17-aino-ult-after.png'));
  } else emit('B7 Aino ult playable after Belrand ult', false, JSON.stringify(ainoPlay));

  /* ================= C. resource display / full-energy gate for Alice ================= */
  console.log('\n== C. resource display + full-energy gate ==');
  await reload();
  await clearAndAdd(['char-alice']);
  await start(); // default startEnergy = full
  const c0 = await p.ev(`(()=>{const s=${S}.state; const u=s.snap.units.find(x=>x.id==='char-alice'); const act=s.availableActions?null:null; const ult=s.ultOptions['char-alice']; return {full:u.resources, energy:u.energy, resourceMeta:u.resourceMeta||null, buildMeta:u.build&&u.build.resourceMeta||null, ultPlayable:ult&&ult.playable, ultReason:ult&&ult.reason, domEnergy:document.querySelector('#teamRow .member [class*=energy], #teamRow .energy-row')?.innerText, teamRow:s.snap.units.length&&document.querySelector('#teamRow').innerText.slice(0,600)};})()`);
  emit('C1 startEnergy=full → Alice 期望=12, ultimate playable in UI', c0.full['期望'] === 12 && c0.ultPlayable === true, `期望=${c0.full['期望']} ult=${c0.ultPlayable} reason=${c0.ultReason || ''}`);
  emit('C2 snapshot carries resourceMeta and resource bar shows cap (期望 12 / 12)', !!c0.resourceMeta && /期望/.test(c0.domEnergy || '') && /12\s*\/\s*12/.test(c0.domEnergy || ''), `snapshot.resourceMeta=${JSON.stringify(c0.resourceMeta)}; DOM=[${(c0.domEnergy || '').replace(/\s+/g, ' ')}]`);
  await p.screenshot(path.join(OUT, 'ui-18-alice-full-resource.png'));
  await reload();
  await clearAndAdd(['char-alice']);
  await p.ev(`document.querySelector('[data-energy="empty"]').click()`); await p.wait(300);
  await start();
  const c3 = await p.ev(`(()=>{const s=${S}.state; const u=s.snap.units.find(x=>x.id==='char-alice'); const ult=s.ultOptions['char-alice']; return {res:u.resources, ultPlayable:ult&&ult.playable, reason:ult&&ult.reason};})()`);
  emit('C3 startEnergy=empty → Alice 期望=0, ultimate not playable (regression)', c3.res['期望'] === 0 && c3.ultPlayable === false, JSON.stringify(c3));

  /* ================= D. test-dummy options — Rolandda counter / shield ================= */
  console.log('\n== D. test dummies: Rolandda taunt+counter, shield, finite HP ==');
  await reload();
  await clearAndAdd(['char-rolanda']);
  await p.ev(`document.querySelector('[data-count="1"]').click()`); await p.wait(250);
  await p.ev(`document.querySelector('#optDummyAttack').click()`);
  await p.ev(`document.querySelector('#optDummyFinite').click()`);
  await p.ev(`document.querySelector('#optDummyShield').click()`);
  await p.wait(300);
  const d0 = await p.ev(`({attack:${S}.state.dummyAttack, finite:${S}.state.dummyFinite, shield:${S}.state.dummyShield})`);
  emit('D1 dummy option checkboxes change state (attack/finite/shield)', d0.attack === true && d0.finite === true && d0.shield === true, JSON.stringify(d0));
  await start();
  const d1 = await p.ev(`(()=>{const s=${S}.state; const d=s.snap.units.find(u=>u.side==='enemy'); return {hp:d.hp,max:d.maxHp,inf:d.infiniteHp,shield:d.shield,aw:s.awaiting&&s.awaiting.actorId, hpTxt:document.querySelector('#targets .dummy .hp-num')?.textContent, shieldChip:document.querySelector('#targets .dummy .shield-chip')?.textContent||'', rules:{attack:s.battle.config.rules.dummyAttack,hp:s.battle.config.rules.dummyHp,shield:s.battle.config.rules.dummyShield}};})()`);
  emit('D2 dummy has finite HP 10000 + shield 3000 + attacks; UI shows both', d1.hp === 10000 && d1.inf === false && d1.shield === 3000 && d1.rules.attack === 'basic' && /3,000|3000/.test(d1.shieldChip) && /10,000/.test(d1.hpTxt || ''), JSON.stringify(d1));
  await p.screenshot(path.join(OUT, 'ui-19-dummy-test-options.png'));
  // drive: Rolandda resonance (taunt) then basics until counter appears
  let drove = 0; let sawCounter = false, sawDummy = false;
  while (drove < 8) {
    const cur = await p.ev(`window.__DCCH_TEAM_SIM__.state.awaiting && window.__DCCH_TEAM_SIM__.state.awaiting.actorId`);
    if (!cur) break;
    if (cur !== 'char-rolanda') { await p.ev(`window.__DCCH_TEAM_SIM__.endTurnBySkip()`); await p.wait(350); continue; }
    if (drove === 0) { await p.ev(`document.querySelector('#btnResonance').click()`); await p.wait(300); }
    else { await p.ev(`document.querySelector('#btnBasic').click()`); await p.wait(250); }
    await confirm(); drove++;
    const srcs = await snapSrcs();
    if (srcs.includes('counter')) sawCounter = true;
    if (srcs.includes('dummy')) sawDummy = true;
    if (sawCounter && sawDummy && drove >= 3) break;
    if (await p.ev('window.__DCCH_TEAM_SIM__.state.snap.ended')) break;
  }
  const d2 = await p.ev(`(()=>{const s=${S}.state; return {srcs:s.battle.damageLedger.bySource().map(x=>({key:x.key,value:Math.round(x.value),hits:x.hits,sh:x.shieldAbsorbed||0,hp:x.hpDamage||0})), shieldNow:s.snap.units.find(u=>u.side==='enemy').shield, hpNow:s.snap.units.find(u=>u.side==='enemy').hp, buffs:s.snap.units.find(u=>u.id==='char-rolanda').buffs.map(b=>b.name), drove:0};})()`);
  emit('D3 dummy attack lands on taunted Rolandda → ledger has "dummy" (incoming) and "counter" (反击)', sawDummy && sawCounter, JSON.stringify(d2.srcs));
  emit('D4 shield absorption > 0 in dummy test (拆垒/护盾类可触发)', d2.srcs.some(x => x.sh > 0), JSON.stringify(d2.srcs.filter(x => x.sh > 0)));
  await p.screenshot(path.join(OUT, 'ui-20-rolandda-counter.png'));

  /* ================= E. Karni execution (处决) via finite HP dummy ================= */
  console.log('\n== E. Karni execution on finite HP dummy via UI ==');
  await reload();
  await clearAndAdd(['char-karni']);
  await p.ev(`document.querySelector('[data-count="1"]').click()`); await p.wait(200);
  await p.ev(`document.querySelector('#optDummyFinite').click()`);
  await p.ev(`document.querySelector('#optDummyShield').click()`);
  await p.ev(`document.querySelector('[data-invest="0+0"]').click()`); await p.wait(300);
  // open editor: E6, basic level 1
  await p.ev(`document.querySelector('[data-slot-loadout="0"]').click()`); await p.wait(500);
  await p.ev(`document.querySelector('[data-lo-act="eidolon"][data-v="6"]').click()`); await p.wait(300);
  for (let i = 0; i < 9; i++) { await p.ev(`document.querySelector('[data-lo-act="skill-"][data-k="basic"]').click()`); await p.wait(70); }
  const e0 = await p.ev(`({lv:document.querySelector('.lo-skill-row[data-lo-skill="basic"] b')?.textContent, eid:document.querySelector('#loStatus')?.textContent})`);
  await p.ev(`document.querySelector('[data-lo-act="save"]').click()`); await p.wait(400);
  const eCfg = await p.ev(`JSON.stringify(${S}.state.team[0].config)`);
  emit('E1 UI sets Karni E6 + basic lv1 + 0+0 for execution test', /"eidolon":6/.test(eCfg) && /"basic":1/.test(eCfg) && /"weaponId":null/.test(eCfg), `${eCfg}; editor ${JSON.stringify(e0)}`);
  await start();
  const e1 = await p.ev(`(()=>{const s=${S}.state; const d=s.snap.units.find(u=>u.side==='enemy'); return {hp:d.hp,shield:d.shield,aw:s.awaiting&&s.awaiting.actorId};})()`);
  emit('E2 finite-HP dummy 10000+shield 3000 started', e1.hp === 10000 && e1.shield === 3000, JSON.stringify(e1));
  let exec = false, execInst = null, steps = 0;
  for (let i = 0; i < 6; i++) {
    const cur = await p.ev(`window.__DCCH_TEAM_SIM__.state.awaiting && window.__DCCH_TEAM_SIM__.state.awaiting.actorId`);
    if (!cur) break;
    if (cur !== 'char-karni') { await p.ev(`window.__DCCH_TEAM_SIM__.endTurnBySkip()`); await p.wait(250); continue; }
    await p.ev(`document.querySelector('#btnBasic').click()`); await p.wait(200);
    await confirm(); steps++;
    const inst = await p.ev(`(()=>{const s=${S}.state; const xs=s.battle.damageLedger.instances.filter(i=>i.source==='bloom'); return xs.length?{src:xs[0].source,skill:xs[0].skillName,value:Math.round(xs[0].value),label:xs[0].label}:null;})()`);
    if (inst) { exec = true; execInst = inst; break; }
    if (await p.ev('window.__DCCH_TEAM_SIM__.state.snap.ended')) break;
  }
  const e2 = await p.ev(`(()=>{const s=${S}.state; return {srcs:s.battle.damageLedger.bySource().map(x=>x.key), ended:s.snap.ended, dummyAlive:(s.snap.units.find(u=>u.side==='enemy')||{}).alive};})()`);
  emit('E3 execution (bloom) triggered on finite-HP dummy after basic attacks', exec && e2.srcs.includes('bloom'), `steps=${steps} inst=${JSON.stringify(execInst)} srcs=${e2.srcs}`);
  await p.screenshot(path.join(OUT, 'ui-21-karni-execute.png'));
  await p.ev(`document.querySelector('#btnSettle').click()`); await p.wait(600);
  const e3 = await p.ev(`(()=>{const rows=[...document.querySelectorAll('#resSources .src-table tbody tr')].map(tr=>tr.innerText.replace(/\\s+/g,' ')); return {hidden:document.querySelector('#resultModal').hidden, rows};})()`);
  emit('E4 result breakdown lists 元素绽放 (处决) row', e3.hidden === false && e3.rows.some(r => /元素绽放/.test(r)), JSON.stringify(e3.rows).slice(0, 500));
  await p.screenshot(path.join(OUT, 'ui-22-karni-execute-result.png'));

  /* ================= F. console errors ================= */
  const errs = (await p.errors()).filter(e => !/favicon|Failed to load resource.*404|lazily/.test(e));
  emit('F1 no real console exceptions across combat UI scenarios', errs.length === 0, JSON.stringify(errs).slice(0, 800));

  fs.writeFileSync(path.join(OUT, 'ui-combat-results.json'), JSON.stringify({ when: new Date().toISOString(), log }, null, 2));
  const pass = log.filter(x => x.ok).length, fail = log.length - pass;
  console.log(`\n===== UI COMBAT: ${pass} passed, ${fail} failed =====`);
  for (const x of log.filter(x => !x.ok)) console.log('FAILED:', x.k, x.detail);
  process.exitCode = fail ? 1 : 0;
} catch (e) { console.error('SCRIPT ERROR', e.stack); try { fs.writeFileSync(path.join(OUT, 'ui-combat-results.json'), JSON.stringify({ log, error: String(e.stack) }, null, 2)); } catch {} process.exitCode = 1; }
finally { try { p && p.close(); } catch {} try { edge.kill(); } catch {} server.close(); }
