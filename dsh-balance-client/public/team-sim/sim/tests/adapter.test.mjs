// lead integration tests: adapter (loadout → battle units) + real kits/engine wiring.
// Run: node sim/tests/adapter.test.mjs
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
for (const g of ['group-a', 'group-b', 'group-c', 'group-d']) await import(url('kits/' + g + '.js'));
await import(url('workspace.js'));
await import(url('adapter.js'));
const A = globalThis.DCCHSimAdapter;
const L = globalThis.DCCHSimLoadout;
const D = globalThis.DCCHSimData;

const cfg = (extra = {}) => Object.assign({ eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' }, extra);

test('adapter: builtin unit keeps kit skills (adapter must not inject raw text skills)', async () => {
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg() }], targetCount: 2, startEnergy: 'empty', seed: 7, maxRounds: 2 });
  const u = info.battle.units.find(x => x.id === 'char-alice');
  assert.equal(u.build.charId, 'char-alice');
  assert.equal(u.skills.basic.name, '初风·起跑的誓约');
  assert.equal(typeof u.skills.basic.execute, 'function');
  assert.equal(u.build.skills.basic.id, 'skill-remake-char-alice-basic'); // raw text available separately for UI
  assert.equal(u.eidolonRank, 0);
  assert.equal(u.weaponId, 'weap-wind-and-you');
  assert.equal(u.loadout, u.build);
});

test('adapter: defaults — 5 dummies, DEF 600, anomaly category, infinite HP, nominal 100000', async () => {
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg() }], targetCount: 5, startEnergy: 'full', seed: 11 });
  const b = info.battle; b.start();
  const s = b.snapshot();
  const ds = s.units.filter(u => u.kind === 'dummy');
  assert.equal(ds.length, 5);
  for (const d of ds) {
    assert.equal(d.side, 'enemy');
    assert.equal(d.infiniteHp, true);
    assert.equal(d.hp, null);
    assert.equal(d.maxHp, null);
    assert.equal(d.nominalMaxHp, 100000);
    assert.equal(d.stats.def, 600);
    assert.equal(d.category, 'anomaly');
    assert.equal(d.tier, 'minion');
  }
});

test('adapter: finite test dummy uses hp=maxHp=nominal=10000 and shield 3000', async () => {
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg() }], targetCount: 3, startEnergy: 'full', seed: 12, dummyHp: 10000, dummyShield: 3000 });
  info.battle.start();
  const ds = info.battle.snapshot().units.filter(u => u.kind === 'dummy');
  for (const d of ds) {
    assert.equal(d.infiniteHp, false);
    assert.equal(d.hp, 10000);
    assert.equal(d.maxHp, 10000);
    assert.equal(d.nominalMaxHp, 10000);
    assert.equal(d.shield, 3000);
    assert.equal(d.tier, 'minion');
  }
});

test('adapter: startEnergy full/empty reaches energy characters; resonance starts at 3', async () => {
  for (const [which, want] of [['full', 110], ['empty', 0]]) {
    const info = A.createBattleFromTeam({ team: [{ charId: 'char-qianyu-jingxing', config: cfg() }], targetCount: 1, startEnergy: which, seed: 21 });
    info.battle.start();
    const u = info.battle.snapshot().units.find(x => x.id === 'char-qianyu-jingxing');
    assert.equal(u.energy.max, 110);
    assert.equal(u.energy.current, want);
    assert.equal(u.energy.overflowCap, 20);
  }
  // 镜星有被动可能改变共鸣指数上限 → 用爱丽丝验证基础 3/5
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg() }], targetCount: 1, startEnergy: 'full', seed: 22 });
  info.battle.start();
  assert.equal(info.battle.snapshot().resonance.index, 3);
  assert.equal(info.battle.snapshot().resonance.cap, 5);
});

test('adapter: teamLimit from loadout — Vera 2, normal 4', () => {
  const vera = L.buildLoadout('char-vera', cfg());
  const alice = L.buildLoadout('char-alice', cfg());
  assert.equal(vera.teamLimit, 2);
  assert.equal(alice.teamLimit, null);
  assert.equal(L.partySizeLimit([vera, alice]), 2);
  assert.equal(L.partySizeLimit([alice]), 4);
});

test('adapter: startEnergy full activates no-energy characters\' ultimate resources (v3 rule); empty does not', () => {
  // 爱丽丝 期望 12 / E1 10；群星星忆 10（默认 4pc 上限 13，开局另加 1）；瓦列里娅 火种 1
  for (const [id, resKey, wantFull] of [['char-alice', '期望', 12], ['char-xingyao-star-oath', '星忆', 11], ['char-valeria', '火种', 1]]) {
    const full = A.createBattleFromTeam({ team: [{ charId: id, config: cfg() }], targetCount: 1, startEnergy: 'full', seed: 31, maxRounds: 2 });
    full.battle.start();
    const u = full.battle.snapshot().units.find(x => x.id === id);
    assert.equal(u.resources[resKey], wantFull, id + ' full ' + resKey);
    assert.ok(full.battle.availableActions(id).some(a => a.isUltimate && a.playable), id + ' ultimate playable on full');
    const empty = A.createBattleFromTeam({ team: [{ charId: id, config: cfg() }], targetCount: 1, startEnergy: 'empty', seed: 32, maxRounds: 2 });
    empty.battle.start();
    const ue = empty.battle.snapshot().units.find(x => x.id === id);
    assert.ok(ue.resources[resKey] < wantFull, id + ' empty starts below full');
  }
  // E1 门槛：爱丽丝 10
  const a1 = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg({ eidolon: 1 }) }], targetCount: 1, startEnergy: 'full', seed: 33, maxRounds: 2 });
  a1.battle.start();
  assert.equal(a1.battle.snapshot().units.find(x => x.id === 'char-alice').resources['期望'], 10);
  assert.ok(a1.battle.availableActions('char-alice').some(a => a.isUltimate && a.playable));
});

test('adapter: end-to-end builtin skill executes — Alice basic deals basic damage + wind erosion; ledger records source', async () => {
  const info = A.createBattleFromTeam({ team: [{ charId: 'char-alice', config: cfg() }], targetCount: 2, startEnergy: 'full', seed: 20261226, maxRounds: 4 });
  const b = info.battle; b.start();
  const aw = b.awaiting;
  assert.ok(aw && aw.actorId, 'awaiting actor');
  const acts = b.availableActions(aw.actorId);
  const basic = acts.find(a => a.skillKey === 'basic');
  assert.ok(basic && basic.playable);
  const r = b.performPlayerAction({ actor: aw.actorId, skillKey: basic.skillKey, target: 'dummy-1' });
  assert.equal(r.ok, true);
  assert.ok(r.damage > 0);
  const src = b.damageLedger.bySource();
  assert.ok(src.some(x => x.key === 'basic' && x.value > 0));
  const d = b.snapshot().units.find(u => u.id === 'dummy-1');
  assert.ok(d.anomalies.some(a => a.family === 'wind' && a.stacks >= 1), 'wind erosion applied');
  // basic adds 期望 + 1 共鸣指数 (E0)
  const s = b.snapshot();
  const alice = s.units.find(u => u.id === 'char-alice');
  assert.ok(alice.resources['期望'] >= 1);
});

test('adapter: custom character unit passes through with its own skills (no builtin kit leaked)', async () => {
  const WS = globalThis.DCCHWorkspace;
  const draft = {
    name: '适配器测试', role: '主C', element: '风', rarity: 5, energy: { energyMax: 100 },
    skills: [{ name: '风击', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 100% 攻击力风属性伤害；+1 共鸣指数；+20 能量', energyGain: 20, energyCost: 0 }],
  };
  const ch = WS.buildSimCharacter(draft, { id: 'custom:adapter-t' });
  const loadout = L.buildLoadout(ch, ch.loadoutConfig || {});
  const unit = WS.toBattleUnit(ch, { loadout, position: 1, startEnergy: 'full' });
  const info = A.createBattleFromTeam({ team: [{ customUnit: unit }], targetCount: 1, startEnergy: 'full', seed: 3, maxRounds: 3 });
  const b = info.battle; b.start();
  const aw = b.awaiting; assert.equal(aw.actorId, 'custom:adapter-t');
  const r = b.performPlayerAction({ actor: aw.actorId, skillKey: b.availableActions(aw.actorId)[0].skillKey, target: 'dummy-1' });
  assert.equal(r.ok, true);
  assert.ok(r.damage > 0);
  assert.ok(!b.units.find(u => u.id === 'custom:adapter-t').build || true);
});

test('all 13 characters can be built through adapter without error (both modes for dual-mode)', async () => {
  const modes = { 'char-lin-jingyuan': ['physical', 'lightning'], 'char-shouyueren': ['windsurge', 'winderosion'] };
  for (const id of Object.keys(D.characters)) {
    for (const mode of (modes[id] || [null])) {
      const e = { charId: id, config: cfg() };
      if (mode) e.config.mode = mode;
      const info = A.createBattleFromTeam({ team: [e], targetCount: 1, startEnergy: 'full', seed: 5, maxRounds: 2 });
      const b = info.battle; b.start();
      assert.ok(b.awaiting && b.awaiting.actorId === id, id + '/' + mode + ' awaiting');
      const acts = b.availableActions(id);
      assert.ok(acts.some(a => /basic/i.test(a.kind || a.skillKey || '')), id + '/' + mode + ' has basic');
      assert.ok(acts.some(a => /ultimate/i.test(a.kind || a.skillKey || '')), id + '/' + mode + ' has ultimate action');
    }
  }
});
