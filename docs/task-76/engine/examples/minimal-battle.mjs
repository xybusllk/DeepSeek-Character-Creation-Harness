// task-76 / t76-engine 最小可跑示例（fixture 角色，不是 13 人 kit）
// 运行：node DCCH/docs/task-76/engine/examples/minimal-battle.mjs（任意 cwd；用 URL 解析引擎路径）
// 演示：AV 行动条 → awaiting → 终结技插队（不占回合）→ 普攻耗回合 → 木桩自动占回合 → 风蚀 tick → 账本聚合 → 快照
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const enginePath = path.resolve(here, '../../../../dsh-balance-client/public/team-sim/sim/engine.js');
await import(pathToFileURL(enginePath).href);
const { createBattle, fixtures } = globalThis.DCCHSim;

const ally = fixtures.ally({
  id: 'ally-a', name: '测试员 A', position: 1, element: 'wind',
  stats: { atk: 3000, hp: 8000, def: 600, speed: 120, critRate: 0.05, critDmg: 1.5 },
  skills: {
    basic: {
      name: '初风·起跑的誓约', kind: 'basic', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 0.95, levelKind: 'basic', levelScale: true,
      hits: [{ multiplier: 0.95 }], gain: { energy: 20, resonanceIndex: 1 },
      effects: [{ op: 'applyAnomaly', element: 'wind', stacks: 1, target: 'primary' }],
    },
    resonance: {
      name: '并驰·风之轨迹', kind: 'resonance', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 1.6, levelKind: 'resonance', levelScale: true,
      hits: [{ multiplier: 1.6 }], cost: { resonanceIndex: 1 }, gain: { energy: 30 },
    },
    ultimate: {
      name: '终结技·示例', kind: 'ultimate', element: 'wind', targetType: 'single',
      scalingBase: 'atk', multiplier: 3.2, levelKind: 'ultimate', levelScale: true,
      hits: [{ multiplier: 3.2 }], cost: { energy: 100 }, gain: {},
    },
  },
  skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, energyMax: 100, startEnergy: 'full',
});

const battle = createBattle({ units: [ally, ...fixtures.dummies(2)], seed: 20261226, maxRounds: 8 });
battle.on('banner', (ev) => console.log('  [banner]', ev.text, ev.kind));
battle.on('log', (ev) => { if (ev.level <= 1) console.log('  [log]', ev.text); });

battle.start();
console.log('start → currentActor:', battle.snapshot().currentActor, '| round:', battle.snapshot().round,
  '| actions:', battle.availableActions('ally-a').map(a => `${a.skillKey}${a.playable ? '' : '(x)'}`).join(','));

// 1) 终结技插队：不占回合、不换行动者
let r = battle.performPlayerAction({ actor: 'ally-a', skillKey: 'ultimate', target: 'dummy-1' });
console.log('ult insert → ok:', r.ok, '| actionKind:', r.actionKind, '| awaiting:', r.awaiting, '| dmg:', Math.round(r.damage));
// 2) 普通行动：消耗本回合 → 自动推进到下一个决策点（木桩自动占回合）
r = battle.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
console.log('basic turn → ok:', r.ok, '| actionKind:', r.actionKind, '| awaiting:', r.awaiting,
  '| dummy-1 wind:', JSON.stringify((battle.snapshot().units.find(u => u.id === 'dummy-1').anomalies || []).map(a => ({ family: a.family, stacks: a.stacks, remaining: a.remaining }))));
// 3) 再打两回合，观察风蚀在「木桩自己的回合」递减/结算（不是挂载者 ally 的回合）
for (let i = 0; i < 3 && battle.awaiting; i++) {
  if (battle.awaiting.actorId === 'ally-a') {
    r = battle.performPlayerAction({ actor: 'ally-a', skillKey: 'basic', target: 'dummy-1' });
    console.log('round', battle.snapshot().round, '→ awaiting', r.awaiting, '| dmg', Math.round(r.damage));
  } else break;
}

console.log('\n--- damageLedger.bySource ---');
for (const row of battle.damageLedger.bySource()) console.log(` ${row.name.padEnd(8)} value=${Math.round(row.value)} hits=${row.hits} share=${(row.share * 100).toFixed(1)}%`);
console.log('--- byActor ---');
for (const row of battle.damageLedger.byActor()) console.log(` ${row.name} ${Math.round(row.value)}`);
console.log('--- byTarget ---');
for (const row of battle.damageLedger.byTarget()) console.log(` ${row.name} ${Math.round(row.value)}`);
console.log('\nturnHistory:', battle.turnHistory.map(t => `${t.actorId}${t.skipped ? ':skip(' + t.skipReason + ')' : ''}${t.action ? ':' + t.action.skillKey : ''}`).join(' | '));
console.log('ended:', battle.ended, 'outcome:', battle.outcome, 'round:', battle.snapshot().round);
console.log('snapshot JSON bytes:', JSON.stringify(battle.snapshot()).length);
