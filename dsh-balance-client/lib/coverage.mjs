/**
 * 角色覆盖自检（桌面服务端与 Android 离线版共用）。
 *
 * 正式覆盖 = 已实装 + 已有完整档案的未实装；「创作中」草稿只展示、不计入覆盖。
 * spec 来自 dsh-balance-client/character-coverage.json；
 * rows 为 data/characters 里实际存在的角色（{id,name}）。
 */
export function buildCoverageReport(spec, rows = []) {
  if (!spec) {
    return {
      ok: false,
      errors: ['缺少覆盖清单 character-coverage.json'],
      implemented: [],
      unimplemented: [],
      drafts: [],
      total: 0,
    }
  }
  const implemented = Array.isArray(spec.implemented) ? spec.implemented : []
  const unimplemented = Array.isArray(spec.unimplemented) ? spec.unimplemented : []
  const drafts = Array.isArray(spec.drafts) ? spec.drafts : []
  const actual = new Map(rows.map(row => [row.id, row.name]))
  const expected = new Map(implemented.map(item => [item.id, item.name]))
  const errors = []

  for (const item of implemented) {
    if (!actual.has(item.id)) {
      errors.push(`清单已实装角色不在 data/characters：${item.name}（${item.id}）`)
    } else if (actual.get(item.id) !== item.name) {
      errors.push(`角色名不一致：${item.id} 清单=${item.name} 数据=${actual.get(item.id)}`)
    }
  }
  for (const [id, name] of actual) {
    if (!expected.has(id)) {
      errors.push(`data/characters 出现未登记角色：${name}（${id}）——请登记进 character-coverage.json 并纳入查询区`)
    }
  }
  for (const item of unimplemented) {
    if (!item.id || !item.name) errors.push(`未实装条目缺少 id/name：${JSON.stringify(item)}`)
    if (actual.has(item.id)) errors.push(`未实装条目已进 data/characters：${item.name}（${item.id}）——请移到 implemented`)
    if (expected.has(item.id)) errors.push(`与已实装条目重复的 id：${item.id}`)
  }
  for (const item of drafts) {
    if (!item.id || !item.name) errors.push(`创作中条目缺少 id/name：${JSON.stringify(item)}`)
    if (actual.has(item.id)) errors.push(`创作中条目已进 data/characters：${item.name}（${item.id}）——请升级进 implemented`)
    if (expected.has(item.id)) errors.push(`创作中条目与已实装 id 重合：${item.id}`)
    if (unimplemented.some(un => un.id === item.id)) errors.push(`创作中条目与未实装 id 重合：${item.id}`)
  }
  const formalIds = [...implemented, ...unimplemented].map(item => item.id)
  const duplicates = formalIds.filter((id, index) => formalIds.indexOf(id) !== index)
  for (const id of new Set(duplicates)) errors.push(`正式覆盖名单 id 重复：${id}`)

  return {
    ok: errors.length === 0,
    updatedAt: spec.updatedAt || '',
    rule: spec.rule || '',
    implemented: implemented.map(item => ({ ...item, status: 'implemented' })),
    unimplemented: unimplemented.map(item => ({ ...item, status: item.status || 'unimplemented' })),
    drafts: drafts.map(item => ({ ...item, status: item.status || '创作中' })),
    total: implemented.length + unimplemented.length,
    errors,
  }
}
