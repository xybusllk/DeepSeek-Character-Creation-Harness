import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const chars = fs.readdirSync(path.join(ROOT, 'data', 'characters'))
  .filter(file => file.endsWith('.json'))
  .map(file => readJson(path.join(ROOT, 'data', 'characters', file)))
const weapons = new Map()
const gears = new Map()
for (const dir of ['weapons', 'gears']) {
  const walk = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.json')) {
        const item = readJson(full)
        if (item?.id) (dir === 'weapons' ? weapons : gears).set(item.id, item)
      }
    }
  }
  walk(path.join(ROOT, 'data', dir))
}

const world = `# 世界观基线（《未尽之誓》）
- 核心事件：三年前「弥尘」泄露，世界进入异常常态化时代；四大势力围绕收容物、异常体与权限体系角力。
- 四大势力：
  1. CCRF：异常收容与研究机构，使用三重访问协议（接触 / 研究 / 处置）与异常威胁分级。Site-14 是重要站点。
  2. UNEG：联合国地球政府，强调行政立法权、异常科研权、军事管理权，与 CCRF 既合作又竞争。
  3. 暴风眼：中立交易区 / 创始联合会，规则是「原则上」；灰市、情报与中立交易活跃。
  4. 掠夺者（PILLAGER）：荒原与冰原的掠夺者势力，崇尚力量与生存，与 CCRF / UNEG 对立。
- 关键概念：弥尘、异常体、升格者、共鸣指数、权限编码、收容等级、黑檀演习（双队高难）、协议等级。
- 属性与异常：风、火、冰、雷、物理、共振、离谒、咏叹；属性异常积蓄、DOT、紊乱、脆弱→畏缩、可燃、风蚀、引雷等。
- 战斗结构：行动条、全队共享共鸣指数、能量/终结技、权阶协议、专武权限覆写、角色专属套装。
- 设计口径：角色按主C / 副C / 辅助 / 生存治疗定位；代际为内部设计轴，不直接作为玩家可见数值；同一定位、同一 i+j、同一星级才比较代际。
- 写作要求：新角色必须能接入现有世界观与组织关系，避免凭空新增与四大势力平行的万能组织；如需新增，说明其与既有势力的关系。`

const organizations = `# 组织与阵营设定（创作时必须遵守）
## CCRF
- 异常收容与研究机构；三重访问协议；Site-14、CCRF-318 等编号体系。
- 角色示例：守约人（Site14/暴风眼）、千语星遥、群星誓约、至暗长夜、千语镜星、星见爱乃、爱丽丝、薇拉、卡尔尼菲琪亚。
## UNEG
- 联合国地球政府；行政立法权 / 异常科研权 / 军事管理权；与 CCRF 竞争异常处置权。
- 角色示例：林靖远（权限 1-3-3，UNEG）。
## 暴风眼
- 中立交易区 / 创始联合会；「原则上」规则；情报、灰市、中立委托。
- 角色示例：守约人（暴风眼·创始联合会身份尚未在剧情中充分使用）。
## 掠夺者
- 荒原 / 西冰原军事化生存集团；力量至上，反 CCRF/UNEG。
- 角色示例：贝尔兰德、瓦列里娅。
## 异常体与升格者
- 异常体有编号、威胁等级、档案；升格者是因弥尘爆发意外获得超自然力量、保持自我意识的人类。
- 剧情技能 / 场外技能与战斗技能要分开；叙事设定不能直接写成战斗数值。`

function short(text, max = 900) {
  const value = String(text || '').replace(/\s+/g, ' ').trim()
  return value.length > max ? `${value.slice(0, max)}…` : value
}

const characterBlocks = chars
  .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'))
  .map(character => {
    const lines = []
    lines.push(`## ${character.name}（${character.id}）`)
    lines.push(`- 称号：${character.title || '—'}｜星级：${character.rarity || '—'}★｜属性：${character.element || '—'}｜定位字段：${character.path || '—'}｜武器：${character.weaponType || '—'}｜阵营：${character.faction || '—'}`)
    if (character.lore) {
      lines.push(`- 代表台词：${character.lore.quote || '—'}`)
      if (character.lore.speechStyle) lines.push(`- 说话风格：${short(character.lore.speechStyle, 300)}`)
      if (character.lore.secrets?.length) lines.push(`- 秘密/关键信息：${character.lore.secrets.join('；')}`)
      if (character.lore.narrativeSkills?.length) lines.push(`- 剧情技能：${character.lore.narrativeSkills.join('、')}`)
    }
    const modes = character.modes && typeof character.modes === 'object'
      ? Object.entries(character.modes).filter(([, value]) => value && typeof value === 'object' && value.skills)
      : []
    if (modes.length) {
      for (const [modeId, mode] of modes) {
        lines.push(`### 模态 ${mode.name || modeId}（${modeId}）`)
        for (const skill of Object.values(mode.skills)) {
          lines.push(`- ${skill.name || '未命名'}（${skill.kind || '?'} / ${skill.targetType || '?'}）：${short(skill.description || skill.rawText, 700)}`)
        }
      }
    } else if (character.skills) {
      lines.push('### 技能组')
      for (const skill of Object.values(character.skills)) {
        lines.push(`- ${skill.name || '未命名'}（${skill.kind || '?'} / ${skill.targetType || '?'}）：${short(skill.description || skill.rawText, 700)}`)
      }
    }
    const weapon = weapons.get(character.signatureWeapon)
    if (weapon) lines.push(`### 专武 ${weapon.name || character.signatureWeapon}\n- 主属性：${weapon.mainStat?.value || weapon.mainStat || '—'}｜副属性：${weapon.subStat?.value || weapon.subStat || '—'}｜特效：${short(weapon.effect || weapon.description, 500)}`)
    const gear = gears.get(character.gearSet)
    if (gear) lines.push(`### 专属套装 ${gear.name || character.gearSet}\n- ${short(gear.description || JSON.stringify(gear.effects || []), 500)}`)
    if (character.eidolons?.length) {
      lines.push('### 权阶')
      for (const eidolon of character.eidolons) {
        lines.push(`- ${eidolon.rank}权 ${eidolon.name || '未命名'}：${short((eidolon.effects || []).map(effect => effect._note || effect.type + (effect.stat ? `/${effect.stat}` : '')).join('；'), 250)}`)
      }
    }
    return lines.join('\n')
  })

const context = {
  version: '1.0.0',
  generatedAt: new Date().toISOString(),
  world,
  organizations,
  characters: characterBlocks.join('\n\n'),
  characterCount: chars.length,
  summary: `世界观 + 四大组织/阵营 + ${chars.length} 名旧角色的技能、权阶、专武、套装与 Lore`,
}
const out = path.join(ROOT, 'dsh-balance-client', 'workspace-context.json')
fs.writeFileSync(out, `${JSON.stringify(context, null, 2)}\n`, 'utf8')
console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`)
