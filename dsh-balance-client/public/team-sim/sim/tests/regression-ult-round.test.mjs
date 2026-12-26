// 1.2.2 回归：能量回充 + 0AV 终结技无限连放（爱乃/星遥 星光迸发回能循环）
// 规则：每名我方角色每自然回合最多 1 次「终结技」+ 1 次「强化终结技」（分桶；二段 secondUlt 派生不占桶）。
// 场景：群星誓约 + 常态星遥 + 镜星 + 爱乃，满能量开局，贪心放所有可放终结技。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(here, '..');
const url = (p) => new URL(p, 'file:///' + base.replace(/\\/g, '/') + '/').href;
await import(url('data.js'));
await import(url('loadout.js'));
await import(url('engine.js'));
for (const g of ['group-a', 'group-b', 'group-c']) await import(url('kits/' + g + '.js'));
await import(url('workspace.js'));
await import(url('adapter.js'));

const A = globalThis.DCCHSimAdapter;
const E0 = { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
const E6 = { eidolon: 6, weaponTier: 5, skillLevels: 'max', gear: 'default' };
const STAR = 'char-xingyao-star-oath', XY = 'char-qianyu-xingyao', JX = 'char-qianyu-jingxing', AINO = 'char-hoshimi-aino';
const TEAM4 = [STAR, XY, JX, AINO];

function makeBattle(ids, cfg, targetCount = 5, maxRounds = 8, seed = 20261226) {
  const info = A.createBattleFromTeam({
    team: ids.map((id) => ({ charId: id, config: cfg })), targetCount, startEnergy: 'full', seed, maxRounds,
  });
  const b = info.battle;
  b.start();
  return b;
}

// 贪心：所有角色只要有可放终结技就插队；没有时让当前 awaiting 角色放一个可用的非终结技。
// 返回实际成功施放的「主动终结技」列表（含 actorId / round / 是否强化）。
function greedyUltimates(b, maxSteps = 300) {
  const casts = [];
  for (let step = 0; step < maxSteps; step++) {
    let did = false;
    for (const u of b.snapshot().units.filter((x) => x.side === 'ally' && x.alive)) {
      const acts = b.availableActions(u.id) || [];
      const ult = acts.find((a) => a.isUltimate && a.playable);
      if (!ult) continue;
      const ti = b.getTargetInfo(u.id, ult.skillKey);
      let target = null;
      if (ult.targetMode === 'ally') target = (ti && ti.validTargets && ti.validTargets[0]) || u.id;
      else if (ult.targetMode !== 'none') target = 'dummy-1';
      const r = b.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target, insert: true });
      if (r && r.ok) {
        casts.push({ actorId: u.id, round: b.round, skillKind: (b.getSkill(u, ult.skillKey) || {}).kind || 'ultimate' });
        did = true;
      }
      break;
    }
    if (did) continue;
    const aw = b.awaiting;
    if (!aw || b.ended) break;
    const acts = b.availableActions(aw.actorId) || [];
    let ch = null;
    const u = b.snapshot().units.find((x) => x.id === aw.actorId);
    if (u && (u.id === AINO || u.id === XY)) ch = acts.find((a) => /resonance/i.test(a.kind || '') && a.playable);
    if (!ch) ch = acts.find((a) => /resonance/i.test(a.kind || '') && a.playable) || acts.find((a) => /basic/i.test(a.kind || '') && a.playable) || acts.find((a) => a.playable && !a.isUltimate);
    if (!ch) { b.endTurn(); continue; }
    const ti = b.getTargetInfo(aw.actorId, ch.skillKey);
    let target = null;
    if (ch.targetMode === 'ally') target = (ti && ti.validTargets && ti.validTargets[0]) || aw.actorId;
    else target = 'dummy-1';
    const r = b.performPlayerAction({ actor: aw.actorId, skillKey: ch.skillKey, target });
    if (!r || !r.ok) break;
  }
  return casts;
}

function assertPerRoundOne(casts, label) {
  const seen = new Map();
  for (const c of casts) {
    if (c.skillKind !== 'ultimate') continue; // 只数基础终结技；强化终结技（薇拉）单独桶
    const key = c.actorId + '@r' + c.round;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  for (const [key, n] of seen) assert.ok(n <= 1, `${label}: ${key} 同回合放了 ${n} 次终结技（应 ≤1）`);
}

test('1.2.2 · 同一角色同一自然回合第 2 次终结技被 ULT_ROUND_LIMIT 拒绝；下回合恢复（能量回满也不解锁）', () => {
  const b = makeBattle([AINO], E0, 5, 8);
  const a = b.getUnit(AINO);
  let acts = b.availableActions(AINO);
  const ult = acts.find((x) => x.isUltimate && x.playable);
  assert.ok(ult, '开局满能量应有可放终结技');
  const ti = b.getTargetInfo(AINO, 'ultimate');
  const target = (ti.validTargets && ti.validTargets[0]) || AINO;
  let r = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target, insert: true });
  assert.equal(r.ok, true, 'first ult ok');
  // 人为把能量补满（模拟星光迸发/追击回能回满），仍不能同回合再放
  a.energy.current = a.energy.max;
  acts = b.availableActions(AINO);
  const ult2 = acts.find((x) => x.isUltimate && x.kind === 'ultimate');
  assert.equal(ult2.playable, false, '能量回满也 blocked');
  assert.match(ult2.reason || '', /本自然回合已释放过终结技/);
  r = b.performPlayerAction({ actor: AINO, skillKey: 'ultimate', target, insert: true });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'ULT_ROUND_LIMIT');
  // 推进到下一自然回合（放非终结技 / 跳过；直到 round > 1）
  const startRound = b.round;
  for (let i = 0; i < 120 && b.round === startRound && !b.ended; i++) {
    const aw = b.awaiting;
    if (!aw) break;
    const acts2 = b.availableActions(aw.actorId) || [];
    const nonUlt = acts2.find((x) => x.playable && /basic/i.test(x.kind || '')) || acts2.find((x) => x.playable && !x.isUltimate);
    if (!nonUlt) { b.endTurn(); continue; }
    const t2 = b.getTargetInfo(aw.actorId, nonUlt.skillKey);
    const tgt = nonUlt.targetMode === 'ally' ? ((t2.validTargets && t2.validTargets[0]) || aw.actorId) : 'dummy-1';
    const rr = b.performPlayerAction({ actor: aw.actorId, skillKey: nonUlt.skillKey, target: tgt });
    if (!rr || !rr.ok) break;
  }
  assert.ok(b.round > startRound || b.ended, 'round advanced');
  if (!b.ended) {
    a.energy.current = a.energy.max;
    const again = (b.availableActions(AINO) || []).find((x) => x.isUltimate && x.kind === 'ultimate');
    assert.equal(again.playable, true, '下回合满能量可再放终结技');
  }
});

test('1.2.2 · 爱乃单 5 靶：星光迸发回能不再造成 0AV 无限终结技', () => {
  const b = makeBattle([AINO], E0, 5, 8);
  const casts = greedyUltimates(b);
  assertPerRoundOne(casts, 'Aino alone');
  assert.ok(casts.length <= 9, `Aino alone casts=${casts.length} 应 ≤ 9（8 回合 + 边界）`);
  assert.ok(Number.isFinite(b.damageLedger.summary().total));
});

test('1.2.2 · 爱乃 + 星遥 5 靶：互相回能不再 0AV 对刷终结技（E0+1 / E6+5）', () => {
  for (const [tag, cfg] of [['E0+1', E0], ['E6+5', E6]]) {
    const b = makeBattle([AINO, XY], cfg, 5, 8);
    const casts = greedyUltimates(b);
    assertPerRoundOne(casts, tag + ' 2p');
    assert.ok(casts.length <= 18, `${tag} 2p casts=${casts.length} 应 ≤ 18`);
    assert.ok(Number.isFinite(b.damageLedger.summary().total));
  }
});

test('1.2.2 · 群星誓约 + 常态星遥 + 镜星 + 爱乃 4 人 5 靶：E0+1 / E6+5 均无无限终结技链', () => {
  for (const [tag, cfg] of [['E0+1', E0], ['E6+5', E6]]) {
    const b = makeBattle(TEAM4, cfg, 5, 8);
    const casts = greedyUltimates(b);
    assertPerRoundOne(casts, tag + ' 4p');
    assert.ok(casts.length <= 36, `${tag} 4p casts=${casts.length} 应 ≤ 36（4 人 × 9 回合边界）`);
    const total = b.damageLedger.summary().total;
    assert.ok(Number.isFinite(total) && total > 0, 'damage finite');
    // 1.2.1 原 bug：40 次 0AV 连放、总伤害 5,000 万（E0）/ 11 万亿（E6）
    assert.ok(casts.length < 40, `should not hit old 40-cast same-AV loop (got ${casts.length})`);
  }
});

test('1.2.2 · 强化终结技与基础终结技分桶：薇拉同回合可先 ultimate 再 enhancedResonance（仍各 ≤1 次/回合）', () => {
  const b = makeBattle(['char-vera'], E0, 3, 3);
  const r1 = b.performPlayerAction({ actor: 'char-vera', skillKey: 'ultimate', target: 'char-vera', insert: true });
  assert.equal(r1.ok, true, 'Vera base ultimate ok');
  b.getUnit('char-vera').energy.current = b.getUnit('char-vera').energy.max;
  const acts = b.availableActions('char-vera');
  const enh = acts.find((x) => x.skillKey === 'enhancedResonance');
  assert.ok(enh, 'enhancedResonance listed in gunner stance');
  assert.equal(enh.playable, true, '增强终结技在 ultimate 后仍可放（分桶）');
  const r2 = b.performPlayerAction({ actor: 'char-vera', skillKey: 'enhancedResonance', target: 'dummy-1', insert: true });
  assert.equal(r2.ok, true, 'enhanced ultimate ok same round');
  // 强化终结技也不能同回合第二次
  b.getUnit('char-vera').energy.current = b.getUnit('char-vera').energy.max;
  b.getUnit('char-vera').hp = b.getMaxHp(b.getUnit('char-vera'));
  const r3 = b.performPlayerAction({ actor: 'char-vera', skillKey: 'enhancedResonance', target: 'dummy-1', insert: true });
  assert.equal(r3.ok, false);
  assert.equal(r3.code, 'ULT_ROUND_LIMIT');
});
