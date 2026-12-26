// Independent QA probe (qa-ult2) — exploration only. Read-only against DCCH.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const SIM = 'C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
const imp = (p) => import(pathToFileURL(SIM + p).href);
await imp('data.js'); await imp('loadout.js'); await imp('engine.js');
for (const g of ['group-a', 'group-b', 'group-c']) await imp('kits/' + g + '.js');
await imp('workspace.js'); await imp('adapter.js');
const A = globalThis.DCCHSimAdapter;
const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino', VERA = 'char-vera', LIN = 'char-lin-jingyuan';
function make(ids, cfg, targetCount = 5, maxRounds = 8, startEnergy = 'full', seed = 20261226) {
  const b = A.createBattleFromTeam({ team: ids.map((id) => ({ charId: id, config: cfg })), targetCount, startEnergy, seed, maxRounds }).battle;
  b.start();
  return b;
}
for (const cfgName of ['E0', 'E6']) {
  const cfg = cfgName === 'E0' ? E0 : E6;
  const b = make([AINO], cfg);
  const u = b.getUnit(AINO);
  console.log(cfgName, 'Aino energyRegen=', b.getStat(u, 'energyRegen'), 'energy=', u.energy.current, '/', u.energy.max, 'av=', u.av, 'round=', b.round);
  console.log('  actions:', JSON.stringify(b.availableActions(AINO).map(a => ({ k: a.skillKey, kind: a.kind, ult: a.isUltimate, p: a.playable, tm: a.targetMode, tt: a.targetType, r: a.reason }))));
  const ti = b.getTargetInfo(AINO, 'ultimate');
  console.log('  ult target info:', JSON.stringify(ti).slice(0, 300));
}
const b4 = make([STAR, XY, JX, AINO], E0);
console.log('4p rounds:', b4.round, 'awaiting:', JSON.stringify(b4.awaiting), 'ally units:', b4.snapshot().units.filter(x => x.side === 'ally').map(x => `${x.id}|av=${x.av}|sp=${x.speed}|e=${x.energy.current}/${x.energy.max}`));
for (const id of [STAR, XY, JX, AINO]) {
  console.log(id, b4.availableActions(id).filter(a => a.isUltimate).map(a => `${a.skillKey}:${a.playable}:${a.targetMode}:${a.reason || ''}`).join(' || '));
  const ti = b4.getTargetInfo(id, b4.availableActions(id).find(a => a.isUltimate).skillKey);
  console.log('   ult validTargets:', ti.validTargets.slice(0, 4), 'tt=', ti.targetType, 'tm=', ti.targetMode);
}
console.log('all actions 4p:', [STAR, XY, JX, AINO].map(id => id + '=' + b4.availableActions(id).map(a => `${a.skillKey}(${a.kind}${a.isUltimate ? ',U' : ''}${a.playable ? '' : ',X'})`).join(',')).join('\n'));
