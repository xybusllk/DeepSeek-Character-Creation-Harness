import fs from 'node:fs/promises'
import path from 'node:path'

const DEFAULT_ID = 'wanyingoath'
const MAX_CONTENT = 2 * 1024 * 1024

let dir = ''

export function configureWorlds(directory) {
  dir = path.resolve(directory)
}

async function ensureDir() {
  if (!dir) throw new Error('世界观目录未配置')
  await fs.mkdir(dir, { recursive: true })
}

function safeName(value) {
  return String(value || '').trim().slice(0, 120) || '未命名世界观'
}

export async function listWorlds() {
  const result = [
    {
      id: DEFAULT_ID,
      name: '未尽之誓',
      description: '默认世界观：弥尘、四大势力、异常体、升格者与角色数据。',
      builtin: true,
    },
  ]
  if (!dir) return result
  try {
    const names = (await fs.readdir(dir)).filter(name => name.endsWith('.json')).sort()
    for (const name of names) {
      try {
        const data = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'))
        if (!data?.id || !data?.name) continue
        result.push({
          id: String(data.id),
          name: String(data.name),
          description: String(data.description || '导入的自定义世界观'),
          builtin: false,
          importedAt: String(data.importedAt || ''),
        })
      } catch { /* skip broken file */ }
    }
  } catch { /* empty */ }
  return result
}

export async function getWorld(id) {
  if (!id || id === DEFAULT_ID) return null
  await ensureDir()
  const file = path.join(dir, `${id}.json`)
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    return null
  }
}

function draftPath(id) {
  return path.join(dir, 'drafts', `${id}.json`)
}

export async function getDraft(id) {
  if (!id || id === DEFAULT_ID) {
    return { id: DEFAULT_ID, name: '未尽之誓', content: '', builtin: true }
  }
  try {
    return JSON.parse(await fs.readFile(draftPath(id), 'utf8'))
  } catch {
    return null
  }
}

export async function saveDraft(id, name, content) {
  await ensureDir()
  const realId = id && id !== DEFAULT_ID ? String(id) : `world-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const record = {
    id: realId,
    name: safeName(name),
    content: String(content || ''),
    updatedAt: new Date().toISOString(),
  }
  await fs.mkdir(path.dirname(draftPath(realId)), { recursive: true })
  await fs.writeFile(draftPath(realId), `${JSON.stringify(record, null, 2)}\n`, 'utf8')
  return record
}

export async function publishDraft(id) {
  const draft = await getDraft(id)
  if (!draft || !draft.id || draft.id === DEFAULT_ID) throw new Error('没有可发布的世界观草稿')
  const existing = await getWorld(draft.id)
  if (existing) {
    const record = {
      ...existing,
      name: draft.name,
      content: draft.content,
      updatedAt: new Date().toISOString(),
    }
    await fs.writeFile(path.join(dir, `${draft.id}.json`), `${JSON.stringify(record, null, 2)}\n`, 'utf8')
    return record
  }
  const record = {
    id: draft.id,
    name: draft.name,
    description: '由世界观创作区发布',
    content: draft.content,
    importedAt: new Date().toISOString(),
  }
  await fs.writeFile(path.join(dir, `${draft.id}.json`), `${JSON.stringify(record, null, 2)}\n`, 'utf8')
  return record
}

function charactersPath(id) {
  return path.join(dir, 'characters', `${id}.json`)
}

export async function listCharacters(id) {
  if (!id || id === DEFAULT_ID) return []
  try {
    const data = JSON.parse(await fs.readFile(charactersPath(id), 'utf8'))
    return Array.isArray(data.characters) ? data.characters : []
  } catch {
    return []
  }
}

export async function addCharacter(id, character) {
  if (!id || id === DEFAULT_ID) throw new Error('内置世界观不接收自定义角色；请创建独立世界观')
  const world = await getWorld(id)
  if (!world) throw new Error('世界观不存在')
  const name = String(character?.name || '').trim()
  if (!name) throw new Error('角色没有名称')
  const list = await listCharacters(id)
  const record = {
    ...character,
    worldId: id,
    id: `world-char-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    savedAt: new Date().toISOString(),
  }
  list.push(record)
  await ensureDir()
  await fs.mkdir(path.dirname(charactersPath(id)), { recursive: true })
  await fs.writeFile(charactersPath(id), `${JSON.stringify({ worldId: id, characters: list }, null, 2)}\n`, 'utf8')
  return record
}

export async function importWorld(name, content, description = '') {
  await ensureDir()
  const text = String(content || '')
  if (!text.trim()) throw new Error('世界观文档为空')
  if (Buffer.byteLength(text, 'utf8') > MAX_CONTENT) throw new Error('世界观文档超过 2MB 上限')
  const id = `world-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const record = {
    id,
    name: safeName(name),
    description: String(description || '导入的自定义世界观').slice(0, 300),
    content: text,
    importedAt: new Date().toISOString(),
  }
  await fs.writeFile(path.join(dir, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`, 'utf8')
  return record
}
