/**
 * 从 ESM 源 public/dsml.js 生成经典脚本 public/dsml-classic.js。
 *
 * 为什么需要两份：
 *   - 服务端 / Node 测试直接 import 源文件（ESM）；
 *   - 浏览器（尤其 Android WebView 的 file://）不能加载 ES module，
 *     只能加载经典脚本，因此生成同名实现。
 *
 * 生成的经典脚本必须包在 IIFE 里：app.js 是经典脚本，顶层 `const` 与其它
 * 脚本共享全局词法作用域，直接展开会撞名（例如 CHARACTER_TAGS / RULE）。
 *
 * 运行：node dsh-balance-client/tools/build-dsml-classic.mjs
 * 生成文件已提交；修改源文件后必须重跑（test/dsml.test.mjs 会校验是否同步）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.resolve(HERE, '..')
const SOURCE = path.join(CLIENT, 'public', 'dsml.js')
const OUTPUT = path.join(CLIENT, 'public', 'dsml-classic.js')

const source = fs.readFileSync(SOURCE, 'utf8')
const stripped = source
  .split('\n')
  .map(line => line.replace(/^export\s+(?=(const|function|let)\b)/, ''))
  .join('\n')

if (/^\s*export\s/m.test(stripped)) {
  console.error('生成失败：仍残留 export 关键字，请检查源文件。')
  process.exit(1)
}

const classic = [
  '// AUTO-GENERATED from public/dsml.js - do not edit by hand.',
  '// Regenerate: node dsh-balance-client/tools/build-dsml-classic.mjs',
  '(function () {',
  stripped,
  '})()',
  '',
].join('\n')

fs.writeFileSync(OUTPUT, classic, 'utf8')
console.log(`wrote ${OUTPUT} (${classic.length} bytes)`)
