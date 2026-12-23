/**
 * Release 1.0.0：把 character-personas.json 里不规范的「年龄」原文
 * 拆成 生理 / 外貌 / 真实 三项（不丢原文注释：note 保留整段原文）。
 *
 * 支持的写法（18 人真实样本）：
 *   "生理 20（男）/ 16（女）；真实年龄未知（禁则：不得揭示）"
 *   "生理 15；真实年龄【数据删除】（禁则：不得揭示）"
 *   "生理 / 真实 15 / 15" / "生理/外貌/真实 23 / 23 / 23"
 *   "29（生理）/ 29（真实）" / "生理 27 / 外貌 22 / 真实 27"
 *   "生理 22，真实 22（…）" / "26"
 *   "作者未写入…" / "生日未知…"（三项留空 → UI 显示「待补」，备注保留原文）
 *
 * 解析不出的项返回 ''，由 UI 显示「待补」；note 永远保留原始全文，禁则/作者未写入等不丢。
 * 不做数据回写；查询页与导入均读取本函数结果。
 */
export const AGE_MISSING = '待补'
const FIELD_BY_LABEL = { 生理: 'physical', 外貌: 'appearance', 真实: 'real' }

function cleanValue(raw) {
  let value = String(raw == null ? '' : raw).trim().replace(/^[：:\s]+/, '')
  if (!value) return ''
  // 去掉末尾说明性括号（如「（禁则：不得揭示）」「（本表唯一…）」）；
  // 但保留性别变体（如「20（男）/ 16（女）」这类含 / 的组合）。
  if (!value.includes('/')) value = value.replace(/[（(][^（）()]*[）)]\s*$/, '').trim()
  return value
}

export function parseAgeParts(raw) {
  const text = String(raw == null ? '' : raw).trim()
  const out = { physical: '', appearance: '', real: '', note: text }
  if (!text) return out
  // 完全未写 / 只有未知说明：三项待补，原文保留在 note。
  if (/^(作者未写入|生日未知|未知|未写明|待补|未写|无年龄|年龄未知)/.test(text)) return out

  const set = (label, value) => {
    const key = FIELD_BY_LABEL[label]
    if (key && value && !out[key]) out[key] = value
  }

  const assignSegment = segment => {
    const seg = String(segment || '').trim()
    if (!seg) return
    // 29（生理） / 29（真实）
    let match = seg.match(/^(\d+(?:\.\d+)?)\s*[（(]\s*(生理|外貌|真实)\s*[）)]$/)
    if (match) { set(match[2], match[1]); return }
    // 生理 / 真实 15 / 15；生理/外貌/真实 23 / 23 / 23；生理 27 / 外貌 22 / 真实 27
    match = seg.match(/^((?:生理|外貌|真实)(?:\s*[\/、]\s*(?:生理|外貌|真实))*)\s*[：:]?\s*(.+)$/)
    if (match) {
      const labels = match[1].match(/生理|外貌|真实/g) || []
      const rest = match[2].trim()
      if (labels.length > 1) {
        const values = rest.split(/\s*[\/、]\s*/).map(cleanValue).filter(Boolean)
        if (values.length >= labels.length) {
          labels.forEach((label, index) => set(label, values[index]))
          return
        }
      }
      if (labels.length === 1) {
        const value = cleanValue(rest.replace(/^年龄\s*[：:]?\s*/, ''))
        if (value) { set(labels[0], value); return }
      }
    }
    // 单独数字（如 "26"）按生理年龄处理；外貌/真实留待补。
    match = seg.match(/^(\d+(?:\.\d+)?)\s*$/)
    if (match) { set('生理', match[1]); return }
    // 真实年龄未知 / 真实年龄【数据删除】…（无数字的说明段）
    match = seg.match(/^(?:真实)?年龄\s*[：:]?\s*(.+)$/)
    if (match) { set('真实', cleanValue(match[1])); return }
  }

  const pieces = text.split(/\s*[；;，,]\s*/).map(item => item.trim()).filter(Boolean)
  for (const piece of pieces) {
    const slashParts = piece.split(/\s*\/\s*/).map(item => item.trim()).filter(Boolean)
    const labelFirst = slashParts.length > 1 && slashParts.every(item => /^(生理|外貌|真实)(?:年龄)?\s*[：:]?\s*\d/.test(item))
    const valueFirst = slashParts.length > 1 && slashParts.every(item => /^\d+(?:\.\d+)?\s*[（(]\s*(?:生理|外貌|真实)\s*[）)]$/.test(item))
    if (labelFirst || valueFirst) {
      for (const part of slashParts) assignSegment(part)
    } else {
      assignSegment(piece)
    }
  }
  return out
}
