// task-83 / task-77 / task-88：统一队伍天梯榜 v8（TeamRankingUnifiedV7）的紧凑投影 + 只读报告 HTML（兼容 V6）。
// 供 server.mjs（/api/team-ranking、/api/team-ranking/report）与打包脚本（build-exe/build-android）共用，
// 确保 exe/APK 进包与开发 server 使用同一份投影逻辑（只读，不重算/不改数据）。

export const TEAM_ROW_KEYS = ['rowId', 'tier', 'tierRank', 'rank', 'teamId', 'source', 'sources', 'special', 'flags', 'mainCKey', 'mainCId', 'mainCName', 'mainCMode', 'mainCModeKey', 'mainCModeName', 'mainCLabel', 'mainCPath', 'mainCPathLabel', 'mainCIds', 'actualOutputCore', 'actualOutputCoreName', 'actualOutputCorePct', 'actualOutputCorePath', 'actualOutputCorePathLabel', 'outputRanking', 'mainCOutputRank', 'mainCOutputPct', 'mainCIsOutputCore', 'isOutputCore', 'carry', 'mainCRankLabel', 'pathMainCCount', 'extraPathMainCCount', 'pathMainCIds', 'pathMainCStack', 'extraPathMainCs', 'spec', 'teamGeneration', 'teamLabel', 'displayLabel', 'avgDpr', 'total', 'whyMissed', 'reportRef', 'dualCoreMeta', 'highGold']
export const TEAM_MEMBER_KEYS = ['charId', 'name', 'title', 'path', 'pathLabel', 'element', 'mode', 'modeName', 'portrait', 'damage', 'outputPct', 'survivalPct', 'supportPct', 'supportPoints', 'damageComposition', 'ultCount', 'slotRole', 'roleOrder', 'slot', 'outputRank', 'isOutputCore', 'pathMainC', 'mainCRankLabel', 'displayRole', 'isDeclaredMainC', 'carryOnly']
const TEAM_LB_KEYS = ['schema', 'version', 'task', 'generatedAt', 'title', 'baseline', 'thresholds', 'tiers', 'mainCUnits', 'eligibleUnits', 'counts', 'e6Held', 'e6File', 'valeriaReentry', 'dualCore', 'legacyRawSources', 'ordering', 'anomalyWarnings', 'coverage', 'mainCAudit', 'mainCBest', 'schemaNote']

export function slimTeamRankingBundle(bundle) {
  const lb = bundle.leaderboard || {}
  const pick = (obj, keys) => { const out = {}; for (const k of keys) if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k]; return out }
  const slimLb = pick(lb, TEAM_LB_KEYS)
  slimLb.rows = (lb.rows || []).map(row => {
    const out = pick(row, TEAM_ROW_KEYS)
    out.members = (row.members || []).map(m => pick(m, TEAM_MEMBER_KEYS))
    return out
  })
  return { generatedAt: bundle.generatedAt || lb.generatedAt || null, leaderboard: slimLb, recommendations: bundle.recommendations || null }
}

// 只读把历史 dice 报告 markdown 转成带锚点的 HTML（task-76-modes / task-76-purecolor / task-76-dualcore）。
// 说明：所读文件是历史 task-76（v6）短报告；v8 数值以 team-leaderboard/本页为准。锚点保留 task-76-* 兼容历史链接。
export function buildTeamReportHtml(md, options = {}) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const anchorFor = line => {
    if (/^## 3\./.test(line)) return 'task-76-modes'
    if (/^## 4\./.test(line)) return 'task-76-purecolor'
    if (/^## 5\./.test(line)) return 'task-76-dualcore'
    return null
  }
  const out = []
  for (const line of String(md || '').split(/\r?\n/)) {
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    if (h) {
      const lvl = h[1].length
      const id = anchorFor(line)
      out.push(`<h${lvl}${id ? ` id="${id}"` : ''}>${esc(h[2])}</h${lvl}>`)
    } else if (/^\s*$/.test(line)) out.push('')
    else out.push(`<p>${esc(line)}</p>`)
  }
  const back = options.offline ? '<a class="back" href="index.html">← 返回队伍天梯榜</a>' : '<a class="back" href="/?tab=board">← 返回队伍天梯榜</a>'
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>队伍榜 v8 · dice 报告（历史 task-76 锚点）</title><style>body{font:14px/1.7 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;max-width:1080px;margin:24px auto;padding:0 18px;color:#1f2328}p{margin:5px 0;white-space:pre-wrap}h1,h2,h3,h4{margin:18px 0 8px;line-height:1.35}h1{font-size:22px}h2{font-size:19px;border-bottom:1px solid #e3e6ea;padding-bottom:5px}h3{font-size:16px}h4{font-size:14px}a{color:#3b6fe0}.back{display:inline-block;margin:8px 0}</style></head><body>${back}${out.join('\n')}</body></html>`
}
