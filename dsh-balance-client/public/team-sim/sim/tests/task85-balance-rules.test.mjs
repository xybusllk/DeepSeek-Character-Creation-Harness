// task-85 平衡规则回归：团结一致转辅助位、单核协同 +8%、多核非核心主C −8%、孤星辅助适配（仅规则开启时）。
import test from 'node:test';
import assert from 'node:assert/strict';
const base = 'file:///C:/Users/mc/Desktop/game/DCCH/dsh-balance-client/public/team-sim/sim/';
await import(base + 'data.js'); await import(base + 'loadout.js'); await import(base + 'engine.js');
for (const g of ['group-a','group-b','group-c','group-d']) await import(base + 'kits/' + g + '.js');
await import(base + 'adapter.js');
const A = globalThis.DCCHSimAdapter, D = globalThis.DCCHSimData;
const cfg = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
function run(ids, rules, tier = '0+1') {
  const info = A.createBattleFromTeam({ team: ids.map(charId => ({ charId, config: cfg })), targetCount: 1, startEnergy: 'full', seed: 20261226, maxRounds: 10, rules });
  info.battle.start(); info.battle.autoPlay({ maxRounds: 10 });
  const total = info.battle.damageLog.reduce((a, r) => a + (Number(r.value) || 0), 0);
  const byActor = {}; for (const r of info.battle.damageLog) byActor[r.actorId] = (byActor[r.actorId] || 0) + (Number(r.value) || 0);
  return { total, byActor, b: info.battle };
}
const OFF = { task85Balance: false, task85LoneStar: false };
const ON = { task85Balance: true, task85LoneStar: true };

test('task85：团结一致从 洛/K/群星 → 镜星/陆/霜序；4 人队由辅助提供', () => {
  for (const id of ['char-qianyu-jingxing', 'char-lu-yanhui', 'char-shuang-xu']) assert.ok(D.characters[id].tags.includes('团结一致'), id + ' 应带团结一致');
  for (const id of ['char-lorenza-venn', 'char-k', 'char-xingyao-star-oath']) assert.ok(!D.characters[id].tags.includes('团结一致'), id + ' 不应再带团结一致');
  const L = globalThis.DCCHSimLoadout;
  const t = L.teamTagEffects([L.buildLoadout('char-qianyu-jingxing'), L.buildLoadout('char-alice'), L.buildLoadout('char-belrand'), L.buildLoadout('char-rolanda')], { partySize: 4 });
  assert.equal(t.unityActive, true);
  assert.equal(t.unityAllElementDmg, 0.1);
});

test('task85：单核协同 path 主C=1 → 全队 +8%（默认关闭；规则开启生效）', () => {
  const ids = ['char-lorenza-venn', 'char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-hoshimi-aino'];
  const off = run(ids, OFF), on = run(ids, ON);
  assert.ok(on.total > off.total, '规则开启应更高');
  const ratio = on.total / off.total;
  assert.ok(ratio > 1.04 && ratio < 1.10, '单核 +8%（加性后 DPR 约 +5~8%）实际 ' + ratio);
});

test('task85：多核机会成本 — 仅非最高输出 path 主C 伤害 −8%，最高主C 不变', () => {
  const ids = ['char-karni', 'char-lorenza-venn', 'char-qianyu-xingyao', 'char-hoshimi-aino'];
  const off = run(ids, OFF), on = run(ids, ON);
  const top = off.byActor['char-lorenza-venn'] >= off.byActor['char-karni'] ? 'char-lorenza-venn' : 'char-karni';
  const other = top === 'char-lorenza-venn' ? 'char-karni' : 'char-lorenza-venn';
  assert.ok(off.byActor[other] > 0);
  // 最高输出主C不受罚；另一主C按 0.92 计（允许引擎结算取整误差）
  const ratio = on.byActor[other] / off.byActor[other];
  assert.ok(ratio > 0.915 && ratio < 0.925, '非核心主C应 ×0.92，实际 ' + ratio);
  assert.ok(Math.abs(on.byActor[top] - off.byActor[top]) < 1e-6, '最高输出主C不应被罚');
  // 幂等：结算后再收口一次不得重复 ×0.92；actionRec 同步重算（手动/演示 openResult 收口用同一函数）。
  const before = on.total; on.b._finalizeTeamBalance(); const after = on.b.damageLog.reduce((a, r) => a + (Number(r.value) || 0), 0);
  assert.ok(Math.abs(after - before) < 1e-6, 'B 幂等，不得重复计');
  // actionRec 应随 damageLog 重算（按各 action 的 startedSeq 边界；嵌套 action 不重复计）
  for (let i = 0; i < on.b.actionHistory.length; i++) {
    const a = on.b.actionHistory[i];
    let from = Math.max(0, Math.min(Number(a.startedSeq) || 0, on.b.damageLog.length));
    let to = on.b.damageLog.length;
    for (let j = i + 1; j < on.b.actionHistory.length; j++) {
      const s = Number(on.b.actionHistory[j].startedSeq) || 0;
      if (s > from) { to = Math.min(s, on.b.damageLog.length); break; }
    }
    const sum = on.b.damageLog.slice(from, to).reduce((x, r) => x + (Number(r.value) || 0), 0);
    assert.ok(Math.abs((Number(a.damage) || 0) - sum) < Math.max(1e-6, Math.abs(sum) * 1e-9), 'actionRec 未重算 #' + i);
  }
});

test('task85：孤星同调 — 无洛/群星时 镜星/霜序/陆的额外适配生效；有洛时关闭', () => {
  // task-86：必须恰好 1 名 path 主C（爱丽丝）且无洛/群星；霜序45为最高孤星，镜星/陆不叠。
  const noLorena = ['char-alice', 'char-qianyu-xingyao', 'char-shuang-xu', 'char-hoshimi-aino'];
  const off = run(noLorena, OFF), on = run(noLorena, ON);
  assert.ok(on.total / off.total > 1.3, '1C 无洛/群星：霜序孤星+45%+单核+8% 应生效，实际倍率 ' + (on.total / off.total));
  const withLorena = ['char-lorenza-venn', 'char-qianyu-xingyao', 'char-qianyu-jingxing', 'char-hoshimi-aino'];
  const offL = run(withLorena, OFF), onL = run(withLorena, ON);
  assert.ok(onL.total / offL.total < 1.10, '有洛伦莎：孤星关闭，仅单核 +8% 左右');
});

test('task85（task-86 补门）：孤星要求 path 主C=1，2 主C 不享受孤星', () => {
  const twoCore = ['char-alice', 'char-k', 'char-lu-yanhui', 'char-shuang-xu'];
  // 控制变量：OFF 仍开 task85Balance（霜序通用易伤/破防等 A 机制一致），仅关闭 task85LoneStar。
  const baseOn = { task85Balance: true, task85LoneStar: false };
  const off = run(twoCore, baseOn), on = run(twoCore, ON);
  // 2 主C：孤星必须被单核门拦下 → 开/关 task85LoneStar 结果完全一致（B 两次都生效）。
  assert.ok(Math.abs(on.total / off.total - 1) < 1e-6, '2主C 不应吃孤星/单核；仅开关孤星不得改变结果，实际 ' + (on.total / off.total));
});

test('task85：高金非主C核心不被多核机会成本误伤（无 path 主C 时无单/多核规则）', () => {
  const ids = ['char-hoshimi-aino', 'char-shouyueren', 'char-wei-nuan', 'char-xingyao-darknight']; // 至暗为 1 path主C → 单核 +8%，无多核税
  const off = run(ids, OFF, '6+1'), on = run(ids, ON, '6+1');
  assert.ok(on.total >= off.total, '不应变低');
  assert.ok(on.total / off.total < 1.12, '仅单核 +8% 量级');
});
