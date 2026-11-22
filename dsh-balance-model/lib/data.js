import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DATA_ROOT = path.resolve(HERE, '..', '..', 'data')

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function filesIn(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) filesIn(full, out)
    else if (ent.isFile() && ent.name.endsWith('.json')) out.push(full)
  }
  return out
}

function indexById(root, subdir) {
  const map = new Map()
  for (const file of filesIn(path.join(root, subdir))) {
    const json = readJson(file)
    if (!json || typeof json !== 'object') continue
    if (typeof json.id !== 'string' || !json.id) continue
    map.set(json.id, json)
  }
  return map
}

export function resolveDataRoot(explicit) {
  const candidates = [
    explicit,
    process.env.DSH_BALANCE_DATA_ROOT,
    DEFAULT_DATA_ROOT,
    path.resolve(process.cwd(), 'data'),
  ].filter(Boolean)
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'characters'))) return path.resolve(dir)
  }
  return path.resolve(candidates[0] || DEFAULT_DATA_ROOT)
}

export function loadGame(explicitRoot) {
  const root = resolveDataRoot(explicitRoot)
  const characters = indexById(root, 'characters')
  const effects = indexById(root, 'effects')
  const weapons = indexById(root, 'weapons')
  const gears = indexById(root, 'gears')
  const tiers = readJson(path.join(root, 'tables', 'tiers.json')) || {}
  return {
    root,
    characters,
    effects,
    weapons,
    gears,
    tiers,
    get status() {
      return id => effects.get(id) || null
    },
    get character() {
      return id => characters.get(id) || null
    },
    get weapon() {
      return id => weapons.get(id) || null
    },
    get gear() {
      return id => gears.get(id) || null
    },
    anchor(character) {
      const row = tiers?.rows?.[character?.anchorRow]
      return {
        atk: Number(row?.atkFull) || Number(character?.base?.atk) || 300,
        hp: Number(row?.hpFull) || Number(character?.base?.hp) || 3600,
      }
    },
  }
}

export function listCharacters(game) {
  return [...game.characters.values()]
    .filter(c => c && c.id && c.name)
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'))
}

export function findCharacter(game, key) {
  if (!key) return null
  return game.characters.get(key)
    || [...game.characters.values()].find(c => c.name === key)
    || [...game.characters.values()].find(c => String(c.id).toLowerCase() === String(key).toLowerCase())
    || null
}
