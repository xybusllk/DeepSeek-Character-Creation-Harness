// Shared helpers for engine*.mjs tests. No external deps.
export async function load() {
  if (!globalThis.DCCHSim || !globalThis.DCCHSim.Engine) {
    await import('../engine.js');
  }
  return globalThis.DCCHSim;
}

export function mkSkill(o = {}) {
  return {
    name: '测试技能', kind: 'basic', element: 'physical', targetType: 'single',
    scalingBase: 'atk', multiplier: 1, levelKind: null, levelScale: false,
    hits: [{ multiplier: 1 }],
    ...o,
  };
}

export function allyUnit(o = {}) {
  const el = o.element || 'physical';
  return {
    id: 'ally-1', name: '测试员A', side: 'ally', kind: 'character', position: 1, level: 80, element: el,
    stats: { atk: 3000, hp: 8000, def: 600, speed: 100, critRate: 0.05, critDmg: 1.5 },
    skills: { basic: mkSkill({ element: el }) },
    ...o,
  };
}

export function ally2Unit(o = {}) {
  return allyUnit({ id: 'ally-2', name: '测试员B', position: 2, ...o });
}

export function enemyUnit(o = {}) {
  return {
    id: 'enemy-1', name: '敌人E', side: 'enemy', kind: 'enemy', position: 1, level: 80, element: 'physical',
    stats: { atk: 1000, hp: 1000000, def: 0, speed: 100, critRate: 0, critDmg: 1.5 },
    skills: {},
    ...o,
  };
}

export function dummyUnit(i = 1, o = {}) {
  return {
    id: 'dummy-' + i, name: '木桩 ' + i, side: 'enemy', kind: 'dummy', position: i, level: 80, element: 'physical',
    stats: { atk: 1000, def: 0, speed: 100, critRate: 0.05, critDmg: 1.5 },
    ...o,
  };
}

export function eventsOf(b, type) {
  return b.events.filter((e) => e.type === type);
}

// force deterministic crit rolls for one step / whole battle
export function forceCrit(b, value = true) {
  b.rng.chance = () => value;
}
