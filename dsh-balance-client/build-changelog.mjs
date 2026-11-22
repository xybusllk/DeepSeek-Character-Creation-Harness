import fs from 'node:fs'
import vm from 'node:vm'

const src = fs.readFileSync('public/changelog.js', 'utf8')
const sandbox = { window: {} }
vm.runInNewContext(src, sandbox)
const log = sandbox.window.WO_CHANGELOG
const lines = ['# 更新日志', '', `当前评估台版本：**${log.appVersion}**`, '', `> ${log.versioning}`, '']
if (log.lost) {
  lines.push(`> ⚠️ ${log.lost}`, '')
}
for (const entry of log.entries) {
  lines.push(`## ${entry.version} · ${entry.title}`, '', `日期：${entry.date}`, '')
  for (const item of entry.items || []) lines.push(`- ${item}`)
  lines.push('')
}
fs.writeFileSync('CHANGELOG.md', lines.join('\n'), 'utf8')
console.log('wrote CHANGELOG.md')
