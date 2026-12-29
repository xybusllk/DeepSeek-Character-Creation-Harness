// 2026-12-28 task-27: build DCCH/data/enemies for dice's CCRF-601…604 (task-25)
// Source: DCCH/docs/maintenance-20261228/dice-game-anomalies-report.md + 未尽之誓/异常体设定/CCRF_60*.md
// Run: node DCCH/tools/build_enemies_task27.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DCCH = path.resolve(HERE, '..')
const OUT = path.join(DCCH, 'data', 'enemies')
fs.mkdirSync(OUT, { recursive: true })

const NOTE = '2026-12-28 task-27：由骰子 task-25（dice-game-anomalies-report.md + 未尽之誓/异常体设定/CCRF_60*.md）落地 DCCH/data/enemies；base 为骰子数值方向中值占位（待 M2/数值组校准）；mechanics 见 teamSim。'

const enemies = [
  {
    id: 'anom-ccrf-601', name: '瓮城', ccrfCode: 'CCRF-601', tier: 'elite', category: 'anomaly', level: 90,
    // 2026-12-29 task-41：按骰子《CCRF_601_瓮城_行为补全》DEF 800–850（取 820）、HP 150–170k、ATK 3,000–3,300
    base: { atk: 3150, hp: 160000, def: 820, speed: 80, critRate: 0.05, critDmg: 1.5, energyMax: 100, threat: 70 },
    resistAll: 0, resist: {}, anomalyResist: {},
    aiProfile: 'default',
    skills: [
      { id: 'skill-601-koumen', kind: 'basic', name: '叩门', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 }, hits: [{ multiplier: 1.0, target: 'main', element: 'physical' }], description: '对指定我方单体造成 100% 攻击力的物理伤害。', rawText: '门板向内一收，叩了一声。' },
      // 2026-12-29 task-41：旧 落闩/瓮中 被骰子行为补全覆盖 → 落闸→闭闸、扬灰、砌壳、满闸·蓄力/满闸·落
      { id: 'skill-601-luozha', kind: 'skill', name: '落闸', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [], description: '给上一轮对它伤害最高的 2 人挂「闸影」；下个自身行动改放「闭闸」。落闸→闭闸之间任一壳被击破 → 闭闸取消、清闸影。', rawText: '门闩落下的声音，比你的脚步更早。' },
      { id: 'skill-601-bizha', kind: 'skill', name: '闭闸', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 0.85, target: 'main', element: 'physical' }, { multiplier: 0.85, target: 'main', element: 'physical' }], description: '对所有带「闸影」的目标各 2 段 ×85% 物攻；若两人均存活且均被命中 → 各追加 1 段 ×60%「夹击」。', rawText: '闸体合拢。' },
      { id: 'skill-601-yanghui', kind: 'skill', name: '扬灰', targetType: 'aoe', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 0.50, target: 'allEnemies', element: 'physical' }], description: '我方全体 50% 物攻 + 1 层「蒙灰」（每层 Atk −10%、Speed −8%，上限2层/2自然回合，可净化）。', rawText: '门缝里咳出一口灰。' },
      { id: 'skill-601-qike', kind: 'skill', name: '砌壳', targetType: 'self', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [], description: '内壁护盾 +3% maxHP（≤12% 上限；不生成新壳）；每场最多 2 次，仅 P2 内壁护盾 <50% 时。', rawText: '砖块回砌。' },
      { id: 'skill-601-manzha-charge', kind: 'skill', name: '满闸·蓄力', targetType: 'self', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [], description: 'P3 裸胎：1 行动蓄力预警；窗口内对本体 HP 造成 ≥10% maxHP → 失闸；否则下个自身行动「满闸·落」。', rawText: '门洞吸光。' },
      { id: 'skill-601-manzha-drop', kind: 'ultimate', name: '满闸·落', targetType: 'aoe', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 2.0, target: 'allEnemies', element: 'physical' }], description: '全体 200% 物攻（不穿盾）；之后过载 1 行动（不能行动、受伤 +10%）。', rawText: '门已经合上了。' },
    ],
    teamSim: {
      // 2026-12-29 task-41：骰子《行为补全》重甲循环（旧 落闩/瓮中 被覆盖）
      outerShieldPct: 0.20, innerShieldPct: 0.12, shellVuln: 0.10, shellDuration: 1,
      heavyArmor: 0.15, emptyThresholdPct: 0.12, fullGateThresholdPct: 0.10, fullGateMult: 2.0,
      yanghuiMult: 0.50, ashAtkPct: 0.10, ashSpeedPct: 0.08, ashMaxStacks: 2, ashDuration: 2,
      bizha: { hits: 2, mult: 0.85, joint: 0.60 }, shuikeMult: 0.40, qikePct: 0.03, qikeMaxUses: 2,
      basic: { name: '叩门', multiplier: 1.0, targetType: 'single' },
      resonance: { name: '落闸', multiplier: 0, targetType: 'single' },
      ultimate: { name: '满闸·落', multiplier: 2.0, targetType: 'aoe', energy: 0 },
      counter: null,
      backlash: { ratio: 0.70 },
    },
    codex: {
      title: 'CCRF-601 · 瓮城（「门壳」）',
      tierLabel: '响应级-P · elite',
      summary: '重甲行为循环的瓮城：P1 外壁 20% → 空壳/合壁窗口 1 行动（对本体 HP ≥12% maxHP → 跳过内壁直接 P3）→ P2 内壁 12%（<50% 可砌壳，+3% 最多 2 次）→ 内壁破触发碎壳（全体 40% + 蒙灰 1）→ P3 裸胎满闸（蓄力 1 行动，窗口 ≥10% maxHP 失闸；否则全体 200% → 过载 1 行动）。落闸挂闸影→闭闸 2×85%+夹击60%（中间破盾断闸）；扬灰 50% 全体 + 蒙灰（Atk−10%、Spd−8%/层，2层/2自然回合，可净化）；有壳受伤 −15%；破盾反震 70%。DEF 820、异常抗性全 0。',
      unlock: 'stage-sim-elite / stage-core-* 首次遭遇后解锁（建议）',
    },
    source: '未尽之誓/异常体设定/CCRF_601_瓮城_行为补全.md（覆盖旧 CCRF_601_瓮城.md 通用技能）',
  },
  {
    id: 'anom-ccrf-602', name: '悬丝', ccrfCode: 'CCRF-602', tier: 'elite', category: 'anomaly', level: 90,
    base: { atk: 2150, hp: 140000, def: 550, speed: 85, critRate: 0.05, critDmg: 1.5, energyMax: 100, threat: 75 },
    resistAll: 0, resist: {}, anomalyResist: {},
    aiProfile: 'default',
    skills: [
      { id: 'skill-602-qiansi', kind: 'basic', name: '牵丝', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 }, hits: [{ multiplier: 0.8, target: 'main', element: 'physical' }], description: '对指定我方单体造成 80% 攻击力的物理伤害。', rawText: '丝线一紧，人便跟着动了。' },
      { id: 'skill-602-xusi', kind: 'skill', name: '续丝', targetType: 'self', scalingBase: 'atk', cost: { energy: 40, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [], description: '重新吊起 1 具线偶（每场最多 2 次续丝，场上最多 2 具）。', rawText: '梁上的丝又垂下来了。' },
    ],
    teamSim: {
      summonId: 'anom-ccrf-602-1', summonCount: 2, restringMax: 2,
      restringCounts: [2, 1],
      curtain: [{ summons: 1, dr: 0.25 }, { summons: 2, dr: 0.45 }],
      fallenBeam: { stun: 1, vuln: 0.20 },
      basic: { name: '牵丝', multiplier: 0.8, targetType: 'single' },
    },
    codex: {
      title: 'CCRF-602 · 悬丝（「吊线」）',
      tierLabel: '活跃级-P · elite',
      summary: '开场吊起 2 具「线偶」（CCRF-602-1）；场上 1/2 具时本体最终减伤 25%/45%；线偶全灭 → 落梁（眩晕+易伤 20%），之后每场最多续丝 2 次（首轮 2 具、次轮 1 具）。',
      unlock: 'stage-sim-elite / stage-exp-* / stage-hazard-* 首次遭遇后解锁（建议）',
    },
    source: '未尽之誓/异常体设定/CCRF_602_悬丝.md',
  },
  {
    id: 'anom-ccrf-602-1', name: '线偶', ccrfCode: 'CCRF-602-1', tier: 'minion', category: 'anomaly', level: 90,
    base: { atk: 1500, hp: 15500, def: 250, speed: 110, critRate: 0.05, critDmg: 1.5, energyMax: 0, threat: 20 },
    resistAll: 0, resist: {}, anomalyResist: {},
    aiProfile: 'default', derivedFrom: 'anom-ccrf-602', summon: true, acts: true,
    skills: [
      { id: 'skill-6021-laixian', kind: 'basic', name: '扯线', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 0.9, target: 'main', element: 'physical' }], description: '对指定我方单体造成 90% 攻击力的物理伤害。', rawText: '一具无脸的麻布线偶，关节有丝拉向画外。' },
    ],
    teamSim: { summon: true, basic: { name: '扯线', multiplier: 0.9, targetType: 'single' } },
    codex: {
      title: 'CCRF-602-1 · 线偶（衍生）',
      tierLabel: '衍生 · minion',
      summary: 'CCRF-602 的敌方召唤物；HP 约 15.5k，1 段 90% 物理；被击破 → 对召唤者「悬丝」施加「露底」+12%（沈砚天赋）。',
      unlock: '随 CCRF-602 图鉴',
    },
    source: '未尽之誓/异常体设定/CCRF_602_悬丝.md（衍生条）',
  },
  {
    id: 'anom-ccrf-603', name: '碾磨', ccrfCode: 'CCRF-603', tier: 'elite', category: 'anomaly', level: 90,
    base: { atk: 3850, hp: 255000, def: 850, speed: 75, critRate: 0.05, critDmg: 1.5, energyMax: 100, threat: 80 },
    resistAll: 0, resist: {}, anomalyResist: {},
    aiProfile: 'default',
    skills: [
      { id: 'skill-603-nianmo', kind: 'skill', name: '碾磨', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, hits: [{ multiplier: 0.58, target: 'randomEnemy', element: 'physical' }, { multiplier: 0.58, target: 'randomEnemy', element: 'physical' }, { multiplier: 0.58, target: 'randomEnemy', element: 'physical' }, { multiplier: 0.58, target: 'randomEnemy', element: 'physical' }], description: '对随机我方单体 4 段 × 58% 攻击力的物理伤害。', rawText: '磨盘转起来的时候，没有一块料能保持原样。' },
      { id: 'skill-603-fanmo', kind: 'talent', name: '反磨', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 0.75, target: 'attacker', element: 'physical' }], description: '每单位回合首次受到直接攻击时，对攻击者造成 75% 攻击力的物理伤害（不占行动）。', rawText: '石头记住了上一次的力。' },
    ],
    teamSim: {
      basic: { name: '碾磨', multiplier: 0.58, hits: 4, targetType: 'single' },
      counter: { multiplier: 0.75, perTurn: 1 },
      shockCap: 3, freezeImmune: false,
    },
    codex: {
      title: 'CCRF-603 · 碾磨（「磨盘」）',
      tierLabel: '活跃级 · elite',
      summary: '高血多段重装：4 段 × 58% 物理；每单位回合首次受击反磨 75%；无冻结免疫（可反复冻结）；引雷容量 3。',
      unlock: 'stage-sim-elite / stage-core-* / stage-hazard-* 首次遭遇后解锁（建议）',
    },
    source: '未尽之誓/异常体设定/CCRF_603_碾磨.md',
  },
  {
    id: 'anom-ccrf-603-full', name: '碾磨·满载', ccrfCode: 'CCRF-603', tier: 'boss', category: 'anomaly', level: 90,
    base: { atk: 5200, hp: 475000, def: 1050, speed: 78, critRate: 0.05, critDmg: 1.5, energyMax: 100, threat: 100 },
    resistAll: 0, resist: {}, anomalyResist: {},
    aiProfile: 'default', variantOf: 'anom-ccrf-603',
    skills: [
      { id: 'skill-603f-nianmo', kind: 'skill', name: '碾磨', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 1 }, gain: { energy: 30, resonanceIndex: 0 }, hits: [{ multiplier: 0.60, target: 'randomEnemy', element: 'physical' }], count: 5, description: '对随机我方单体 5 段 × 60% 攻击力的物理伤害。', rawText: '满载的磨盘转得更慢，也更重。' },
      { id: 'skill-603f-fanmo', kind: 'talent', name: '反磨', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [{ multiplier: 0.80, target: 'attacker', element: 'physical' }], description: '每单位回合首次受到直接攻击时，对攻击者造成 80% 攻击力的物理伤害。', rawText: '碾盘记住了每一次推它的手。' },
    ],
    teamSim: {
      basic: { name: '碾磨', multiplier: 0.60, hits: 6, targetType: 'single' },
      counter: { multiplier: 0.80, perTurn: 1 },
      shockCap: 5, freezeImmune: false,
      fullLoad: { actions: 3, manmoHits: 3, manmoMultiplier: 0.90 },
    },
    codex: {
      title: 'CCRF-603 · 碾磨·满载（同源 Boss 变体）',
      tierLabel: '活跃级 · boss',
      summary: 'CCRF-603 的高难档：HP 475k；6 段 × 60% 物理；反磨 80%；引雷容量 5；不设冻结免疫。每 3 次自身行动 → 满载（1 回合窗口）；下一行动「满磨」全体 3 段 × 90% 物理（被冻结/眩晕/延后则顺延不取消）。',
      unlock: 'stage-sim-boss / stage-weekly-boss（建议；不替换 502-61 故事 Boss）',
    },
    source: '未尽之誓/异常体设定/CCRF_603_碾磨-满载.md',
  },
  {
    id: 'anom-ccrf-604', name: '余炉', ccrfCode: 'CCRF-604', tier: 'elite', category: 'anomaly', level: 90,
    base: { atk: 2900, hp: 160000, def: 625, speed: 80, critRate: 0.05, critDmg: 1.5, energyMax: 100, threat: 70 },
    resistAll: 0, resist: { fire: 0.30 }, anomalyResist: { fire: 0.60 },
    aiProfile: 'default',
    skills: [
      { id: 'skill-604-xieya', kind: 'basic', name: '泄压', targetType: 'single', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 20, resonanceIndex: 0 }, hits: [{ multiplier: 1.5, target: 'main', element: 'physical' }], description: '对指定我方单体造成 150% 攻击力的物理伤害。', rawText: '炉门一开，热浪先把人推了半步。' },
      { id: 'skill-604-luxi', kind: 'talent', name: '炉息', targetType: 'aoe', scalingBase: 'atk', cost: { energy: 0, resonanceIndex: 0 }, gain: { energy: 0, resonanceIndex: 0 }, hits: [], description: '对我方全体施加「呛咳」：每层攻击力 −8%、速度 −8%，最多 2 层，持续 2 自然回合。', rawText: '炉膛咳了一声。烟是灰白的。' },
    ],
    teamSim: {
      basic: { name: '泄压', multiplier: 1.5, targetType: 'single' },
      choke: { id: '呛咳', stacks: 1, maxStacks: 2, duration: 2, atkPct: -0.08, speedPct: -0.08, everyTurns: 2 },
      fireResist: 0.30, fireAnomalyResist: 0.60,
      coldFurnace: { afterRounds: 2, vuln: 0.10 },
    },
    codex: {
      title: 'CCRF-604 · 余炉（「闷炉」）',
      tierLabel: '活跃级 · elite',
      summary: '只吞火：火伤 −30%、火异常无法积蓄；其余属性不抗。「炉息」每 2 自然回合对我方全体施加「呛咳」（攻/速 −8%/层，最多 2 层）。连续 2 自然回合未受火伤 → 「冷炉」1 回合：不行动/不炉息、受到最终伤害 +10%；被火伤命中解除。',
      unlock: 'stage-sim-elite / stage-exp-* 首次遭遇后解锁（建议；不建议放 stage-hazard-fire）',
    },
    source: '未尽之誓/异常体设定/CCRF_604_余炉.md',
  },
]

for (const e of enemies) {
  const out = { ...e, _note: NOTE }
  fs.writeFileSync(path.join(OUT, `${e.id}.json`), JSON.stringify(out, null, 2) + '\n', 'utf8')
}

// 波次 / 关卡建议（不改 game 端 stage；这是 DCCH 端的对照清单，供后续接入）
const waves = {
  version: 1, updatedAt: '2026-12-28',
  _note: '2026-12-28 task-27：骰子 task-25 §3.4 的投放建议落成 DCCH 端波次表；stage* 为“建议挂载的既有 stage id”，本轮未改 game 端 stage 文件。',
  waves: [
    { id: 'wave-601-wengcheng', name: '瓮城·破壁', enemies: ['anom-ccrf-601'], suggestedStage: 'stage-sim-elite', refs: ['沈砚 按图拆除/露底', '罗兰达 拆垒特攻'] },
    { id: 'wave-602-xuansi', name: '悬丝·清偶', enemies: ['anom-ccrf-602'], suggestedStage: 'stage-sim-elite', refs: ['沈砚 击破线偶→露底给悬丝', 'AoE 清场'] },
    { id: 'wave-603-nianmo', name: '碾磨·长线', enemies: ['anom-ccrf-603'], suggestedStage: 'stage-sim-elite', refs: ['霜序/卫暖 反复冻结', '洛伦莎 引雷 3 层', 'K 复伤账本'] },
    { id: 'wave-603-full', name: '碾磨·满载', enemies: ['anom-ccrf-603-full'], suggestedStage: 'stage-sim-boss', refs: ['霜序/卫暖 冻结顺延', '洛伦莎 引雷 5 层', 'K 满账清算'] },
    { id: 'wave-604-yulu', name: '余炉·吞火', enemies: ['anom-ccrf-604'], suggestedStage: 'stage-sim-elite', refs: ['卫暖 清点盘存驱散呛咳', '火队 counter'] },
    { id: 'wave-elite-rotate', name: '精英轮换（601/602/603/604）', enemies: ['anom-ccrf-601', 'anom-ccrf-602', 'anom-ccrf-603', 'anom-ccrf-604'], suggestedStage: 'stage-sim-elite', refs: ['解绑 502 唯一精英'] },
    { id: 'wave-boss-603-full', name: 'Boss 位（603-full）', enemies: ['anom-ccrf-603-full'], suggestedStage: 'stage-weekly-boss', refs: ['解绑 411 boss 位'] },
  ],
}
fs.writeFileSync(path.join(OUT, 'waves.json'), JSON.stringify(waves, null, 2) + '\n', 'utf8')

const codex = {
  version: 1, updatedAt: '2026-12-28',
  _note: '2026-12-28 task-27：601–604 图鉴条目（文案摘要据骰子设定档案；完整档案见 未尽之誓/异常体设定/CCRF_60*.md）。图鉴美术缺口：601/602/603/604 base+icon、602-1、603-full（见 dice-game-anomalies-report.md §4）。',
  entries: enemies.map(e => ({ id: e.id, name: e.name, ccrfCode: e.ccrfCode, tier: e.tier, ...e.codex, source: e.source })),
}
fs.writeFileSync(path.join(OUT, 'codex.json'), JSON.stringify(codex, null, 2) + '\n', 'utf8')

console.log('wrote', enemies.length, 'enemies + waves.json + codex.json to', OUT)
