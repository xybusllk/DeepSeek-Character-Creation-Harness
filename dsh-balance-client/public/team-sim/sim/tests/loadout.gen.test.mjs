#!/usr/bin/env node
/**
 * sim/tests/loadout.gen.test.mjs — 生成器可复跑 / 源 SHA 校验。
 *
 * Run: node dsh-balance-client/public/team-sim/sim/tests/loadout.gen.test.mjs
 * Checks that sim/data.js was generated from the CURRENT DCCH data + app.js tags:
 *  - meta.sourceFiles sha256 still match the files on disk
 *  - meta.sourceDigest equals sha256(path:sha \n ...)
 *  - `gen-sim-data.mjs --check` reports up to date (content digest ignores generatedAt)
 *  - `--check` is non-mutating (does not rewrite data.js)
 */
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SIM = path.resolve(HERE, '..')
const CLIENT = path.resolve(SIM, '..', '..', '..')
const DCCH = path.resolve(CLIENT, '..')
const GENERATOR = path.join(CLIENT, 'tools', 'gen-sim-data.mjs')
const DATA_JS = path.join(SIM, 'data.js')

await import('../data.js')
const D = globalThis.DCCHSimData

let passed = 0
let failed = 0
const failures = []
function test(name, fn) {
  try { fn(); passed += 1; console.log(`  ok  ${name}`) }
  catch (e) { failed += 1; failures.push({ name, err: e }); console.error(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`) }
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

function sourceAbsPath(entry) {
  // data files: relative to DCCH/data; app.js pseudo entry: 'dsh-balance-client/public/app.js#CHARACTER_TAGS'
  if (entry.path.includes('#')) return path.join(DCCH, entry.path.split('#')[0])
  return path.join(DCCH, 'data', entry.path)
}

test('meta: generator / counts / sourceDigest / sourceFiles present', () => {
  assert.ok(D.meta.generator.includes('gen-sim-data.mjs'))
  assert.match(D.meta.generatedAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.match(D.meta.sourceDigest, /^sha256:[0-9a-f]{64}$/)
  assert.equal(D.meta.sourceRoot, 'DCCH/data')
  assert.equal(D.meta.counts.characters, 19)
  assert.equal(D.meta.counts.weapons, 23)
  assert.equal(D.meta.counts.gearSets, 19)
  assert.equal(D.meta.counts.gearSlots, 6)
  assert.equal(D.meta.counts.dualModeCharacters, 2)
  assert.ok(Array.isArray(D.meta.sourceFiles))
  assert.ok(D.meta.sourceFiles.length >= 19 + 23 + 19 + 3)
  assert.equal(typeof D.meta.dcchVersion, 'string')
  assert.equal(typeof D.meta.sourceLatestMtime, 'string')
})

test('source SHA: every recorded source file still hashes to its recorded sha256', () => {
  for (const f of D.meta.sourceFiles) {
    const abs = sourceAbsPath(f)
    assert.ok(fs.existsSync(abs), 'missing source file ' + f.path)
    const actual = sha256(fs.readFileSync(abs))
    assert.equal(actual, f.sha256, 'stale hash for ' + f.path)
    assert.equal(actual.length, 64)
  }
  assert.ok(D.meta.sourceFiles.some((f) => f.path.includes('app.js#CHARACTER_TAGS')), 'app.js tag catalogue recorded')
})

test('sourceDigest recomputes from sourceFiles exactly', () => {
  const sorted = [...D.meta.sourceFiles].sort((a, b) => a.path.localeCompare(b.path))
  const digest = 'sha256:' + sha256(Buffer.from(sorted.map((f) => `${f.path}:${f.sha256}`).join('\n')))
  assert.equal(digest, D.meta.sourceDigest)
})

test('generator --check: data.js up to date (content digest ignores generatedAt)', () => {
  const before = fs.statSync(DATA_JS).mtimeMs
  const res = spawnSync(process.execPath, [GENERATOR, '--check'], { cwd: DCCH, encoding: 'utf8' })
  assert.equal(res.status, 0, `--check exited ${res.status}: ${res.stderr}`)
  assert.match(res.stdout, /content=OK/)
  assert.match(res.stdout, /sourceDigest=OK/)
  assert.match(res.stdout, /up to date/)
  assert.equal(fs.statSync(DATA_JS).mtimeMs, before, '--check must not rewrite data.js')
})

test('data.js is a classic-script UMD global (no top-level import/export)', () => {
  const src = fs.readFileSync(DATA_JS, 'utf8')
  assert.ok(!/^\s*(import|export)\s/m.test(src), 'data.js must not use top-level ESM import/export')
  assert.ok(src.includes('root.DCCHSimData = DATA'))
  assert.ok(src.includes('AUTO-GENERATED'))
  const loadoutSrc = fs.readFileSync(path.join(SIM, 'loadout.js'), 'utf8')
  assert.ok(!/^\s*(import|export)\s/m.test(loadoutSrc), 'loadout.js must not use top-level ESM import/export')
  assert.ok(loadoutSrc.includes('root.DCCHSimLoadout = api'))
  assert.ok(!/require\(/.test(loadoutSrc.replace(/typeof module[^\n]*/, '')), 'no runtime require() needed')
})

test('generated data retains raw source fields (skills/modes/eidolons/remake) and adds derived mode metadata', () => {
  const lin = D.characters['char-lin-jingyuan']
  assert.ok(lin.modes.physical.skills.basic.description)
  assert.ok(lin.remake.rawMarkdown && lin.remake.rawMarkdown.length > 100)
  assert.deepEqual(lin.modeIds, ['physical', 'lightning'])
  assert.equal(lin.defaultMode, 'physical')
  assert.deepEqual(lin.modeSkillSlots.lightning, ['basic', 'bloom', 'resonance', 'talent', 'ultimate'])
  for (const c of Object.values(D.characters)) {
    assert.ok(Array.isArray(c.levelCapByEidolon) && c.levelCapByEidolon.length === 7, c.id + ' level caps')
    assert.ok(Array.isArray(c.modeIds) && c.modeIds.length >= 1, c.id + ' modeIds')
    assert.ok(c.modeDetails, c.id + ' modeDetails')
    for (const k of ['id', 'name', 'rarity', 'element', 'weaponType', 'base', 'growth', 'eidolons', 'signatureWeapon', 'gearSet', 'tags']) {
      assert.notEqual(c[k], undefined, `${c.id}.${k} retained`)
    }
  }
  assert.ok(D.weapons['weap-wind-and-you'].effect.tiers.length === 5)
  assert.equal(D.weapons['weap-wind-and-you'].mainStatKey, 'hpPct')
  assert.equal(D.weapons['weap-wind-and-you'].subStatKey, 'hpFlat')
  assert.ok(D.gearSets['gear-ruyue-zhizheng'].twoPiece && D.gearSets['gear-ruyue-zhizheng'].fourPiece)
  assert.equal(D.tiers.rows.hpDps.hpFull, 15000)
})

test('weapon constant semantics: only "常驻" constants are static; conditional ones stay for kit', () => {
  // 不落星辰: description explicitly says "另有常驻效果：装备者能量恢复效率 +20%" → always-on
  const buluo = D.weapons['weap-buluo-xingchen']
  assert.deepEqual(buluo.constantAlwaysOn, ['selfEnergyRegenBonus'])
  assert.deepEqual(buluo.constantConditional, [])
  // 晨星咏叹调: "展开领域时：生命上限 +1,200" (trigger onSkillCast/deployField) → conditional
  const chenxing = D.weapons['weap-chenxing-yongtantiao']
  assert.deepEqual(chenxing.constantAlwaysOn, [])
  assert.deepEqual(chenxing.constantConditional, ['selfHpFlatBonus'])
  // 璀璨不再的启明星: "释放终结技时：消耗自身最大生命值 10%" → conditional knob
  const cuican = D.weapons['weap-cuican-buzai-de-qimingxing']
  assert.deepEqual(cuican.constantAlwaysOn, [])
  assert.deepEqual(cuican.constantConditional, ['selfHpCostPct'])
  // every other weapon has no constant keys
  for (const w of Object.values(D.weapons)) {
    const keys = Object.keys((w.effect && w.effect.constant) || {})
    assert.equal((w.constantAlwaysOn || []).length + (w.constantConditional || []).length, keys.length, w.id + ' constant classification covers all keys')
    assert.equal(w.constantAlwaysOn.filter((k) => w.constantConditional.includes(k)).length, 0, w.id + ' disjoint')
  }
})

test('generator source marker: counts match what the loadout layer relies on', () => {
  // 19 signature weapon ids === 19 character signatureWeapon values, 4 generic 3★ leftovers
  const sig = new Set(Object.values(D.characters).map((c) => c.signatureWeapon))
  assert.equal(sig.size, 19)
  for (const c of Object.values(D.characters)) assert.equal(D.weapons[c.signatureWeapon].owner, c.id)
  const generic = Object.values(D.weapons).filter((w) => !w.owner).map((w) => w.id)
  assert.equal(generic.length, 4)
  assert.ok(generic.every((id) => D.weapons[id].rarity === 3 && !D.weapons[id].effect))
  // all 19 sets referenced by exactly one character (dedicated sets)
  const used = Object.values(D.characters).map((c) => c.gearSet)
  assert.equal(new Set(used).size, 19)
  assert.deepEqual(new Set(used), new Set(Object.keys(D.gearSets)))
})

console.log(`\n──────── loadout.gen.test.mjs: ${passed} passed, ${failed} failed ────────`)
if (failed) {
  for (const f of failures) console.error('\nFAILED:', f.name, '\n', f.err)
  process.exit(1)
}
