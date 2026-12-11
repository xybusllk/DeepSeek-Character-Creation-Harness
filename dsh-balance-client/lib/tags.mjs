/**
 * 角色标签唯一真源（展示层 + 导入器 + LLM 提示词共用）。
 *
 * 真源 = `dsh-balance-model/lib/tags.js` 的 CHARACTER_TAGS（即「创作工作区」的可选项）。
 * 查询页只能展示其中的标签；人设卡 JSON 里出现的其它文字（如「主C」「生命倍率」）
 * 属于自由描述，不得当作标签 chip，只能归入「其他/待登记」纯文本。
 *
 * 注意：客户端 `public/app.js` 里还有一份同内容的静态副本，仅作为离线兜底；
 * 正常运行时 UI 通过 `GET /api/tags` 使用本文件的定义，`test/tags.test.mjs` 会校验两份一致。
 */
import { CHARACTER_TAGS, KNOWN_TAGS } from '../../dsh-balance-model/lib/tags.js'

export { CHARACTER_TAGS, KNOWN_TAGS }

/** 返回标签的中文说明，未知标签返回空串（不臆造定义）。 */
export function tagDescription(tagId) {
  return CHARACTER_TAGS.find(tag => tag.id === tagId)?.description || ''
}

/**
 * 把任意标签列表拆成「工作区可选项」与「其他/待登记」。
 * @param {Array<string|{id:string}>} tags
 * @returns {{known: string[], unknown: string[]}}
 */
export function splitKnownTags(tags = []) {
  const known = []
  const unknown = []
  const seen = new Set()
  for (const raw of Array.isArray(tags) ? tags : []) {
    const id = typeof raw === 'string' ? raw : raw && raw.id
    const value = String(id == null ? '' : id).trim()
    if (!value || seen.has(value)) continue
    seen.add(value)
    if (KNOWN_TAGS.includes(value)) known.push(value)
    else unknown.push(value)
  }
  return { known, unknown }
}

export function isKnownTag(tagId) {
  return KNOWN_TAGS.includes(String(tagId == null ? '' : tagId))
}
