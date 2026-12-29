// 2026-12-29 task-46: build DCCH portrait/skin catalogue + copy assets to DCCH static public.
// Source of truth: 未尽之誓/WaningOath/Assets/Portraits (26 files) + WaningOath/Scripts/Portraits.cs
// + docs/maintenance-20261228/palette-20261229-intake-audit.md.
// Run: node DCCH/tools/build_portraits.mjs
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DCCH = path.resolve(HERE, '..')
const GAME = path.resolve(DCCH, '..')
const SRC = path.join(GAME, '未尽之誓', 'WaningOath', 'Assets', 'Portraits')
const CHAR_DIR = path.join(DCCH, 'data', 'characters')
const OUT = path.join(DCCH, 'data', 'tables', 'portraits.json')
const PUB = path.join(DCCH, 'dsh-balance-client', 'public', 'portraits')

// 2026-12-29 初版图批次（画板 task-42 / intake-audit §1）：11 张替换旧占位 + luyanhui 新增。
const INTAKE = new Set(['belrand-base.png','k-base.png','karni-base.png','lin-base.png','lorenza-base.png','luyanhui-base.png','rolanda-base.png','shenyan-base.png','shuangxu-base.png','valeria-base.png','vera-base.png','weinuan-base.png'])

const SKINS = {
  'char-shouyueren': [
    { id: 'base', name: '原皮', file: 'shouyueren-f-base.png', gender: 'female' },
    { id: 'persia', name: '波斯神域', file: 'shouyueren-f-persia.png', gender: 'female' },
    { id: 'breeze', name: '晴日微风', file: 'shouyueren-f-breeze.png', gender: 'female' },
    { id: 'eyecalm', name: '风眼半日闲', file: 'shouyueren-f-eyecalm.png', gender: 'female' },
    { id: 'base-m', name: '原皮', file: 'shouyueren-m-base.png', gender: 'male' },
    { id: 'persia-m', name: '波斯神域', file: 'shouyueren-m-persia.png', gender: 'male' },
  ],
  'char-qianyu-xingyao': [
    { id: 'base', name: '原皮', file: 'xingyao-base.png' },
    { id: 'summer', name: '冰镇的夏日梦', file: 'xingyao-summer.png' },
  ],
  'char-xingyao-darknight': [{ id: 'base', name: '原皮', file: 'darknight-base.png' }],
  'char-xingyao-star-oath': [{ id: 'base', name: '原皮', file: 'star-oath-base.png' }],
  'char-qianyu-jingxing': [{ id: 'base', name: '原皮', file: 'jingxing-base.png' }],
  'char-hoshimi-aino': [{ id: 'base', name: '原皮', file: 'aino-base.png' }],
  'char-alice': [{ id: 'base', name: '原皮', file: 'alice-base.png' }],
  'char-belrand': [{ id: 'base', name: '原皮', file: 'belrand-base.png' }],
  'char-valeria': [{ id: 'base', name: '原皮', file: 'valeria-base.png' }],
  'char-vera': [{ id: 'base', name: '原皮', file: 'vera-base.png' }],
  'char-karni': [{ id: 'base', name: '原皮', file: 'karni-base.png' }],
  'char-rolanda': [{ id: 'base', name: '原皮', file: 'rolanda-base.png' }],
  'char-lin-jingyuan': [{ id: 'base', name: '原皮', file: 'lin-base.png' }],
  'char-lorenza-venn': [{ id: 'base', name: '原皮', file: 'lorenza-base.png' }],
  'char-shuang-xu': [{ id: 'base', name: '原皮', file: 'shuangxu-base.png' }],
  'char-wei-nuan': [{ id: 'base', name: '原皮', file: 'weinuan-base.png' }],
  'char-k': [{ id: 'base', name: '原皮', file: 'k-base.png' }],
  'char-shen-yan': [{ id: 'base', name: '原皮', file: 'shenyan-base.png' }],
  'char-lu-yanhui': [{ id: 'base', name: '原皮', file: 'luyanhui-base.png' }],
}
// 剪影等特殊图（不列入皮肤切换，单列说明）
const EXTRAS = [
  { characterId: 'char-xingyao-darknight', id: 'silhouette', name: '序章剪影（？？？）', file: 'darknight-silhouette.png', kind: 'silhouette', note: '序章专用剪影（`Portraits.cs` DarknightSilhouette）；序章显示「？？？」不挂正式立绘，不作为可选皮肤。' },
]

const chars = {}
for (const f of fs.readdirSync(CHAR_DIR).filter(f => f.endsWith('.json')).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(CHAR_DIR, f), 'utf8'))
  chars[c.id] = c
}
const files = fs.readdirSync(SRC).filter(f => f.endsWith('.png')).sort()
const used = new Set()
const fileIndex = {}
const characters = {}
for (const [cid, list] of Object.entries(SKINS)) {
  const c = chars[cid]
  if (!c) throw new Error('portrait mapping references unknown character: ' + cid)
  const skins = list.map(s => {
    if (!files.includes(s.file)) throw new Error('missing portrait file ' + s.file)
    if (used.has(s.file)) throw new Error('portrait file mapped twice: ' + s.file)
    used.add(s.file)
    const intake = INTAKE.has(s.file)
    const art = intake ? 'intake-20261229' : 'formal'
    const note = intake
      ? (s.file === 'luyanhui-base.png' ? '2026-12-29 新增（此前无文件；初版图，待定稿）' : '2026-12-29 初版图替换旧占位（旧占位备份于 staging；待定稿）')
      : (s.file === 'darknight-base.png' ? '正式立绘（Portraits.cs）' : (s.gender === 'female' ? '正式立绘（Portraits.cs，female）' : (s.gender === 'male' ? '正式立绘（Portraits.cs，male）' : '正式立绘（Portraits.cs）')))
    const skin = { id: s.id, name: s.name, file: s.file, url: 'portraits/' + s.file, art, ...(s.gender ? { gender: s.gender } : {}), note }
    fileIndex[s.file] = { characterId: cid, characterName: c.name, skinId: s.id, skinName: s.name, ...(s.gender ? { gender: s.gender } : {}), art, kind: 'skin' }
    return skin
  })
  characters[cid] = { id: cid, name: c.name, skins, extras: [] }
}
for (const ex of EXTRAS) {
  if (!files.includes(ex.file)) throw new Error('missing extra file ' + ex.file)
  if (used.has(ex.file)) throw new Error('file already used: ' + ex.file)
  used.add(ex.file)
  const c = chars[ex.characterId]
  const ex2 = { ...ex, url: 'portraits/' + ex.file }
  characters[ex.characterId].extras.push(ex2)
  fileIndex[ex.file] = { characterId: ex.characterId, characterName: c.name, skinId: null, skinName: ex.name, kind: ex.kind, art: 'formal', note: ex.note }
}
const unassigned = files.filter(f => !used.has(f))
if (unassigned.length) throw new Error('unassigned portrait files: ' + unassigned.join(', '))
const missingChars = Object.keys(chars).filter(id => !characters[id] || !characters[id].skins.length)
if (missingChars.length) throw new Error('characters without portrait mapping: ' + missingChars.join(', '))

const spec = {
  version: 1,
  updatedAt: '2026-12-29',
  task: 'task-46',
  sources: [
    '未尽之誓/WaningOath/Assets/Portraits（26 个实际文件）',
    '未尽之誓/WaningOath/Scripts/Portraits.cs（17 角色映射；原皮/皮肤名与性别变体）',
    'DCCH/docs/maintenance-20261228/palette-20261229-intake-audit.md（2026.12.29 12 张 base 替换/新增 + 4 异常体；本轮只接角色立绘，不接异常体）',
  ],
  assetBase: 'portraits/',
  assetDir: 'WaningOath/Assets/Portraits',
  staticCopy: 'DCCH/dsh-balance-client/public/portraits/（26 张原文件逐字节复制；展示只读这一份）',
  notes: [
    '共 19 名角色 / 26 个文件：25 张皮肤立绘（含守约人 6 张：女 原皮/波斯神域/晴日微风/风眼半日闲 + 男 原皮/波斯神域；星遥 原皮+冰镇的夏日梦；其余 17 人各 1 张原皮）+ 1 张至暗长夜序章剪影（extras，不作皮肤）。',
    '2026-12-29 初版图 12 张（11 张替换旧占位 + 陆雁回新增）：art=intake-20261229，待星遥定稿；初版图不是 27/28/14 v3 终稿。',
    '旧 14 张正式/剪影（含守约人皮肤、星遥夏日、至暗长夜/群星誓约）art=formal；画板审计旧图 0 张需修。',
    'Portraits.cs 仍有 11 处「原皮（占位）」文案且无 char-lu-yanhui entry（画板 task-42 未改代码）；本轮遵「不改游戏本体」，只在 DCCH 映射中按实际文件修正为「原皮」，未改 Portraits.cs。',
    '另有 4 张 2026.12.29 异常体 base 在 Assets/Enemies（601–604），按任务口径不进角色立绘区；本轮不接。',
    '原图未改；DCCH 静态副本在 public/portraits/（26 张，37.4MB），DCCH server 的 serveStatic 已支持 .png。',
    '添加入口：改 DCCH/tools/build_portraits.mjs 的 SKINS/EXTRAS（或 data/tables/portraits.json）后重跑本脚本；新皮肤只需追加 {id,name,file} 并放图到 Assets/Portraits 与 public/portraits。',
  ],
  characters,
  extras: EXTRAS.map(ex => ({ ...ex, url: 'portraits/' + ex.file })),
  fileIndex,
  unassigned,
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(spec, null, 2) + '\n', 'utf8')
fs.mkdirSync(PUB, { recursive: true })
let copied = 0, bytes = 0
for (const f of files) {
  const src = path.join(SRC, f), dst = path.join(PUB, f)
  const buf = fs.readFileSync(src)
  bytes += buf.length
  if (!fs.existsSync(dst) || fs.statSync(dst).size !== buf.length) { fs.copyFileSync(src, dst); copied++ }
}
console.log(`[portraits] wrote ${path.relative(DCCH, OUT)}; chars=${Object.keys(characters).length}; skins=${Object.values(characters).reduce((s, c) => s + c.skins.length, 0)}; extras=${EXTRAS.length}; files=${files.length}; unassigned=${unassigned.length}`)
console.log(`[portraits] static copy ${path.relative(DCCH, PUB)}: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB (copied ${copied})`)
