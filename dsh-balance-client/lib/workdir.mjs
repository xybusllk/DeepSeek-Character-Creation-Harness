import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const MAX_READ = 512 * 1024
const MAX_WRITE = 2 * 1024 * 1024
const MAX_OUTPUT = 200 * 1024

let state = { root: '', permission: 'readOnly' }

function normalizePermission(value) {
  return value === 'workspaceWrite' ? 'workspaceWrite' : 'readOnly'
}

function inside(root, target) {
  const rel = path.relative(root, target)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

export function status() {
  return {
    root: state.root,
    permission: state.permission,
    hasRoot: Boolean(state.root),
    canWrite: state.permission === 'workspaceWrite',
  }
}

export async function configure(root, permission = 'readOnly') {
  const nextPermission = normalizePermission(permission)
  if (!root) {
    state = { root: '', permission: nextPermission }
    return status()
  }
  const resolved = path.resolve(String(root))
  const info = await fs.stat(resolved)
  if (!info.isDirectory()) throw new Error('工作目录不是文件夹：' + resolved)
  state = { root: resolved, permission: nextPermission }
  return status()
}

export function setPermission(permission) {
  state = { ...state, permission: normalizePermission(permission) }
  return status()
}

async function resolveInside(relative, { forWrite = false } = {}) {
  if (!state.root) throw new Error('尚未选择工作目录')
  if (typeof relative !== 'string' || relative.includes('\0')) throw new Error('路径不合法')
  if (path.isAbsolute(relative)) throw new Error('只接受工作目录内的相对路径')
  const target = path.resolve(state.root, relative)
  if (!inside(state.root, target)) throw new Error('路径越过工作目录边界')
  const realRoot = await fs.realpath(state.root).catch(() => state.root)
  if (forWrite) {
    const parent = path.dirname(target)
    await fs.mkdir(parent, { recursive: true })
    const realParent = await fs.realpath(parent).catch(() => parent)
    if (!inside(realRoot, realParent)) throw new Error('路径越过工作目录边界')
  } else {
    const realTarget = await fs.realpath(target).catch(() => target)
    if (!inside(realRoot, realTarget)) throw new Error('路径越过工作目录边界')
  }
  return target
}

function requireRead() {
  if (!state.root) throw new Error('尚未选择工作目录')
}

function requireWrite() {
  requireRead()
  if (state.permission !== 'workspaceWrite') throw new Error('当前权限为“仅查看”，禁止写入工作区')
}

export async function list(relative = '') {
  requireRead()
  const target = await resolveInside(relative)
  const info = await fs.stat(target)
  if (!info.isDirectory()) throw new Error('不是文件夹：' + relative)
  const entries = await fs.readdir(target, { withFileTypes: true })
  return {
    path: path.relative(state.root, target).replace(/\\/g, '/'),
    entries: await Promise.all(entries
      .filter(entry => entry.name !== '.git' && entry.name !== 'node_modules')
      .map(async entry => {
        const full = path.join(target, entry.name)
        const stat = await fs.stat(full).catch(() => null)
        return {
          name: entry.name,
          type: entry.isDirectory() ? 'dir' : 'file',
          bytes: stat?.size || 0,
          mtime: stat?.mtime?.toISOString?.() || '',
        }
      })),
  }
}

export async function read(relative) {
  requireRead()
  const target = await resolveInside(relative)
  const info = await fs.stat(target)
  if (!info.isFile()) throw new Error('不是文件：' + relative)
  if (info.size > MAX_READ) throw new Error(`文件超过 ${MAX_READ} 字节，拒绝读取`)
  return {
    path: path.relative(state.root, target).replace(/\\/g, '/'),
    content: await fs.readFile(target, 'utf8'),
    bytes: info.size,
  }
}

export async function write(relative, content, { append = false } = {}) {
  requireWrite()
  const target = await resolveInside(relative, { forWrite: true })
  const text = String(content ?? '')
  if (Buffer.byteLength(text, 'utf8') > MAX_WRITE) throw new Error('写入内容超过 2MB 上限')
  if (append) await fs.appendFile(target, text, 'utf8')
  else await fs.writeFile(target, text, 'utf8')
  return { ok: true, path: path.relative(state.root, target).replace(/\\/g, '/'), bytes: Buffer.byteLength(text) }
}

export async function pwsh(command) {
  requireWrite()
  const cmd = String(command || '').trim()
  if (!cmd) throw new Error('命令为空')
  if (cmd.length > 20_000) throw new Error('命令过长')
  try {
    const { stdout, stderr } = await execFileAsync(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', cmd],
      { cwd: state.root, timeout: 30_000, windowsHide: true, maxBuffer: MAX_OUTPUT },
    )
    return { ok: true, stdout: String(stdout || ''), stderr: String(stderr || ''), code: 0 }
  } catch (error) {
    return {
      ok: false,
      error: String(error?.message || error),
      stdout: String(error?.stdout || ''),
      stderr: String(error?.stderr || ''),
      code: typeof error?.code === 'number' ? error.code : 1,
    }
  }
}
