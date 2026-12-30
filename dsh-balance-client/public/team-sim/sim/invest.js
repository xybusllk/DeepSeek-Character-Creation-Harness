/* DCCH team-sim · 金数档（task-56）
 *
 * 8 档 = 0+0 / 0+1 / 1+0 / 1+1 / 2+1 / 4+1 / 6+1 / 6+5
 *   i（前）= 权阶 E0–E6；j（后）= 专武覆写 0–5 阶；0+0 = 空武器、仅本体。
 *   j=0 → 空武器；j>=1 → 专武覆写 j 阶（weaponTier=j）。
 *
 * 这是 team-sim 的纯函数小工具：UI、逐人档解析、后续队伍榜/推荐可共用；
 * 不依赖 DOM，不读 data；可单独在 node 下 import。
 */
(function (root) {
  'use strict'
  var TIERS = ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5']
  function isTier(value) { return TIERS.indexOf(String(value)) >= 0 }
  function normalizeTier(value, fallback) {
    var v = String(value == null ? '' : value).trim()
    return isTier(v) ? v : (fallback == null ? '0+1' : fallback)
  }
  /** 档位 → 数值：{label,eidolon,weaponRank,weaponTier,hasWeapon}；非法返回 null */
  function parseTier(value) {
    if (!isTier(value)) return null
    var bits = String(value).split('+')
    var ei = Math.max(0, Math.min(6, Number(bits[0]) || 0))
    var wj = Math.max(0, Math.min(5, Number(bits[1]) || 0))
    return { label: String(value), eidolon: ei, weaponRank: wj, weaponTier: wj >= 1 ? wj : 1, hasWeapon: wj > 0 }
  }
  /** 由 config（eidolon / weaponId / weaponTier）反推档位标签；不在 8 档里返回「自定义」 */
  function tierForConfig(cfg) {
    if (!cfg) return ''
    var ei = Math.max(0, Math.min(6, Number(cfg.eidolon) || 0))
    var wj = cfg.weaponId ? Math.max(1, Math.min(5, Number(cfg.weaponTier) || 1)) : 0
    var label = ei + '+' + wj
    return isTier(label) ? label : '自定义'
  }
  root.DCCHSimInvest = { TIERS: TIERS, isTier: isTier, normalizeTier: normalizeTier, parseTier: parseTier, tierForConfig: tierForConfig }
})(typeof globalThis !== 'undefined' ? globalThis : this)
