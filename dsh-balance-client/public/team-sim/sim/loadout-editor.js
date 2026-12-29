/* DCCH team-sim · loadout editor (classic script; needs data.js + loadout.js).
 * root.DCCHSimLoadoutEditor.openLoadoutEditor({charId, mode, config, onSave, onClose, notice})
 * Renders into #loadoutModal (must exist). No other module touched.
 */
(function (root) {
  'use strict'
  var DATA = root.DCCHSimData
  var L = root.DCCHSimLoadout
  var VERSION = '1.0.0'
  var SIGNATURE = { basic: '普攻', resonance: '元素共鸣', ultimate: '终结技' }
  var state = null
  var rootEl = null

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] })
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)) }
  function fmtInt(v) { return Math.round(Number(v) || 0).toLocaleString('zh-CN') }
  function pct(v, d) { return (Number(v) * 100).toFixed(d == null ? 1 : d) + '%' }
  function statNum(key, value) {
    var info = DATA.gear.subStats[key] || DATA.gear.mainStats[key]
    if (info && info.kind === 'pct') return pct(value)
    return fmtInt(value)
  }
  function charOf(id) { return DATA.characters[id] }
  function setsList() {
    // 2026-12-27 q3：orphan 套装（卡尔旧「罪业与天平」）已下架 → 不进装备编辑器套装下拉
    return Object.keys(DATA.gearSets).filter(function (id) { return !DATA.gearSets[id]._orphan }).map(function (id) {
      var s = DATA.gearSets[id]
      return { id: id, name: s.name, owner: s.owner || '', tiers: s.tiers || [] }
    })
  }
  function weaponList() {
    return Object.keys(DATA.weapons).map(function (id) { return DATA.weapons[id] }).sort(function (a, b) {
      return (b.rarity - a.rarity) || String(a.name).localeCompare(String(b.name), 'zh-CN')
    })
  }
  function slotInfo(key) { return (DATA.gear.sortedSlots || DATA.gear.slots || []).filter(function (s) { return s.key === key })[0] }

  function explicitConfig(charId, mode, config) {
    var cfg = clone(config || {})
    cfg.mode = mode || cfg.mode
    if (Array.isArray(cfg.gear) && cfg.gear.length === 6) return cfg
    var r = L.buildLoadout(charId, cfg)
    var out = {
      mode: r.mode,
      eidolon: r.eidolon,
      weaponId: r.weaponId || null,
      weaponTier: r.weaponTier != null ? r.weaponTier : (r.weaponId ? 1 : 0),
      skillLevels: clone(r.skillLevels || { basic: 10, resonance: 10, ultimate: 10 }),
      gear: r.gear.pieces.map(function (p) {
        return {
          slot: p.slot,
          setId: p.setId || null,
          mainStat: p.mainStat,
          subStats: p.subStats.map(function (s) { return { key: s.key, hits: Number(s.hits) || 0 } }),
        }
      }),
    }
    return out
  }

  function safeBuild() {
    try { return { ok: true, r: L.buildLoadout(state.charId, state.config) } }
    catch (e) { return { ok: false, error: String(e && e.message || e) } }
  }

  /* ── top-level render ─────────────────────────────────────────── */
  function render(preserveScroll) {
    if (!state || !rootEl) return
    var box = rootEl.querySelector('.lo-scroll')
    var top = preserveScroll && box ? box.scrollTop : 0
    var char = charOf(state.charId)
    var built = safeBuild()
    var gearCheck = validateSaveConfig(state.config)
    var r = built.r || null
    var tab = state.tab || 'basic'
    var body = ''
    if (tab === 'basic') body = renderBasic(char, r)
    else if (tab === 'weapon') body = renderWeapon(char, r)
    else if (tab === 'gear') body = renderGear(char, r)
    var preview = renderPreview(char, r, built.error)
    // 底部状态：保存被拒的提示（state.saveError）优先；否则临时合计≠5 给「还差/超出」摘要；否则通用无效/正常文案。
    var statusBad = !!state.saveError || !built.ok
    var statusText = '改动即时预览；保存后应用'
    if (state.saveError) statusText = state.saveError
    else if (!built.ok) statusText = gearCheck.ok ? ('当前配装无效：' + built.error) : gearCheck.message.replace('无法保存：', '暂不能保存：')
    rootEl.innerHTML = '' +
      '<div class="lo-card" role="dialog" aria-modal="true" aria-label="配装编辑器">' +
      '  <div class="lo-head"><div><div class="eyebrow">LOADOUT · 逐人配装</div><h2 class="lo-title">配装 · ' + esc(char.name) + '</h2><div class="lo-sub">' + esc(r ? r.modeName || r.modeInfo && r.modeInfo.name || r.mode : '') + ' · 角色 Lv80 / 武器&装备默认满级</div></div>' +
      '    <button type="button" class="lo-x" data-lo-act="close" aria-label="关闭配装">×</button></div>' +
      '  <div class="lo-tabs" role="tablist">' +
      '    <button type="button" class="lo-tab' + (tab === 'basic' ? ' active' : '') + '" data-lo-tab="basic">权阶 / 技能等级</button>' +
      '    <button type="button" class="lo-tab' + (tab === 'weapon' ? ' active' : '') + '" data-lo-tab="weapon">武器选择</button>' +
      '    <button type="button" class="lo-tab' + (tab === 'gear' ? ' active' : '') + '" data-lo-tab="gear">装备选择（6 件）</button>' +
      '  </div>' +
      '  <div class="lo-scroll"><div class="lo-grid"><div class="lo-main">' + body + '</div><aside class="lo-side">' + preview + '</aside></div></div>' +
      '  <div class="lo-foot">' +
      '    <div class="lo-status' + (statusBad ? ' bad' : '') + '" id="loStatus" role="' + (statusBad ? 'alert' : 'status') + '" aria-live="polite">' + esc(statusText) + '</div>' +
      '    <div class="lo-foot-actions"><button type="button" class="btn ghost" data-lo-act="defaults">恢复默认配装</button><button type="button" class="btn ghost" data-lo-act="cancel">取消</button><button type="button" class="btn primary" data-lo-act="save">保存配装</button></div>' +
      '  </div>' +
      '</div>'
    if (box) rootEl.querySelector('.lo-scroll').scrollTop = top
  }

  function renderBasic(char, r) {
    var cfg = state.config
    var eid = Number(cfg.eidolon) || 0
    var cap = r && r.skillCaps || L.skillCapsFor(state.charId, eid)
    var lv = cfg.skillLevels || { basic: 10, resonance: 10, ultimate: 10 }
    var eidHtml = (char.eidolons || []).map(function (e) {
      return '<div class="lo-eid-row' + (e.rank <= eid ? ' on' : '') + '"><span class="rank">E' + e.rank + '</span><strong>' + esc(e.name) + '</strong><p>' + esc(e.description) + '</p></div>'
    }).join('')
    var skillsHtml = ['basic', 'resonance', 'ultimate'].map(function (k) {
      var level = Number(lv[k]) || 10
      var max = cap && cap[k] || 10
      var sk = r && r.skills && r.skills[k]
      var coeff = r && r.skillCoeff && r.skillCoeff[k]
      return '<div class="lo-skill-row" data-lo-skill="' + k + '"><div class="lo-skill-name"><span>' + (SIGNATURE[k] || k) + '</span><small>' + esc(sk ? sk.name : '—') + '</small></div>' +
        '<div class="lo-stepper"><button type="button" data-lo-act="skill-" data-k="' + k + '" aria-label="降低等级">−</button><b>' + level + '</b><button type="button" data-lo-act="skill+" data-k="' + k + '" aria-label="提高等级">+</button></div>' +
        '<div class="lo-skill-meta">上限 ' + max + ' · 等级系数 ×' + (coeff != null ? Number(coeff).toFixed(3) : '—') + '</div></div>'
    }).join('')
    return '<section class="lo-sec"><h3>权阶（E0–E6）</h3><div class="lo-seg" role="group">' +
      [0,1,2,3,4,5,6].map(function (n) { return '<button type="button" class="' + (n === eid ? 'active' : '') + '" data-lo-act="eidolon" data-v="' + n + '">E' + n + '</button>' }).join('') +
      '</div><div class="lo-hint">权阶效果全量接入：数值型/条件触发/机制型由 kit 与套装/专武 hook 处理。E3/E5 会把普攻·共鸣·终结技等级上限 +2（' +
      (char.rarity >= 5 ? '5★：10 → 12 → 14' : '4★：10 → 11 → 12') + '）。</div>' +
      '<div class="lo-eid">' + eidHtml + '</div></section>' +
      '<section class="lo-sec"><h3>技能等级（只影响会成长的技能）</h3>' + skillsHtml +
      '<div class="lo-hint">等级成长按 01 §5.2 归一化数组（1 级 = ×1.000，10 级见公式）：普攻/共鸣/终结各自；强化/二段沿用同槽系数。' +
      '<b>天赋、元素绽放、固有技能、叙事技能没有等级</b>（策划案无等级数组 / 用户口径）。E3/E5 只提高三条主槽上限；达到上限后不能再加。</div></section>' +
      '<section class="lo-sec"><h3>标签 / 编队限制</h3><div class="lo-tags">' + (char.tags || []).map(function (t) { return '<span class="lo-tag">' + esc(t) + '</span>' }).join('') + '</div>' +
      (char.id === 'char-vera' || (r && r.teamLimit === 2) ? '<div class="lo-warn">孤胆英雄：有薇拉·约克在场的队伍最多编入 <b>2 人</b>（编队时强制）。</div>' : '') +
      '<div class="lo-hint">团结一致：在场且队伍编满 4 人时，全队全属性伤害 +10%。异常特攻：对「异常」类敌人全队最终伤害 +10%。其余标签为描述性，无独立数值。</div></section>'
  }

  function renderWeapon(char, r) {
    var cfg = state.config
    var wid = cfg.weaponId || ''
    var w = wid ? DATA.weapons[wid] : null
    var tier = Math.max(1, Math.min(5, Number(cfg.weaponTier) || 1))
    var options = '<option value="">（不装备武器 · 空槽）</option>' + weaponList().map(function (x) {
      return '<option value="' + x.id + '"' + (x.id === wid ? ' selected' : '') + '>' + esc(x.name) + ' · ' + x.rarity + '★ ' + esc(x.weaponTypeName || x.weaponType) + (x.owner ? ' · 专武' : ' · 通用') + '</option>'
    }).join('')
    var wHtml = ''
    if (w) {
      var matched = w.weaponType === char.weaponType
      var tiers = (w.effect && w.effect.tiers || []).slice().sort(function (a, b) { return a.rank - b.rank })
      var activeTierDesc = tiers.filter(function (t) { return t.rank === tier })[0]
      wHtml = '<div class="lo-weapon-card">' +
        '<div class="lo-weapon-name">' + esc(w.name) + ' <span class="rarity">' + w.rarity + '★</span> <span class="type">' + esc(w.weaponTypeName || w.weaponType) + '</span>' + (w.isSignature ? '<span class="badge">专武</span>' : (w.rarity < 5 ? '<span class="badge gray">通用</span>' : '<span class="badge gray">他人专武</span>')) + '</div>' +
        '<div class="lo-wstat"><span>主属性 <b>' + esc(w.mainStat && (w.mainStat.note || w.mainStat.kind + ' ' + w.mainStat.value)) + '</b></span>' + (w.subStat ? '<span>副属性 <b>' + esc(w.subStat.note || (w.subStat.kind + ' ' + w.subStat.value)) + '</b></span>' : '<span class="lo-muted">无副属性（4★及以下）</span>') + '</div>' +
        '<div class="lo-wmatch ' + (matched ? 'ok' : 'bad') + '">' + (matched ? '✓ 类型契合：特效生效' : '✗ 类型不契合：特效不生效（主/副属性仍生效）') + '</div>' +
        (w.rarity >= 4 && w.effect ? '<div class="lo-weffect"><div class="lo-weffect-head"><span>武器特效 · 覆写 ' + tier + ' 阶</span><span class="lo-tier-btns">' + [1,2,3,4,5].map(function (n) { return '<button type="button" class="' + (n === tier ? 'active' : '') + '" data-lo-act="wtier" data-v="' + n + '">' + n + '</button>' }).join('') + '</span></div>' +
          '<p class="lo-eff-desc">' + esc(w.effect.description || '') + '</p>' +
          '<p class="lo-eff-now">当前第 ' + tier + ' 阶：<b>' + esc(activeTierDesc ? activeTierDesc.description : '—') + '</b></p>' +
          '<details class="lo-tiers"><summary>各阶效果</summary>' + tiers.map(function (t) { return '<div class="' + (t.rank === tier ? 'on' : '') + '"><b>覆写 ' + t.rank + ' 阶</b>：' + esc(t.description) + '</div>' }).join('') + '</details></div>' : '<div class="lo-hint">' + (w.rarity === 3 ? '3★ 通用武器没有特效与副属性，仅主属性生效。' : '4★ 没有副属性。') + '</div>') +
        '</div>'
    } else {
      wHtml = '<div class="lo-hint">未装备武器：主/副属性与特效均不生效（0+0「仅本体」）。</div>'
    }
    return '<section class="lo-sec"><h3>选择武器（17 把：13 专武 + 4 通用）</h3>' +
      '<label class="lo-field"><span>武器</span><select data-lo-change="weapon">' + options + '</select></label>' +
      '<div class="lo-hint">任何角色均可装任意武器；主属性/副属性永远生效；<b>特效只在该角色 weaponType 与武器类型契合时生效</b>（类型不契合只丢特效）。换用他人专武不会改变角色自身技能组。</div>' +
      wHtml + '</section>'
  }

  function gearValueText(key, hits) {
    try { var v = L.substatValue(key, hits); return statNum(key, v.value) } catch (e) { return '—' }
  }

  function renderGear(char, r) {
    var cfg = state.config
    var pieces = cfg.gear
    var sets = setsList()
    var subKeys = Object.keys(DATA.gear.subStats)
    var html = '<section class="lo-sec"><div class="lo-gear-head"><h3>6 件装备（满级 +15）</h3><div class="lo-presets">' +
      '<button type="button" class="btn tiny ghost" data-lo-act="gear-preset" data-v="own">专属 4+2</button>' +
      '<button type="button" class="btn tiny ghost" data-lo-act="gear-preset" data-v="222">2+2+2 散套</button>' +
      '<button type="button" class="btn tiny ghost" data-lo-act="gear-preset" data-v="loose">全散件</button></div></div>' +
      '<div class="lo-hint">前 4 件为四件套槽、后 2 件为两件套槽；每件都能单独选套装/主属性，所以天然支持 4+2、<b>2+2+2（三套各 2 件 → 三个二件套效果）</b>与散件。含 4 件同套才触发四件套；2 件同套触发二件套。<br>副词条：初始 4 条各 1 次（+3 补第 4 条），5 次强化命中可自由分配；数值 = min(上限, 满级/5 ×(1+命中))。<b>编辑时</b>每条命中可独立 0–5（4 条不重复；合计可暂时不足/超出 5 次，0–20 均可）；<b>保存时</b>校验 6 件每件合计恰好 5 次，不满足会提示并拒绝保存。</div>'
    if (r && r.setEffects && r.setEffects.length) {
      html += '<div class="lo-set-summary">' + r.setEffects.map(function (se) {
        return '<div class="lo-set-line' + (se.pieces === 4 ? ' four' : '') + '"><b>' + esc(se.setName) + ' ×' + se.pieces + '</b> → ' + (se.pieces === 4 ? '4 件套' : (se.pieces === 2 ? '2 件套' : se.pieces + ' 件')) + ' · ' + esc(se.description) + '</div>'
      }).join('') + '</div>'
    }
    pieces.forEach(function (p, pi) {
      var si = slotInfo(p.slot)
      var mains = L.allowedMainStats(p.slot) || (si && si.mainStats) || []
      var setOpts = '<option value="">散件</option>' + sets.map(function (s) { return '<option value="' + s.id + '"' + ((p.setId || '') === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>' }).join('')
      var mainOpts = mains.map(function (k) { var m = DATA.gear.mainStats[k]; return '<option value="' + k + '"' + (p.mainStat === k ? ' selected' : '') + '>' + esc(m ? m.name : k) + '（' + statNum(k, m.max15) + '）</option>' }).join('')
      var subRows = p.subStats.map(function (s, j) {
        var opts = subKeys.map(function (k) { var m = DATA.gear.subStats[k]; return '<option value="' + k + '"' + (s.key === k ? ' selected' : '') + '>' + esc(m ? m.name : k) + '</option>' }).join('')
        return '<div class="lo-subrow"><select data-lo-change="subkey" data-slot="' + pi + '" data-j="' + j + '">' + opts + '</select>' +
          '<span class="lo-subval">' + gearValueText(s.key, s.hits) + '</span>' +
          '<span class="lo-hits"><button type="button" data-lo-act="hits-" data-slot="' + pi + '" data-j="' + j + '" aria-label="减少命中">−</button><b>' + s.hits + '</b><button type="button" data-lo-act="hits+" data-slot="' + pi + '" data-j="' + j + '" aria-label="增加命中">+</button></span></div>'
      }).join('')
      var activeCount = r && r.setCounts ? (r.setCounts.filter(function (x) { return x.setId === p.setId })[0] || {}).count || 0 : 0
      html += '<div class="lo-gear-card">' +
        '<div class="lo-gear-top"><span class="lo-final-slot">' + (si ? (si.order || (pi + 1)) : (pi + 1)) + ' · ' + esc(si ? si.name : p.slot) + '</span>' + (p.setId ? '<span class="lo-active-set">' + esc(DATA.gearSets[p.setId] ? DATA.gearSets[p.setId].name : p.setId) + ' ×' + activeCount + '</span>' : '<span class="lo-muted">散件</span>') + '</div>' +
        '<div class="lo-gear-row"><label><span>套装</span><select data-lo-change="set" data-slot="' + pi + '">' + setOpts + '</select></label><label><span>主属性</span><select data-lo-change="main" data-slot="' + pi + '">' + mainOpts + '</select></label></div>' +
        '<div class="lo-subs">' + subRows + '</div></div>'
    })
    html += '</section>'
    return html
  }

  function renderPreview(char, r, err) {
    if (!r) return '<div class="lo-prev-empty">配装无效<br><small>' + esc(err || '') + '</small></div>'
    var s = r.stats || {}
    var db = s.dmgBonus || {}
    function row(k, v) { return '<div class="lo-pr"><span>' + k + '</span><b>' + v + '</b></div>' }
    var setsHtml = (r.setEffects || []).map(function (se) { return '<div class="lo-pr set"><span>' + esc(se.setName) + ' ' + se.pieces + '件</span><b>' + (se.pieces === 4 ? '2p+4p' : '2p') + '</b></div>' }).join('')
    var tags = (r.tagEffects && r.tagEffects.tags || []).join(' / ')
    return '<div class="lo-prev"><div class="eyebrow">实时预览</div><h3>' + esc(r.name) + ' · Lv80</h3>' +
      '<div class="lo-pr-title">面板</div>' +
      row('生命', fmtInt(s.hp)) + row('攻击', fmtInt(s.atk)) + row('防御', fmtInt(s.def)) + row('速度', Number(s.speed).toFixed(1)) +
      row('暴击率', pct(s.critRate)) + row('暴击伤害', pct(s.critDmg)) + row('能量恢复', pct(s.energyRegen)) +
      '<div class="lo-pr-title">增伤 / 异常</div>' +
      row('全属性增伤', pct(db.all || 0)) + row('本属性增伤', pct(db[r.element] || 0)) + row('伤害加深', pct(s.dmgAmp || 0)) +
      row('异常积蓄效率', pct(s.anomalyBuildUp || 0)) + row('效果命中', pct(s.effectHit || 0)) + row('效果抵抗', pct(s.effectRes || 0)) +
      row('治疗加成', pct(s.healBonus || 0)) + row('护盾强度', pct(s.shieldBonus || 0)) +
      '<div class="lo-pr-title">生效套装</div>' + (setsHtml || '<div class="lo-pr muted">无（散件）</div>') +
      '<div class="lo-pr-title">标签 / 限制</div><div class="lo-pr muted">' + esc(tags || '—') + (r.teamLimit ? ' · 队伍上限 ' + r.teamLimit + ' 人' : '') + '</div>' +
      (r.warnings && r.warnings.length ? '<div class="lo-warn">' + r.warnings.map(esc).join('<br>') + '</div>' : '') +
      '<div class="lo-hint">面板口径：角色 Lv80（base×1.01^79）· 武器 Lv80 · 装备 +15 · 突破加成按数据表；与 02 §7 旧锚点不完全相等（M7 装备表后数值更高），以 gear/growth 实表为准。</div>' +
      '</div>'
  }

  /* ── state mutation & events ─────────────────────────────────── */
  function normalizeAfterEdit() {
    // clamp skill levels to caps
    var eid = Number(state.config.eidolon) || 0
    var caps = L.skillCapsFor(state.charId, eid)
    ;['basic','resonance','ultimate'].forEach(function (k) {
      var v = Number(state.config.skillLevels[k]) || 1
      state.config.skillLevels[k] = Math.max(1, Math.min(caps[k] || 10, v))
    })
    if (!state.config.weaponId) state.config.weaponTier = 1
  }

  function setGearPiece(pi, patch) {
    state.config.gear[pi] = Object.assign({}, state.config.gear[pi], patch)
  }

  // 2026-12-28 task-19：只改当前这一条副词条的命中（0..5），绝不从其它副词条挪用/补入。
  // 编辑期间每件 4 条各自 0..5，合计可暂时 ≠5；保存时由 validateSaveConfig 校验合计=5。
  function adjustHit(pi, j, delta) {
    var gear = state && state.config && state.config.gear
    var piece = gear && gear[pi]
    var sub = piece && piece.subStats && piece.subStats[j]
    if (!sub) return
    var cur = Number(sub.hits) || 0
    var next = cur
    if (delta > 0) next = Math.min(5, cur + 1)
    else if (delta < 0) next = Math.max(0, cur - 1)
    sub.hits = next
  }

  function pieceLabel(pi, p) {
    var si = slotInfo(p && p.slot)
    return '第 ' + (pi + 1) + ' 件装备（' + (si ? si.name : (p && p.slot) || '未知槽位') + '）'
  }

  // 编辑器保存前校验（只校验装备副词条；严格程度 = loadout.js 的 validatePieceHits 或更细）：
  // 6 件 × 4 条：key 合法且不重复、hits 为 0..5 整数、每件合计恰好 5。
  // 返回 { ok, message }；message 为中文可操作提示（第几件/槽位名/当前合计/还差或超出几次）。
  function validateSaveConfig(cfg) {
    var gear = cfg && cfg.gear
    if (!Array.isArray(gear) || gear.length !== 6) {
      return { ok: false, message: '无法保存：配装需为 6 件装备（当前 ' + (Array.isArray(gear) ? gear.length : 0) + ' 件）' }
    }
    var probs = []
    for (var i = 0; i < 6; i++) {
      var p = gear[i] || {}
      var label = pieceLabel(i, p)
      var subs = p.subStats
      if (!Array.isArray(subs) || subs.length !== 4) {
        probs.push(label + '副词条必须正好 4 条（当前 ' + (Array.isArray(subs) ? subs.length : 0) + ' 条）')
        continue
      }
      var seen = {}
      var bad = false
      var total = 0
      for (var j = 0; j < 4; j++) {
        var s = subs[j] || {}
        var key = s.key
        var def = key ? DATA.gear.subStats[key] : null
        var name = def ? (def.name || key) : (key || '（空）')
        if (!def) { probs.push(label + '第 ' + (j + 1) + ' 条副词条「' + name + '」不是合法词条'); bad = true; continue }
        if (seen[key]) { probs.push(label + '副词条「' + name + '」重复'); bad = true }
        seen[key] = true
        var h = Number(s.hits)
        if (!isFinite(h) || Math.floor(h) !== h) {
          probs.push(label + '「' + name + '」命中须为 0–5 的整数（当前 ' + s.hits + '）'); bad = true; continue
        }
        if (h < 0 || h > 5) { probs.push(label + '「' + name + '」命中须在 0–5 之间（当前 ' + h + '）'); bad = true }
        total += h
      }
      if (bad) continue
      if (total !== 5) {
        probs.push(label + '副词条合计 ' + total + ' 次，' + (total < 5 ? '还差 ' + (5 - total) + ' 次' : '超出 ' + (total - 5) + ' 次'))
      }
    }
    if (probs.length) {
      return { ok: false, message: '无法保存：' + probs.join('；') + '。每件装备 4 条副词条合计须恰好 5 次；请调整后再保存（可继续编辑）。' }
    }
    return { ok: true }
  }

  function applyGearPreset(kind) {
    var char = charOf(state.charId)
    // 2026-12-27 q3：orphan（卡尔旧专属）不算「专属」；无专属角色的「专属 4+2」按散件处理
    var own = char.gearSet && DATA.gearSets[char.gearSet] && !DATA.gearSets[char.gearSet]._orphan ? char.gearSet : null
    var ids = Object.keys(DATA.gearSets).filter(function (x) { return x !== own && !DATA.gearSets[x]._orphan })
    state.config.gear.forEach(function (p, i) {
      if (kind === 'own') p.setId = own
      else if (kind === 'loose') p.setId = null
      else if (kind === '222') {
        var pick = i < 2 ? own : i < 4 ? ids[0] : ids[1]
        p.setId = pick || null
      }
    })
  }

  function handleClick(ev) {
    var tb = ev.target.closest('[data-lo-tab]')
    // 切 tab 不保留滚动（回顶）；同 tab 的编辑一律 render(true) 保持当前滚动位置。
    if (tb) { state.saveError = null; state.tab = tb.dataset.loTab; render(); return }
    var b = ev.target.closest('[data-lo-act]'); if (!b) return
    var act = b.dataset.loAct
    if (act === 'close' || act === 'cancel') { close(true); return }
    if (act === 'save') {
      // 2026-12-28 task-19：先做编辑器侧装备副词条校验（6 件 × 4 条、不重复、0..5 整数、每件合计=5）。
      // 不满足 → 保留弹窗、把原因显示在底部状态（role=alert）、允许继续编辑；不静默 return。
      var check = validateSaveConfig(state.config)
      if (!check.ok) { state.saveError = check.message; render(true); return }
      var built = safeBuild()
      if (!built.ok) { state.saveError = '当前配装无效，无法保存：' + built.error; render(true); return }
      var saved = clone(state.config); var cb = state.onSave
      state.onSave = null; close(false)
      if (cb) cb(saved)
      return
    }
    if (act === 'defaults') {
      var ch = charOf(state.charId)
      state.saveError = null
      state.config = explicitConfig(state.charId, state.mode, { eidolon: 0, weaponTier: 1, skillLevels: 10, gear: 'default' })
      if (ch.id === 'char-vera') { /* default eidolon 0 etc */ }
      render(true); return
    }
    if (act === 'eidolon') { state.saveError = null; state.config.eidolon = Number(b.dataset.v) || 0; normalizeAfterEdit(); render(true); return }
    if (act === 'skill+' || act === 'skill-') {
      var k = b.dataset.k; var caps = L.skillCapsFor(state.charId, Number(state.config.eidolon) || 0)
      var v = Number(state.config.skillLevels[k]) || 1
      v += act === 'skill+' ? 1 : -1
      state.saveError = null
      state.config.skillLevels[k] = Math.max(1, Math.min(caps[k] || 10, v)); render(true); return
    }
    if (act === 'wtier') { state.saveError = null; state.config.weaponTier = Math.max(1, Math.min(5, Number(b.dataset.v) || 1)); render(true); return }
    if (act === 'hits+' || act === 'hits-') {
      state.saveError = null
      adjustHit(Number(b.dataset.slot), Number(b.dataset.j), act === 'hits+' ? 1 : -1); render(true); return
    }
    if (act === 'gear-preset') { state.saveError = null; applyGearPreset(b.dataset.v); render(true); return }
  }

  function handleChange(ev) {
    var el = ev.target; if (!el || !el.dataset) return
    var kind = el.dataset.loChange
    if (kind === 'weapon') {
      state.saveError = null
      state.config.weaponId = el.value || null
      if (state.config.weaponId) state.config.weaponTier = Math.max(1, Number(state.config.weaponTier) || 1)
      else state.config.weaponTier = 1
      render(true); return
    }
    if (kind === 'set') { state.saveError = null; setGearPiece(Number(el.dataset.slot), { setId: el.value || null }); render(true); return }
    if (kind === 'main') { state.saveError = null; setGearPiece(Number(el.dataset.slot), { mainStat: el.value }); render(true); return }
    if (kind === 'subkey') {
      var pi = Number(el.dataset.slot), j = Number(el.dataset.j)
      var subs = state.config.gear[pi].subStats
      var old = subs[j].key, neu = el.value
      if (old === neu) return
      state.saveError = null
      var dup = -1
      for (var i = 0; i < 4; i++) if (i !== j && subs[i].key === neu) { dup = i; break }
      if (dup >= 0) subs[dup].key = old
      subs[j].key = neu
      render(true); return
    }
  }

  function handleKey(ev) {
    if (ev.key === 'Escape' && state) { ev.preventDefault(); close(true) }
  }

  function close(cancelled) {
    if (!state) return
    if (rootEl) rootEl.hidden = true
    var cb = state.onClose; var was = state; state = null
    if (cancelled && cb) cb()
  }

  function openLoadoutEditor(opts) {
    if (!DATA || !L) throw new Error('loadout/data 未加载')
    rootEl = rootEl || document.getElementById('loadoutModal')
    if (!rootEl) throw new Error('#loadoutModal 不存在')
    var char = charOf(opts.charId); if (!char) throw new Error('unknown character ' + opts.charId)
    var mode = opts.mode || char.defaultMode || char.modeIds && char.modeIds[0] || 'default'
    state = {
      charId: opts.charId, mode: mode, tab: ['basic', 'weapon', 'gear'].indexOf(opts.tab) >= 0 ? opts.tab : 'basic',
      config: explicitConfig(opts.charId, mode, opts.config || {}),
      onSave: opts.onSave || null, onClose: opts.onClose || null, saveError: null,
    }
    normalizeAfterEdit()
    rootEl.hidden = false
    rootEl.onclick = function (ev) {
      if (ev.target === rootEl) { close(true); return }
      handleClick(ev)
    }
    rootEl.onchange = handleChange
    document.removeEventListener('keydown', handleKey)
    document.addEventListener('keydown', handleKey)
    render()
  }

  root.DCCHSimLoadoutEditor = {
    VERSION: VERSION,
    openLoadoutEditor: openLoadoutEditor,
    closeLoadoutEditor: function () { close(true) },
    // reusable for tests / app
    explicitConfig: explicitConfig,
    validateSaveConfig: validateSaveConfig,
    formatStat: statNum,
    _state: function () { return state },
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
