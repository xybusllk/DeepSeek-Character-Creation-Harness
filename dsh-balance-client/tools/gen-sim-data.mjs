#!/usr/bin/env node
/**
 * gen-sim-data.mjs — regenerate `public/team-sim/sim/data.js` from DCCH's live data.
 *
 * Source of truth (read-only):
 *   DCCH/data/characters/*.json      (19; 2026-12-28 task-22 补入 5 名 + 2026-12-29 task-46 陆雁回)
 *   DCCH/data/weapons/*.json         (23; +5 新角色专武 + 未签收)
 *   DCCH/data/gears/sets/*.json      (19; +5 新角色专属套装 + 未寄之信)
 *   DCCH/data/tables/gear.json
 *   DCCH/data/tables/growth.json
 *   DCCH/data/tables/tiers.json      (02 §7 anchor rows — used for default-build targets only)
 *   DCCH/dsh-balance-client/public/app.js  CHARACTER_TAGS (tag catalogue at ~L2033)
 *
 * Output (classic script + global, never ESM `export`):
 *   public/team-sim/sim/data.js  →  globalThis.DCCHSimData
 *
 * Usage:
 *   node dsh-balance-client/tools/gen-sim-data.mjs             # regenerate + print summary
 *   node dsh-balance-client/tools/gen-sim-data.mjs --check     # verify data.js matches sources
 *   node dsh-balance-client/tools/gen-sim-data.mjs --quiet
 *
 * The generated file is deterministic apart from `meta.generatedAt` (date/time) and, when
 * not overridden, the source-mtime field. `--check` compares the *content digest* only.
 * Do not edit data.js by hand; change the source data, then rerun.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const DCCH = path.resolve(CLIENT, '..')
const DATA_DIR = path.join(DCCH, 'data')
const APP_JS = path.join(CLIENT, 'public', 'app.js')
const OUT = path.join(CLIENT, 'public', 'team-sim', 'sim', 'data.js')
const ROOT_PKG = path.join(DCCH, 'package.json')

// ── 01 §5.2 · 技能等级倍率数组（原始形态 / 归一化） ─────────────────────────────
// Source: 策划案/01-战斗系统设定·完整版.md §5.2 + 技能等级倍率修正数组.txt
// 原始数组 1 级值仅表示曲线起点；实现层使用「原始 ÷ 1 级值」（1 级恒为 1.000）。
const SKILL_CURVES_RAW = {
  basic: [0.50, 0.54, 0.58, 0.62, 0.66, 0.70, 0.74, 0.78, 0.82, 0.86, 0.90, 0.94, 0.98, 1.02],
  resonance: [1.00, 1.08, 1.16, 1.24, 1.32, 1.40, 1.48, 1.56, 1.64, 1.72, 1.80, 1.88, 1.96, 2.04],
  spread: [0.70, 0.76, 0.82, 0.88, 0.94, 1.00, 1.06, 1.12, 1.18, 1.24, 1.30, 1.36, 1.42, 1.48],
  ultimate: [3.80, 4.10, 4.40, 4.70, 5.00, 5.40, 5.70, 6.00, 6.30, 6.60, 6.90, 7.20, 7.50, 7.80],
}
const SKILL_CURVE_LABELS = {
  basic: '普攻',
  resonance: '元素共鸣',
  spread: '元素共鸣·扩散',
  ultimate: '终结技',
}
const SKILL_CURVE_SKILLS = {
  basic: ['basic', 'enhanced_basic'],
  resonance: ['resonance', 'enhanced_resonance'],
  spread: ['resonance.spread (扩散段，沿用共鸣等级)'],
  ultimate: ['ultimate', 'enhanced_ultimate'],
}

// ── 标签数值机制（TAG_DEFS/CHARACTER_TAGS 中带数值的 4 条） ─────────────────────
// 文本出处：public/app.js CHARACTER_TAGS；数值出处：characters/*.json
// （团结一致没有单独的数值字段 → 02 §7 / TAG_DEFS 描述为 +10%；异常特攻 = finalDamageVsCategory.anomaly；
//   拆垒特攻 = finalDamageVsShielded；孤胆英雄 = teamLimit）
const TAG_MECHANICS = {
  '团结一致': {
    kind: 'unity',
    description: '当该角色在场且我方编满 4 人时，我方全队造成的全属性伤害提高 10%。',
    type: 'dmgBonusAll',
    scope: 'partyAll',
    value: 0.1,
    requireParty: 4,
    source: 'TAG_DEFS 描述 + 02 §7 / 03 编队语境（角色数据无独立数值字段）',
  },
  '异常特攻': {
    kind: 'anomalySlayer',
    description: '当敌方单位类型为 anomaly（异常）时，我方全队对该敌方单位造成的最终伤害提高 10%。',
    type: 'finalDamageVsCategory',
    scope: 'partyAll',
    value: 0.1,
    targetCategory: 'anomaly',
    source: 'characters/*.json finalDamageVsCategory.anomaly（爱丽丝=0.1）',
  },
  '拆垒特攻': {
    kind: 'shieldBreaker',
    description: '当该角色在场时，我方全队对护盾造成额外伤害。',
    type: 'finalDamageVsShielded',
    scope: 'partyAll',
    value: 0.3,
    source: 'characters/*.json finalDamageVsShielded（罗兰达=0.3）',
  },
  '孤胆英雄': {
    kind: 'teamLimit',
    description: '有该角色在场的队伍最多编入 2 人。',
    type: 'teamLimit',
    value: 2,
    source: 'characters/*.json teamLimit（薇拉·约克=2）',
  },
}

const ELEMENT_NAMES = {
  physical: '物理',
  fire: '火',
  ice: '冰',
  lightning: '雷',
  wind: '风',
  resonance: '共振',
  liye: '离谒',
  aria: '咏叹',
}
const ELEMENTS = ['physical', 'fire', 'ice', 'lightning', 'wind', 'resonance', 'liye', 'aria']

const WEAPON_TYPE_NAMES = {
  dao: '单刀',
  sword: '长剑',
  focus: '施术仪',
  gun: '配枪',
}

// ── helpers ────────────────────────────────────────────────────────────────────
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const listJson = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
const assert = (cond, msg) => {
  if (!cond) throw new Error(`[gen-sim-data] ${msg}`)
}

function parseCharacterTags(appJs) {
  const m = appJs.match(/const\s+CHARACTER_TAGS\s*=\s*\[([\s\S]*?)\n\]/)
  assert(m, 'cannot find CHARACTER_TAGS block in public/app.js')
  const tags = []
  const re = /\{\s*id:\s*'([^']+)',\s*description:\s*'([^']*)'\s*\}/g
  let hit
  while ((hit = re.exec(m[1]))) tags.push({ id: hit[1], description: hit[2] })
  assert(tags.length >= 20, `CHARACTER_TAGS parse produced only ${tags.length} entries`)
  return tags
}

// 武器 mainStat/subStat 的 kind/op → 面板键
const WEAPON_STAT_KEY = {
  'Atk/Pct': 'atkPct',
  'Atk/Add': 'atkFlat',
  'Hp/Pct': 'hpPct',
  'Hp/Add': 'hpFlat',
  'Def/Pct': 'defPct',
  'Def/Add': 'defFlat',
  'CritRate/Pct': 'critRate',
  'CritDmg/Pct': 'critDmg',
  'EnergyRegen/Pct': 'energyRegen',
  'HealBonus/Pct': 'healBonus',
  'ShieldBonus/Pct': 'shieldBonus',
  'Speed/Add': 'speed',
  'AnomalyBuildUp/Pct': 'anomalyBuildUp',
  'EffectHit/Pct': 'effectHit',
  'EffectRes/Pct': 'effectRes',
}
const weaponStatKey = (s) => (s ? WEAPON_STAT_KEY[`${s.kind}/${s.op}`] || null : null)

function build() {
  const sourceFiles = []
  const record = (rel, abs) => {
    const buf = fs.readFileSync(abs)
    sourceFiles.push({ path: rel, sha256: sha256(buf), bytes: buf.length })
    return buf
  }

  // ── characters ─────────────────────────────────────────────────────────────
  const charFiles = listJson(path.join(DATA_DIR, 'characters'))
  const characters = {}
  const charSource = {}
  for (const f of charFiles) {
    const rel = `characters/${f}`
    const run = Buffer.from(record(rel, path.join(DATA_DIR, 'characters', f)))
    charSource[f] = run
    const c = JSON.parse(run.toString('utf8'))
    const dual = !!c.modes
    const modeIds = dual
      ? Object.keys(c.modes).filter((k) => k !== 'default')
      : ['default']
    const defaultMode = dual
      ? (typeof c.modes.default === 'string' ? c.modes.default : modeIds[0])
      : 'default'
    const modeSkillSlots = {}
    const modeDetails = {}
    if (dual) {
      for (const mid of modeIds) {
        const m = c.modes[mid]
        modeSkillSlots[mid] = Object.keys(m.skills || {})
        modeDetails[mid] = {
          id: mid,
          name: m.name || mid,
          element: m.element || c.element,
          elementName: ELEMENT_NAMES[m.element || c.element] || null,
          skillSlots: Object.keys(m.skills || {}),
          skillDifferences: Array.isArray(m.skillDifferences) ? m.skillDifferences : [],
        }
      }
    } else {
      modeSkillSlots.default = Object.keys(c.skills || {})
      modeDetails.default = {
        id: 'default',
        name: '默认',
        element: c.element,
        elementName: ELEMENT_NAMES[c.element] || null,
        skillSlots: Object.keys(c.skills || {}),
        skillDifferences: [],
      }
    }
    const allElements = []
    if (dual) for (const mid of modeIds) allElements.push(c.modes[mid].element || c.element)
    else allElements.push(c.element)
    for (const e of Array.isArray(c.elements) ? c.elements : []) allElements.push(e)
    const dedupElements = [...new Set(allElements)]
    const rarity = Number(c.rarity) || 5
    const capClass = rarity >= 5 ? '5' : '4'
    const caps = (c.growth || {}).skillCaps || null // (not present today; kept future-proof)
    const levelCapByEidolon = caps || (
      // growth.json is read below; fill after (placeholder marker)
      null
    )
    const out = {
      ...c,
      // derived / normalized helpers (raw fields above are untouched, including modes)
      modeIds,
      defaultMode,
      modeSkillSlots,
      modeDetails,
      allElements: dedupElements,
      rarityClass: capClass,
      levelCapByEidolon,
      slotCount: undefined,
    }
    delete out.slotCount
    characters[c.id] = out
  }

  // ── weapons ────────────────────────────────────────────────────────────────
  const weapons = {}
  for (const f of listJson(path.join(DATA_DIR, 'weapons'))) {
    const rel = `weapons/${f}`
    const buf = record(rel, path.join(DATA_DIR, 'weapons', f))
    const w = JSON.parse(buf.toString('utf8'))
    const mainKey = weaponStatKey(w.mainStat)
    const subKey = weaponStatKey(w.subStat)
    assert(mainKey, `weapon ${w.id}: unknown mainStat ${JSON.stringify(w.mainStat)}`)
    if (w.subStat) assert(subKey, `weapon ${w.id}: unknown subStat ${JSON.stringify(w.subStat)}`)
    const tiers = ((w.effect || {}).tiers || []).map((t) => ({ ...t }))
    // `constant` semantics: only fold into the static panel when the weapon data declares it
    // always-on ("常驻", e.g. 不落星辰 selfEnergyRegenBonus +20%).  A constant that is part of a
    // trigger ("展开领域时" / "释放终结技时", e.g. 晨星咏叹调 selfHpFlatBonus, 璀璨不再的启明星
    // selfHpCostPct) is CONDITIONAL → keep it in `weaponEffect.constant` for kit/engine, do NOT
    // add it to stats.  (Lead decision 2026-12-26, question 4.)
    const effectConstant = (w.effect && w.effect.constant) || {}
    const constKeys = Object.keys(effectConstant).filter((k) => Number.isFinite(Number(effectConstant[k])))
    const constantText = `${(w.effect && w.effect.description) || ''} ${w.note || ''}`
    const constantAlwaysOn = constKeys.length && /常驻/.test(constantText) ? constKeys.slice() : []
    const constantConditional = constKeys.filter((k) => !constantAlwaysOn.includes(k))
    const out = {
      ...w,
      mainStatKey: mainKey,
      mainStatValue: w.mainStat ? w.mainStat.value : null,
      subStatKey: w.subStat ? subKey : null,
      subStatValue: w.subStat ? w.subStat.value : null,
      hasSubStat: !!w.subStat,
      hasEffect: !!w.effect,
      effectTiers: tiers,
      maxTier: tiers.length,
      initialOverrideRank: w.effect ? (w.effect.initialOverrideRank ?? 1) : 0,
      weaponTypeName: WEAPON_TYPE_NAMES[w.weaponType] || w.weaponType,
      isSignature: !!w.owner,
      constantAlwaysOn,
      constantConditional,
    }
    weapons[w.id] = out
  }

  // ── gear sets ──────────────────────────────────────────────────────────────
  const gearSets = {}
  for (const f of listJson(path.join(DATA_DIR, 'gears', 'sets'))) {
    const rel = `gears/sets/${f}`
    const buf = record(rel, path.join(DATA_DIR, 'gears', 'sets', f))
    const s = JSON.parse(buf.toString('utf8'))
    const tiers = (s.tiers || []).map((t) => ({ ...t })).sort((a, b) => a.pieces - b.pieces)
    const out = {
      ...s,
      tiers,
      tierByPieces: Object.fromEntries(tiers.map((t) => [String(t.pieces), t])),
      twoPiece: tiers.find((t) => t.pieces === 2) || null,
      fourPiece: tiers.find((t) => t.pieces === 4) || null,
    }
    gearSets[s.id] = out
  }

  // ── enemies (2026-12-28 task-27: CCRF-601…604 / 602-1 / 603-full; 其余敌人仍在 game data) ──
  const enemies = {}
  const enemyDir = path.join(DATA_DIR, 'enemies')
  const enemyFiles = fs.existsSync(enemyDir) ? listJson(enemyDir).filter((f) => /^anom-.*\.json$/.test(f)) : []
  for (const f of enemyFiles) {
    const rel = `enemies/${f}`
    const buf = record(rel, path.join(enemyDir, f))
    const e = JSON.parse(buf.toString('utf8'))
    enemies[e.id] = e
  }
  let enemyWaves = null
  let enemyCodex = null
  for (const [key, file] of [['enemyWaves', 'waves.json'], ['enemyCodex', 'codex.json']]) {
    const p = path.join(enemyDir, file)
    if (!fs.existsSync(p)) continue
    record(`enemies/${file}`, p)
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'))
    if (key === 'enemyWaves') enemyWaves = parsed
    else enemyCodex = parsed
  }

  // ── tables ─────────────────────────────────────────────────────────────────
  const gearBuf = record('tables/gear.json', path.join(DATA_DIR, 'tables', 'gear.json'))
  const gear = JSON.parse(gearBuf.toString('utf8'))
  const subStatPerRoll = {}
  for (const [k, v] of Object.entries(gear.subStats || {})) subStatPerRoll[k] = v.max / 5
  const gearOut = {
    ...gear,
    slotByKey: Object.fromEntries((gear.slots || []).map((s) => [s.key, s])),
    sortedSlots: [...(gear.slots || [])].sort((a, b) => a.order - b.order),
    subStatPerRoll,
    rules: {
      ...gear.rules,
      // derived convenience
      initialRollUnits: gear.rules.subStatInitCount,
      totalRollUnitsPerPiece: gear.rules.subStatFullCount + gear.rules.enhanceHits,
    },
  }

  const growthBuf = record('tables/growth.json', path.join(DATA_DIR, 'tables', 'growth.json'))
  const growth = JSON.parse(growthBuf.toString('utf8'))

  // 2026-12-29 task-34：元素族/异化属性（星遥口径）：ice→[ice,liye]；resonance→[resonance,aria,dalaoshi]
  let elementFamilies = null
  const elemFamPath = path.join(DATA_DIR, 'tables', 'element-families.json')
  if (fs.existsSync(elemFamPath)) {
    const buf = record('tables/element-families.json', elemFamPath)
    elementFamilies = JSON.parse(buf.toString('utf8'))
  }

  // hydrate character levelCapByEidolon from growth.skill.capsByEidolon
  for (const c of Object.values(characters)) {
    const table = growth?.skill?.capsByEidolon?.[c.rarityClass] || growth?.skill?.capsByEidolon?.['5']
    c.levelCapByEidolon = Array.isArray(table) ? [...table] : [10, 10, 10, 10, 10, 10, 10]
  }

  // tiers.json (02 §7 anchors; not strictly part of DCCH runtime tables but present in data/tables)
  let tiers = null
  const tiersPath = path.join(DATA_DIR, 'tables', 'tiers.json')
  if (fs.existsSync(tiersPath)) {
    const buf = record('tables/tiers.json', tiersPath)
    tiers = JSON.parse(buf.toString('utf8'))
  }
  const anchorRows = tiers ? tiers.rows : {}

  // tags (catalogue parsed from public/app.js so it stays in sync with the UI)
  const appJs = fs.readFileSync(APP_JS, 'utf8')
  const tagList = parseCharacterTags(appJs)
  record('dsh-balance-client/public/app.js#CHARACTER_TAGS', APP_JS)
  const tags = Object.fromEntries(tagList.map((t) => [t.id, t.description]))
  const usedTags = [...new Set(Object.values(characters).flatMap((c) => c.tags || []))]
  const missingTags = usedTags.filter((t) => !(t in tags))

  // ── skill curves ───────────────────────────────────────────────────────────
  const skillCurves = {}
  for (const [k, raw] of Object.entries(SKILL_CURVES_RAW)) {
    const norm = raw.map((v) => v / raw[0])
    skillCurves[k] = {
      label: SKILL_CURVE_LABELS[k],
      raw: [...raw],
      // exact division (implementation value), 1级 = 1.0
      normalized: norm,
      // 01 §5.2 printed table (3 decimals) for documentation/tests
      normalizedTable: norm.map((v) => Number(v.toFixed(3))),
      minLevel: 1,
      maxLevel: 14,
    }
  }

  const constants = {
    characterLevelCap: 80,
    levelGrowthRate: 1.01,
    levelFactor: Number(Math.pow(1.01, 79).toFixed(8)),
    breakthroughNodes: [20, 40, 60, 80],
    breakthroughCountAt80: 4,
    weaponLevelCap: 80,
    gearMaxLevel: 15,
    mainStatAtZeroPct: gear.mainStatAtZeroPct ?? 0.25,
    critRateBase: 0.05,
    critDmgBase: 1.5,
    critRateCap: 1,
    critDmgCap: 2.99,
    energyRegenBase: 1,
    maxSubStatHitsPerStat: 5,
    enhanceHitsPerPiece: 5,
    substatInitialRollsPerKey: 1,
    defaultMaxLevel: 10,
    eidolonCap: 6,
    weaponTierMin: 0,
    weaponTierMax: 5,
  }

  // ── hashes / meta ──────────────────────────────────────────────────────────
  sourceFiles.sort((a, b) => a.path.localeCompare(b.path))
  const digest = crypto
    .createHash('sha256')
    .update(sourceFiles.map((f) => `${f.path}:${f.sha256}`).join('\n'))
    .digest('hex')
  const pkg = fs.existsSync(ROOT_PKG) ? readJson(ROOT_PKG) : {}
  const mtimes = []
  for (const f of charFiles) mtimes.push(fs.statSync(path.join(DATA_DIR, 'characters', f)).mtimeMs)
  for (const f of listJson(path.join(DATA_DIR, 'weapons'))) mtimes.push(fs.statSync(path.join(DATA_DIR, 'weapons', f)).mtimeMs)
  for (const f of listJson(path.join(DATA_DIR, 'gears', 'sets'))) mtimes.push(fs.statSync(path.join(DATA_DIR, 'gears', 'sets', f)).mtimeMs)
  for (const t of ['gear.json', 'growth.json', 'tiers.json']) {
    const p = path.join(DATA_DIR, 'tables', t)
    if (fs.existsSync(p)) mtimes.push(fs.statSync(p).mtimeMs)
  }
  const now = new Date()
  const generatedAt = now.toISOString()
  const sourceLatestMtime = new Date(Math.max(...mtimes)).toISOString()

  const data = {
    meta: {
      schemaVersion: 1,
      name: 'DCCH team-sim static data',
      generator: 'DCCH/dsh-balance-client/tools/gen-sim-data.mjs',
      generatedAt,
      generatedDate: generatedAt.slice(0, 10),
      sourceLatestMtime,
      dcchVersion: pkg.version || null,
      sourceRoot: 'DCCH/data',
      sourceDigest: `sha256:${digest}`,
      sourceFiles,
      counts: {
        characters: Object.keys(characters).length,
        weapons: Object.keys(weapons).length,
        gearSets: Object.keys(gearSets).length,
        signatureWeapons: Object.values(weapons).filter((w) => w.isSignature).length,
        genericWeapons: Object.values(weapons).filter((w) => !w.isSignature).length,
        dualModeCharacters: Object.values(characters).filter((c) => c.modeIds.length > 1).length,
        fiveStarWeapons: Object.values(weapons).filter((w) => w.rarity === 5).length,
        fourStarWeapons: Object.values(weapons).filter((w) => w.rarity === 4).length,
        threeStarWeapons: Object.values(weapons).filter((w) => w.rarity === 3).length,
        tags: Object.keys(tags).length,
        gearSlots: (gear.slots || []).length,
        enemies: Object.keys(enemies).length,
      },
      sourceNotes: [
        'characters/weapons/gears/tables copied from DCCH/data verbatim (full raw fields, including modes and remake notes).',
        'CHARACTER_TAGS parsed from dsh-balance-client/public/app.js (same block as dsh-balance-model/lib/tags.js).',
        'Skill level curves from 策划案/01 §5.2 (raw arrays + normalized = raw / raw[0]).',
        'TAG numeric mechanics: 团结一致=+10% all-element dmg at 4-member party; 异常特攻=finalDamageVsCategory.anomaly; 拆垒特攻=finalDamageVsShielded; 孤胆英雄=teamLimit.',
        'gear.json drop list only mentions 7 sets (older) — set definitions on disk are 13 and are the source of truth for loadout.',
        'tiers.json anchor rows are the 02 §7 "大毕业基准" scale only; known conflict #111 means full gear by §6.3/§6.4 overshoots these. See docs/task-76/loadout.md.',
      ],
    },
    constants,
    elements: ELEMENTS,
    elementNames: ELEMENT_NAMES,
    weaponTypeNames: WEAPON_TYPE_NAMES,
    characters,
    weapons,
    gearSets,
    enemies,
    enemyWaves,
    enemyCodex,
    gear: gearOut,
    growth,
    elementFamilies,
    tiers: tiers ? { source: tiers.source || null, rows: tiers.rows, _note: tiers._panelNote || null } : null,
    anchorRows,
    tags,
    tagList,
    tagMechanics: TAG_MECHANICS,
    missingTags,
    skillCurves,
    skillCurveSkills: SKILL_CURVE_SKILLS,
  }

  return data
}

// ── emit ──────────────────────────────────────────────────────────────────────
function emit(data) {
  const json = JSON.stringify(data, null, 0)
  const m = data.meta
  const header = [
    '/* AUTO-GENERATED — DO NOT EDIT BY HAND.',
    ' * Generator : DCCH/dsh-balance-client/tools/gen-sim-data.mjs',
    ` * Generated : ${m.generatedAt}`,
    ` * Source SHA: ${m.sourceDigest} (${m.sourceFiles.length} files)`,
    ` * Counts    : ${m.counts.characters} characters / ${m.counts.weapons} weapons / ${m.counts.gearSets} gear sets / ${m.counts.tags} tags`,
    ' * Load      : classic <script> (globalThis.DCCHSimData) or Node dynamic import() then read globalThis.DCCHSimData.',
    ' * Re-run    : node dsh-balance-client/tools/gen-sim-data.mjs',
    ' */',
  ].join('\n')
  const body = [
    '(function (root) {',
    "  'use strict';",
    `  var DATA = ${json};`,
    '  root.DCCHSimData = DATA;',
    "  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;",
    "})(typeof globalThis !== 'undefined' ? globalThis : this);",
    '',
  ].join('\n')
  return `${header}\n${body}`
}

function emitDigestData(data) {
  // content digest excludes volatile generatedAt/sourceLatestMtime, so --check is deterministic
  const copy = JSON.parse(JSON.stringify(data))
  delete copy.meta.generatedAt
  delete copy.meta.generatedDate
  delete copy.meta.sourceLatestMtime
  return sha256(Buffer.from(JSON.stringify(copy), 'utf8'))
}

// ── CLI ───────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const isCheck = args.includes('--check')
const isQuiet = args.includes('--quiet')

if (isCheck) {
  if (!fs.existsSync(OUT)) {
    console.error(`[gen-sim-data] --check FAIL: ${OUT} does not exist`)
    process.exit(1)
  }
  const fresh = build()
  const src = fs.readFileSync(OUT, 'utf8')
  const m = src.match(/var DATA = (\{[\s\S]*\});\n  root\.DCCHSimData/)
  if (!m) {
    console.error('[gen-sim-data] --check FAIL: cannot parse data.js body')
    process.exit(1)
  }
  const existing = JSON.parse(m[1])
  const freshDigest = emitDigestData(fresh)
  const existingDigest = emitDigestData(existing)
  const digestOk = freshDigest === existingDigest
  const sourceOk = existing.meta && existing.meta.sourceDigest === fresh.meta.sourceDigest
  const countsOk = JSON.stringify(existing.meta.counts) === JSON.stringify(fresh.meta.counts)
  console.log(`[gen-sim-data] check: content=${digestOk ? 'OK' : 'STALE'} sourceDigest=${sourceOk ? 'OK' : 'STALE'} counts=${countsOk ? 'OK' : 'STALE'}`)
  console.log(`  existing content=${existingDigest.slice(0, 16)} fresh=${freshDigest.slice(0, 16)}`)
  console.log(`  existing source=${existing.meta.sourceDigest} fresh=${fresh.meta.sourceDigest}`)
  if (!digestOk || !sourceOk || !countsOk) {
    console.error('[gen-sim-data] data.js is stale. Re-run: node dsh-balance-client/tools/gen-sim-data.mjs')
    process.exit(2)
  }
  console.log('[gen-sim-data] data.js is up to date.')
  process.exit(0)
}

const data = build()
// 基础完整性断言（生成期就炸，而不是把坏数据写进 bundle）
assert(data.meta.counts.characters === 19, `expected 19 characters, got ${data.meta.counts.characters}`)
assert(data.meta.counts.weapons === 23, `expected 23 weapons, got ${data.meta.counts.weapons}`)
assert(data.meta.counts.gearSets === 19, `expected 19 gear sets, got ${data.meta.counts.gearSets}`)
assert(data.meta.counts.dualModeCharacters === 2, `expected 2 dual-mode characters, got ${data.meta.counts.dualModeCharacters}`)
assert(data.meta.counts.signatureWeapons === 19, `expected 19 signature weapons, got ${data.meta.counts.signatureWeapons}`)
assert(data.meta.counts.genericWeapons === 4, `expected 4 generic weapons, got ${data.meta.counts.genericWeapons}`)
assert(data.meta.counts.gearSlots === 6, `expected 6 gear slots, got ${data.meta.counts.gearSlots}`)
assert(data.missingTags.length === 0, `character tags missing from CHARACTER_TAGS: ${data.missingTags.join(', ')}`)
for (const c of Object.values(data.characters)) {
  assert(c.base && c.growth, `${c.id}: missing base/growth`)
  if (c.modeIds.length > 1) {
    assert(c.modeIds.includes(c.defaultMode), `${c.id}: defaultMode ${c.defaultMode} not in modeIds`)
    for (const mid of c.modeIds) assert(c.modes[mid] && c.modes[mid].skills, `${c.id}: mode ${mid} lacks skills`)
  } else {
    assert(c.skills && Object.keys(c.skills).length > 0, `${c.id}: no skills`)
  }
  assert(data.weapons[c.signatureWeapon], `${c.id}: signatureWeapon ${c.signatureWeapon} missing`)
  assert(data.gearSets[c.gearSet], `${c.id}: gearSet ${c.gearSet} missing`)
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, emit(data), 'utf8')

if (!isQuiet) {
  const m = data.meta
  console.log(`[gen-sim-data] wrote ${path.relative(DCCH, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KiB)`)
  console.log(`  characters=${m.counts.characters} weapons=${m.counts.weapons} (5★${m.counts.fiveStarWeapons}/4★${m.counts.fourStarWeapons}/3★${m.counts.threeStarWeapons}) sets=${m.counts.gearSets} tags=${m.counts.tags}`)
  console.log(`  dual-mode=${m.counts.dualModeCharacters} slots=${m.counts.gearSlots} sourceDigest=${m.sourceDigest.slice(0, 24)}…`)
}
