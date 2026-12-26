// Independent UI QA: workspace custom character → temporary join → battle; same-name conflict 3 choices; undo; refresh restore; no kit inheritance; approximation badges.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';

const OUT = 'C:/Users/mc/Desktop/game/.tmp/qa-v4';
const server = await startServer(); const edge = await launchEdge();
const log = [];
const emit = (k, ok, detail) => { log.push({ k, ok: !!ok, detail: detail == null ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${k} :: ${detail}`); };
let p;
const S = 'window.__DCCH_TEAM_SIM__';
const draft = {
  name: '测试·风语', title: '临时测试角色', role: '主C', element: '风', weaponType: '单刀', rarity: 5,
  tags: ['团结一致', '异常特攻'], noEnergy: false, energy: { energyMax: 100 },
  eidolons: [{ rank: 1, name: '风起', effect: '不生效的权阶文本' }],
  weapon: { name: '试作长刀', mainStat: '攻击力 +20%', subStat: '暴击率 +10%', effect: '不生效的专武文本', overrides: [{ rank: 1, effect: 'x' }] },
  gear: { name: '试作套装', twoPiece: '攻击 +10%', fourPiece: '不生效' },
  skills: [
    { name: '逐风', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 100% 攻击力风属性伤害；+1 共鸣指数；+20 能量', energyGain: 20, energyCost: 0 },
    { name: '风起', slot: '元素共鸣', type: '群攻', details: '对敌方全体造成 200% 攻击力风属性伤害，并施加 1 层风蚀，持续 2 回合；−1 共鸣指数', energyGain: 0, energyCost: 0 },
    { name: '终风', slot: '终结技', type: '群攻', details: '消耗 100 能量，对敌方全体造成 450% 攻击力风属性伤害；并使自身获得 1 个额外回合', energyGain: 0, energyCost: 100 },
    { name: '风之护', slot: '固有技能', type: '护盾', details: '为自身施加等同于生命上限 20% 的护盾，持续 2 回合；并回复 10% 生命上限的生命值' },
    { name: '风之刃', slot: '强化普攻', type: '单攻', details: '对指定敌方单体造成 180% 攻击力风属性伤害' },
    { name: '风之忆', slot: '剧情叙事', type: '辅助', details: '故事里的内容，不进战斗。' },
  ],
};
const draft2 = JSON.parse(JSON.stringify(draft));
draft2.name = '爱丽丝'; draft2.skills[0].name = '覆盖普攻'; draft2.skills[0].details = '对指定敌方单体造成 666% 攻击力风属性伤害';
const bridgeSrc = (form) => `window.__DCCH_TEAM_BRIDGE__ = () => ({version:1, form:${JSON.stringify(form)}, lastCustom:null, worldId:'w-test', worldName:'测试世界观', worlds:[{id:'w-test',name:'测试世界观',builtin:false}], modeRoles:{}, inherentEnabled:false, at: Date.now()});`;

try {
  p = await newPage('http://127.0.0.1:19099/team-sim/index.html');
  await p.wait(2800);
  const initialLocal = await p.ev('JSON.stringify(Object.keys(localStorage))');
  await p.ev(bridgeSrc(draft));
  await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(200);
  await p.ev(`document.querySelector('[data-ws-open]').click()`); await p.wait(500);
  await p.ev(`document.querySelector('#wsModal [data-ws-refresh]').click()`); await p.wait(1400);
  const w0 = await p.ev(`({cands:document.querySelectorAll('#wsModal .ws-cand').length, text:document.querySelector('#wsModal .ws-cand')?.innerText.replace(/\\s+/g,' ').slice(0,300)})`);
  emit('W1 bridge draft appears as candidate in workspace modal', w0.cands === 1 && /测试·风语/.test(w0.text || ''), JSON.stringify(w0));
  await p.screenshot(path.join(OUT, 'ui-23-ws-modal.png'));
  await p.ev(`document.querySelector('#wsModal [data-ws-add]').click()`); await p.wait(800);
  const w1 = await p.ev(`(()=>{const s=${S}.state; const e=s.roster.find(x=>x.isCustom); const card=document.querySelector('.roster-card.custom'); const mem=s.team.map(t=>t&&t.id); return {rosterCount:document.querySelector('#rosterCount').textContent, customId:e&&e.id, name:e&&e.name, override:e&&e.override, team:mem, cardText:card&&card.innerText.replace(/\\s+/g,' ').slice(0,260), teamMeta:document.querySelector('#teamSlots .team-meta')?.textContent, teamName:document.querySelector('#teamSlots .team-name')?.textContent, loadoutBtn:document.querySelector('#teamSlots [data-slot-loadout]')?.textContent, loadoutDisabled:document.querySelector('#teamSlots [data-slot-loadout]')?.classList.contains('disabled'), wsBar:document.querySelector('#wsBar').innerText.replace(/\\s+/g,' ').slice(0,260)};})()`);
  emit('W2 draft added: roster 14, custom badges 临时+近似, team meta 自定义·近似, loadout editor disabled', w1.rosterCount === '14' && w1.override === false && /临时/.test(w1.cardText || '') && /近似/.test(w1.cardText || '') && /自定义 · 近似/.test(w1.teamMeta || '') && w1.loadoutDisabled === true, JSON.stringify(w1).slice(0, 900));
  await p.screenshot(path.join(OUT, 'ui-24-ws-added.png'));
  // start battle with custom
  await p.ev(`document.querySelector('#btnStart').click()`);
  await waitFor(() => p.ev('window.__DCCH_TEAM_SIM__.state.view === "battle"'), 6000); await p.wait(500);
  const w2 = await p.ev(`(()=>{const s=${S}.state; const u=s.snap.units.find(x=>x.side==='ally'); const uid=u.id; const acts=s.battle.availableActions(uid); return {uid, name:u.name, charId:u.charId, kind:u.kind, skills:(u.skills||[]), acts:acts.map(a=>a.skillKey+':'+a.name+':'+a.kind).slice(0,8), teamText:document.querySelector('#teamRow .member-name')?.textContent, meta:document.querySelector('#teamRow .member-role')?.textContent};})()`);
  emit('W3 custom unit in battle: name 测试·风语, skills are custom (逐风 etc.), NOT Alice builtin kit', w2.name === '测试·风语' && w2.acts.some(x => /逐风/.test(x)) && !w2.acts.some(x => /初风/.test(x)), JSON.stringify(w2).slice(0, 700));
  await p.ev(`document.querySelector('#btnConfirm').click()`); await p.wait(700);
  const w3 = await p.ev(`(()=>{const s=${S}.state; const by=s.battle.damageLedger.bySource().map(x=>({key:x.key,value:Math.round(x.value),hits:x.hits})); return {by, actions:s.battle.actionHistory.length, log:document.querySelector('#logChips').innerText.replace(/\\s+/g,' ').slice(0,200)};})()`);
  emit('W4 custom basic execution produces damage in real battle', w3.actions >= 1 && w3.by.length > 0 && w3.by.some(x => x.value > 0), JSON.stringify(w3).slice(0, 500));
  await p.screenshot(path.join(OUT, 'ui-25-ws-battle.png'));
  // back setup → conflict overwrite
  await p.ev(`document.querySelector('#btnBackSetup').click()`); await p.wait(500);
  await p.ev(bridgeSrc(draft2));
  await p.ev(`document.querySelector('[data-ws-open]').click()`); await p.wait(400);
  await p.ev(`document.querySelector('#wsModal [data-ws-refresh]').click()`); await p.wait(1400);
  await p.ev(`document.querySelector('#wsModal [data-ws-add]').click()`); await p.wait(600);
  const w4 = await p.ev(`(()=>{const m=document.querySelector('#wsConflict'); return {open:!m.hidden, text:m.innerText.replace(/\\s+/g,' ').slice(0,900), opts:[...m.querySelectorAll('[data-conflict-choice]')].map(b=>({v:b.dataset.conflictChoice, t:b.innerText.replace(/\\s+/g,' ').slice(0,80)}))};})()`);
  emit('W5 same-name conflict modal appears with 临时覆盖 / 保留原角色 / 取消', w4.open === true && w4.opts.some(o => o.v === 'overwrite') && w4.opts.some(o => o.v === 'keep') && w4.opts.some(o => o.v === 'cancel') && /同名/.test(w4.text || ''), JSON.stringify(w4).slice(0, 800));
  await p.screenshot(path.join(OUT, 'ui-26-ws-conflict.png'));
  await p.ev(`document.querySelector('#wsConflict [data-conflict-choice="overwrite"]').click()`); await p.wait(900);
  const w5 = await p.ev(`(()=>{const s=${S}.state; const cs=s.roster.filter(x=>x.isCustom).map(x=>({id:x.id,name:x.name,override:x.override})); return {count:s.roster.length, cs, aliceCards:[...document.querySelectorAll('.roster-card')].filter(x=>/爱丽丝/.test(x.innerText)).map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,180)), wsBar:document.querySelector('#wsBar').innerText.replace(/\\s+/g,' ').slice(0,300)};})()`);
  emit('W6 overwrite: roster still 14, custom 爱丽丝 override flag, builtin hidden (one Alice-like card: 覆盖中)', w5.count === 14 && w5.cs.some(c => c.name === '爱丽丝' && c.override === true) && w5.aliceCards.some(t => /覆盖中/.test(t)), JSON.stringify(w5).slice(0, 800));
  await p.screenshot(path.join(OUT, 'ui-27-ws-overwritten.png'));
  // ensure the override Alice is in team, start battle, verify its custom skill 覆盖普攻 is used
  let inTeam = await p.ev(`window.__DCCH_TEAM_SIM__.state.team.some(t=>t&&t.id===window.__DCCH_TEAM_SIM__.state.roster.find(x=>x.isCustom&&x.name==='爱丽丝')?.id)`);
  if (!inTeam) {
    const cid = await p.ev(`window.__DCCH_TEAM_SIM__.state.roster.find(x=>x.isCustom&&x.name==='爱丽丝')?.id`);
    await p.ev(`document.querySelector('.roster-card[data-roster-id="${cid}"]').click()`); await p.wait(400);
    inTeam = await p.ev(`window.__DCCH_TEAM_SIM__.state.team.some(t=>t&&t.id===${JSON.stringify(cid)})`);
  }
  // make the override alice the awaited actor? check current actor, else skip turns until it is
  await p.ev(`document.querySelector('#btnStart').click()`);
  await waitFor(() => p.ev('window.__DCCH_TEAM_SIM__.state.view === "battle"'), 6000); await p.wait(500);
  const aliceId = await p.ev(`window.__DCCH_TEAM_SIM__.state.roster.find(x=>x.isCustom&&x.name==='爱丽丝')?.id`);
  let guard = 0;
  while (guard++ < 6) {
    const aw = await p.ev(`window.__DCCH_TEAM_SIM__.state.awaiting && window.__DCCH_TEAM_SIM__.state.awaiting.actorId`);
    if (!aw || aw === aliceId) break;
    await p.ev(`window.__DCCH_TEAM_SIM__.endTurnBySkip()`); await p.wait(350);
  }
  const w6 = await p.ev(`(()=>{const s=${S}.state; const acts=s.battle.availableActions(${JSON.stringify(aliceId)}); return {aw:s.awaiting&&s.awaiting.actorId, basic:s.actions.basic&&s.actions.basic.name, all:acts.map(a=>a.skillKey+':'+a.name).slice(0,6)};})()`);
  if (w6.aw === aliceId) {
    await p.ev(`document.querySelector('#btnConfirm').click()`); await p.wait(700);
    const w7 = await p.ev(`(()=>{const s=${S}.state; const inst=s.battle.damageLedger.instances.filter(i=>i.actorId===${JSON.stringify(aliceId)}); return {basicName:${JSON.stringify(w6.basic)}, dmg:inst.length?Math.round(inst[0].value):0, skill:inst.length?inst[0].skillName:''};})()`);
    emit('W7 override Alice in battle uses 覆盖普攻 (666%) — not builtin kit', /覆盖普攻/.test(w6.basic || '') && w7.dmg > 0, JSON.stringify(w7));
  } else emit('W7 override Alice in battle uses 覆盖普攻 (666%)', false, JSON.stringify(w6));
  await p.screenshot(path.join(OUT, 'ui-28-ws-override-battle.png'));
  // refresh → restore builtin roster
  try { await p.ev('location.reload()'); } catch {}
  await waitFor(async () => { try { return await p.ev('!!(window.__DCCH_TEAM_SIM__ && window.__DCCH_TEAM_SIM__.state && window.__DCCH_TEAM_SIM__.state.view === "setup")'); } catch { return false; } }, 9000);
  await p.wait(900);
  const w8 = await p.ev(`(()=>{const s=${S}.state; return {roster:s.roster.length, custom:s.roster.filter(x=>x.isCustom).length, alice:!!s.roster.find(x=>x.id==='char-alice'), names:s.roster.slice(0,15).map(x=>x.name), team:s.team.filter(Boolean).length, wsBar:document.querySelector('#wsBar').innerText.replace(/\\s+/g,' ').slice(0,120)};})()`);
  emit('W8 refresh page restores builtin 13 roster; all temp/override gone', w8.roster === 13 && w8.custom === 0 && w8.alice === true && w8.team === 0, JSON.stringify(w8).slice(0, 500));
  await p.screenshot(path.join(OUT, 'ui-29-ws-refresh-restored.png'));
  // keep option (after reload, set bridge again)
  await p.ev(bridgeSrc(draft2));
  await p.ev(`document.querySelector('[data-ws-open]').click()`); await p.wait(400);
  await p.ev(`document.querySelector('#wsModal [data-ws-refresh]').click()`); await p.wait(1400);
  await p.ev(`document.querySelector('#wsModal [data-ws-add]').click()`); await p.wait(600);
  await p.ev(`document.querySelector('#wsConflict [data-conflict-choice="keep"]').click()`); await p.wait(800);
  const w9 = await p.ev(`(()=>{const s=${S}.state; return {roster:s.roster.length, custom:s.roster.filter(x=>x.isCustom).map(x=>x.name), aliceStill:!!s.roster.find(x=>x.id==='char-alice'), aliasCard:[...document.querySelectorAll('.roster-card')].map(x=>x.innerText.replace(/\\s+/g,' ')).filter(t=>/爱丽丝（创作）/.test(t)).length, wsBar:document.querySelector('#wsBar').innerText.replace(/\\s+/g,' ').slice(0,200)};})()`);
  emit('W9 conflict "保留原角色": builtin Alice kept, new alias 爱丽丝（创作） added as temp', w9.aliceStill === true && w9.custom.length === 1 && /爱丽丝（创作）/.test(w9.custom[0]) && w9.aliasCard === 1, JSON.stringify(w9).slice(0, 500));
  await p.screenshot(path.join(OUT, 'ui-30-ws-keep-alias.png'));
  // cancel option
  await p.ev(`document.querySelector('[data-ws-open]').click()`); await p.wait(400);
  await p.ev(`document.querySelector('#wsModal [data-ws-add]').click()`); await p.wait(500);
  const beforeCancel = await p.ev(`window.__DCCH_TEAM_SIM__.state.roster.length`);
  await p.ev(`document.querySelector('#wsConflict [data-conflict-choice="cancel"]').click()`); await p.wait(500);
  const w10 = await p.ev(`(()=>{const s=window.__DCCH_TEAM_SIM__.state; return {roster:s.roster.length, conflictHidden:document.querySelector('#wsConflict').hidden, custom:s.roster.filter(x=>x.isCustom).length};})()`);
  emit('W10 conflict "取消": roster unchanged, modal closed', w10.roster === beforeCancel && w10.conflictHidden === true, JSON.stringify(w10));
  // undo via wsBar on the alias
  await p.ev(`document.querySelector('[data-remove-temp]').click()`); await p.wait(500);
  const w11 = await p.ev(`(()=>{const s=window.__DCCH_TEAM_SIM__.state; return {roster:s.roster.length, custom:s.roster.filter(x=>x.isCustom).length, alice:!!s.roster.find(x=>x.id==='char-alice')};})()`);
  emit('W11 撤销 temp → back to builtin 13, Alice restored', w11.roster === 13 && w11.custom === 0 && w11.alice === true, JSON.stringify(w11));
  const localAfter = await p.ev('JSON.stringify(Object.keys(localStorage))');
  emit('W12 no localStorage persistence introduced by custom workspace flow', localAfter === initialLocal, `before=${initialLocal} after=${localAfter}`);
  const errs = (await p.errors()).filter(e => !/favicon|Failed to load resource.*404|lazily/.test(e));
  emit('W13 no real console exceptions across custom workspace flow', errs.length === 0, JSON.stringify(errs).slice(0, 600));

  fs.writeFileSync(path.join(OUT, 'ui-custom-results.json'), JSON.stringify({ when: new Date().toISOString(), log }, null, 2));
  const pass = log.filter(x => x.ok).length, fail = log.length - pass;
  console.log(`\n===== UI CUSTOM: ${pass} passed, ${fail} failed =====`);
  for (const x of log.filter(x => !x.ok)) console.log('FAILED:', x.k, x.detail);
  process.exitCode = fail ? 1 : 0;
} catch (e) { console.error('SCRIPT ERROR', e.stack); try { fs.writeFileSync(path.join(OUT, 'ui-custom-results.json'), JSON.stringify({ log, error: String(e.stack) }, null, 2)); } catch {} process.exitCode = 1; }
finally { try { p && p.close(); } catch {} try { edge.kill(); } catch {} server.close(); }
