/* task-76 · 队伍模拟战 · 真战斗模拟 v4
 * 数据：sim/data.js → loadout.js → engine.js + kits/group-*.js → workspace.js / adapter.js / loadout-editor.js
 * 本文件只做 UI 控制器：配置页、逐人配装、创作工作区临时角色、引擎行动/目标/动画、伤害来源结算。
 * 规则真源：策划案/01 战斗系统设定；数值/配装：02 + M7 gear 表 + sim/loadout.js。
 */
(() => {
  'use strict';

  const DATA = window.DCCHSimData;
  const LOAD = window.DCCHSimLoadout;
  const SIM = window.DCCHSim;
  const ADP = window.DCCHSimAdapter;
  const WS = window.DCCHWorkspace;
  const EDIT = window.DCCHSimLoadoutEditor;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const ROLE_LABEL = { dps: '主C', sub_dps: '副C', support: '辅助', healer: '生存/治疗' };
  // 8 个金数档（task-56）：0+0 / 0+1 / 1+0 / 1+1 / 2+1 / 4+1 / 6+1 / 6+5。
  // 全员同档快捷（设置行）与逐人档（配装区 each select）共用这一张表。
  const INVEST = window.DCCHSimInvest || null;
  const INVEST_TIERS = INVEST ? INVEST.TIERS : ['0+0', '0+1', '1+0', '1+1', '2+1', '4+1', '6+1', '6+5'];
  const ELEMENT_LABEL = { wind: '风', fire: '火', ice: '冰', lightning: '雷', physical: '物理', resonance: '共振', liye: '离谒', aria: '咏叹' };
  const ELEMENT_COLOR = { wind: '#58D6C0', fire: '#FF6A2B', ice: '#7FD6F2', lightning: '#B98BFF', physical: '#C9CDD4', resonance: '#E255A8', liye: '#C41E2E', aria: '#FF4D9A' };
  const MARKS = { 'char-alice': '丽', 'char-belrand': '贝', 'char-hoshimi-aino': '乃', 'char-karni': '卡', 'char-lin-jingyuan': '林', 'char-qianyu-jingxing': '镜', 'char-qianyu-xingyao': '遥', 'char-rolanda': '罗', 'char-shouyueren': '守', 'char-valeria': '瓦', 'char-vera': '薇', 'char-xingyao-darknight': '暗', 'char-xingyao-star-oath': '群', 'char-lorenza-venn': '洛', 'char-shuang-xu': '霜', 'char-wei-nuan': '暖', 'char-k': 'K', 'char-shen-yan': '砚', 'char-lu-yanhui': '陆' };
  const MODE_SHORT = { physical: '征战', lightning: '肃清', windsurge: '风涌', winderosion: '风蚀' };
  const PORTRAIT_BASE = window.TEAM_SIM_PORTRAIT_BASE || 'portraits/';
  const SAMPLE_TEAM_IDS = ['char-alice', 'char-xingyao-star-oath', 'char-qianyu-jingxing', 'char-rolanda'];
  const ANOMALY_LABEL = { wind: '风蚀', fire: '可燃', lightning: '引雷', physical: '脆弱', ice: '冻结', resonance: '复伤', liye: '离谒', aria: '咏叹' };
  const ANOMALY_COLOR = { wind: '#2f9e44', fire: '#e8590c', lightning: '#7048e8', physical: '#868e96', ice: '#1c7ed6', resonance: '#c2255c', liye: '#c92a2a', aria: '#d6336c' };
  const BANNER_LABEL = { basic: '普攻', resonance: '元素共鸣', ultimate: '终结技', bloom: '元素绽放', talent: '天赋', inherent: '固有', follow_up: '追加攻击', counter: '反击', additional: '附加伤害' };
  const ROBOT_SVG = `<svg class="robot" viewBox="0 0 130 150" aria-hidden="true"><defs><linearGradient id="rb-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c8d3e1"/><stop offset="1" stop-color="#8f9eb0"/></linearGradient></defs><rect x="27" y="13" width="76" height="69" rx="15" fill="url(#rb-g)" stroke="#4d5b6d" stroke-width="2.5"/><rect x="39" y="28" width="52" height="34" rx="8" fill="#1e293b"/><circle cx="55" cy="45" r="7" fill="#5eead4"/><circle cx="77" cy="45" r="7" fill="#5eead4"/><path d="M56 71h18" stroke="#334155" stroke-width="3" stroke-linecap="round"/><rect x="44" y="88" width="42" height="47" rx="11" fill="url(#rb-g)" stroke="#4d5b6d" stroke-width="2.5"/><rect x="20" y="93" width="18" height="38" rx="9" fill="#aab6c5" stroke="#4d5b6d" stroke-width="2.5"/><rect x="92" y="93" width="18" height="38" rx="9" fill="#aab6c5" stroke="#4d5b6d" stroke-width="2.5"/><circle cx="65" cy="108" r="8" fill="#f97316"/><rect x="52" y="136" width="8" height="11" rx="3" fill="#64748b"/><rect x="70" y="136" width="8" height="11" rx="3" fill="#64748b"/><path d="M25 22 16 10M105 22l9-12" stroke="#4d5b6d" stroke-width="3" stroke-linecap="round"/></svg>`;

  const state = {
    view: 'setup',
    filter: 'all',
    team: [null, null, null, null],
    activeSlot: null,
    targetCount: 5,
    startEnergy: 'full',
    invest: '0+1',
    enemySlots: ['', '', '', '', ''], // 5 个敌人位置：'' = 木桩（默认），否则为已有敌人 id
    modeChoice: {},
    roster: [],
    ws: null,
    wsSources: null,
    wsLoading: false,
    wsModalOpen: false,
    wsCandidates: [],
    pendingCandidate: null,
    pendingPreview: null,
    dummyAttack: false,
    dummyFinite: false,
    dummyShield: false,
    // battle
    battle: null,
    battleInfo: null,
    snap: null,
    awaiting: null,
    actions: { basic: null, resonance: null },
    ultOptions: {},
    targetInfo: null,
    ultPhase: null,
    ultPrep: null,
    selectedSkill: 'basic',
    enemyTargetId: '',
    allyTargetId: '',
    eventPos: 0,
    logShown: 0,
    healByActor: {},
    shieldByActor: {},
    turnByActor: {},
    pendingFloats: [],
    ultTimers: [],
    bannerTimer: 0,
    demoQuiet: false,
    demoRunning: false,
    startedAt: 0,
  };
  let toastTimer = 0;

  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('zh-CN'); }
  function pct(v, d = 1) { return (Number(v) * 100).toFixed(d) + '%'; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch { return v; } }
  function portraitSrc(id) { return `${PORTRAIT_BASE}${id}.png`; }
  function charRaw(id) { return DATA.characters[id] || null; }
  function rosterEntry(id) { return state.roster.find(e => e.id === id) || null; }
  function buildSafe(entry) {
    try { return { ok: true, r: LOAD.buildLoadout(entry.id, Object.assign({}, entry.config || {}, entry.mode ? { mode: entry.mode } : {})) }; }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function defaultConfigFor(id) {
    return { eidolon: 0, weaponTier: 1, skillLevels: { basic: 10, resonance: 10, ultimate: 10 }, gear: 'default' };
  }
  function modeListFor(entry) {
    const raw = entry && entry.character || charRaw(entry && entry.id);
    if (!raw) return [];
    const ids = Array.isArray(raw.modeIds) ? raw.modeIds : [];
    if (ids.length <= 1) return [];
    return ids.map(id => {
      const md = raw.modeDetails && raw.modeDetails[id] || {};
      return { id, label: md.name || id, short: MODE_SHORT[id] || String(md.name || id).split('·').pop().trim() || id, element: md.element || raw.element };
    });
  }
  function memberMeta(entry) {
    if (!entry) return null;
    const raw = entry.character || charRaw(entry.id) || {};
    const path = entry.path || raw.path || 'dps';
    return {
      id: entry.id, name: entry.name || raw.name || entry.id, raw,
      path, roleLabel: ROLE_LABEL[path] || path,
      element: entry.element || raw.element || 'physical',
      elementLabel: ELEMENT_LABEL[entry.element || raw.element] || (entry.element || raw.element || ''),
      rarity: entry.rarity || raw.rarity || 5,
      mark: MARKS[entry.id] || String(entry.name || raw.name || '?').slice(0, 1),
      isCustom: Boolean(entry.isCustom), override: Boolean(entry.override), temp: Boolean(entry.temp),
      teamLimit: entry.teamLimit || raw.teamLimit || 0,
      tags: entry.tags || raw.tags || [],
      modes: modeListFor(entry),
    };
  }
  function resolveMember(i) {
    const pick = state.team[i];
    if (!pick) return null;
    const entry = rosterEntry(pick.id);
    if (!entry) return null;
    const meta = memberMeta(entry);
    const modeId = (meta.modes.find(m => m.id === pick.mode) || meta.modes[0] || {}).id || '';
    const modeInfo = meta.modes.find(m => m.id === modeId) || null;
    if (modeInfo && modeInfo.element) { meta.element = modeInfo.element; meta.elementLabel = ELEMENT_LABEL[modeInfo.element] || modeInfo.element; }
    return Object.assign({}, meta, { slot: i + 1, entry, pick, modeId, modeInfo, modeLabel: modeInfo ? modeInfo.label : '', config: pick.config || null });
  }
  function activeMembers() { return [0, 1, 2, 3].map(resolveMember).filter(Boolean); }
  function configOf(member) { return member && member.config ? member.config : defaultConfigFor(member && member.id); }
  function summaryFor(member) {
    if (!member) return '';
    if (member.isCustom) return '自定义 · 近似';
    const r = buildSafe({ id: member.id, mode: member.modeId, config: configOf(member) });
    if (!r.ok) return '配装错误';
    const rr = r.r;
    const lv = rr.skillLevels || {};
    return `E${rr.eidolon} · ${rr.weaponId ? (rr.weaponName || '武器') + ' ' + rr.weaponTier + '阶' : '空武器'} · 技 ${lv.basic}/${lv.resonance}/${lv.ultimate}`;
  }
  function teamIds() { return state.team.map(t => t && t.id).filter(Boolean); }
  function withTeam(next) {
    const rep = state.ws.teamLimitReport(next);
    if (!rep.ok) { toast(rep.message || '队伍人数不符合限制'); return false; }
    state.team = next;
    return true;
  }
  function ensureTeamLimit() { return state.ws.teamLimitReport(state.team); }

  /* ================= 创作工作区（临时角色 / 同名覆盖） ================= */
  function initWorkspace() {
    if (!WS) return;
    state.ws = WS.createWorkspaceSession({
      builtinRoster: Object.values(DATA.characters).map(c => ({
        id: c.id, name: c.name, path: c.path, element: c.element, rarity: c.rarity,
        tags: c.tags || [], teamLimit: c.teamLimit || 0, finalDamageVsShielded: c.finalDamageVsShielded || 0,
      })),
    });
    refreshRoster();
  }
  function refreshRoster() { state.roster = state.ws ? state.ws.roster() : Object.values(DATA.characters).map(c => ({ id: c.id, name: c.name, path: c.path, element: c.element, rarity: c.rarity, tags: c.tags || [] })); }
  async function refreshWsSources() {
    if (!WS) return;
    state.wsLoading = true;
    if (state.wsModalOpen) renderWsModal();
    try { state.wsSources = await WS.collectWorkspaceSources({}); }
    catch (e) { state.wsSources = { ok: false, candidates: [], warnings: [String(e && e.message || e)] }; }
    state.wsLoading = false;
    state.wsCandidates = state.wsSources && state.wsSources.candidates || [];
    if (state.wsModalOpen) renderWsModal();
    renderWsBar();
  }
  function openWsModal() {
    state.wsModalOpen = true;
    const el = $('#wsModal'); if (!el) return;
    el.hidden = false;
    renderWsModal();
    if (!state.wsSources) refreshWsSources();
  }
  function closeWsModal() { state.wsModalOpen = false; const el = $('#wsModal'); if (el) el.hidden = true; state.pendingCandidate = null; state.pendingPreview = null; }
  function renderWsModal() {
    const el = $('#wsModal'); if (!el) return;
    const src = state.wsSources;
    const cands = state.wsCandidates || [];
    let html = `<div class="modal-card ws-card" role="dialog" aria-modal="true" aria-labelledby="wsTitle"><div class="modal-head"><div><div class="eyebrow">Workspace → Team Sim</div><h2 id="wsTitle">从创作工作区临时加入</h2><div class="hint">只读当前表单草稿 / 最近评审快照 / 已保存世界观角色；<b>临时角色仅本会话有效，刷新或重启 DCCH 恢复原样</b>，不写 data / worlds / localStorage。</div></div><button type="button" class="modal-close" data-ws-close aria-label="关闭">×</button></div>`;
    if (state.wsLoading) html += `<div class="ws-empty">正在读取创作工作区…</div>`;
    else if (!src) html += `<div class="ws-empty">尚未读取。 <button type="button" class="btn tiny" data-ws-refresh>读取来源</button></div>`;
    else {
      if (src.warnings && src.warnings.length) html += `<div class="ws-warn">${src.warnings.map(esc).join('<br>')}</div>`;
      if (!cands.length) html += `<div class="ws-empty">未找到可用角色：请先在「创作工作区」填写角色名字与至少 1 个技能，再回来点「刷新来源」。<br><small>Android 离线 / 无父页 bridge 时仅能读取当前草稿。</small></div>`;
      else {
        html += `<div class="ws-cands">` + cands.map((c, i) => {
          const p = c.preview || {};
          const dis = !c.usable;
          return `<div class="ws-cand${dis ? ' disabled' : ''}"><div class="ws-cand-main"><div class="ws-cand-name">${esc(c.name)} ${dis ? '<span class="badge gray">不完整</span>' : ''}</div><div class="ws-cand-meta">${esc(c.label || c.kind)}${c.sublabel ? ' · ' + esc(c.sublabel) : ''}</div><div class="ws-cand-meta">${esc(p.role || '')} · ${esc(p.element || '')} · ${p.skillCount != null ? p.skillCount + ' 个技能' : ''} · ${c.kind === 'saved' ? '已保存角色' : '未保存临时来源'}</div>${dis ? `<div class="ws-cand-issue">${esc((c.issues || []).join('；'))}</div>` : ''}</div><button type="button" class="btn tiny primary" data-ws-add="${i}"${dis ? ' disabled' : ''}>临时加入</button></div>`;
        }).join('') + `</div>`;
      }
      html += `<div class="ws-foot"><span class="hint">${src.savedStatus === 'unsupported' || src.savedStatus === 'worlds-unavailable' || src.savedStatus === 'fetch-failed' ? '离线：已保存角色列表不可用，仅当前草稿。' : ''}</span><button type="button" class="btn ghost" data-ws-refresh>刷新来源</button></div>`;
    }
    html += `<div class="modal-foot"><div class="note">同名角色会在加入时提示：<b>临时覆盖</b>（原位替换、原槽位重绑，可撤销）/ <b>保留原角色</b>（以「名（创作）」别名加入）/ 取消。覆盖后原角色技能与 kit 不参与；自定义技能按 details 解析，带「近似 / 不支持」标记。</div><div class="actions"><button type="button" class="btn" data-ws-close>关闭</button></div></div></div>`;
    el.innerHTML = html;
  }
  function previewCandidate(index) {
    const c = state.wsCandidates[index]; if (!c) return;
    state.pendingCandidate = c;
    let p = null;
    try { p = state.ws.previewAdd(c); } catch (e) { toast('无法加入：' + (e && e.message || e)); return; }
    state.pendingPreview = p;
    if (!p.ok) { toast((p.issues || ['无法加入']).join('；')); return; }
    if (p.requiresChoice) { openConflictModal(c, p); return; }
    applyCandidateAdd(c, undefined);
  }
  function openConflictModal(candidate, preview) {
    state.pendingCandidate = candidate; state.pendingPreview = preview;
    const p = preview.prompt || {};
    const el = $('#wsConflict'); if (!el) return;
    const opts = (p.options || []).filter(o => o.value !== 'cancel');
    el.innerHTML = `<div class="modal-card conflict-card" role="dialog" aria-modal="true" aria-labelledby="conflictTitle"><div class="modal-head"><div><div class="eyebrow">同名角色 · 仅本会话</div><h2 id="conflictTitle">${esc(p.title || ('发现同名角色「' + candidate.name + '」'))}</h2></div><button type="button" class="modal-close" data-ws-close aria-label="关闭">×</button></div><div class="conflict-msg">${esc(p.message || '')}</div><div class="conflict-options">${opts.map(o => `<button type="button" class="conflict-opt${o.value === 'overwrite' ? ' primary' : ''}" data-conflict-choice="${esc(o.value)}"><b>${esc(o.label)}</b><span>${esc(o.hint || '')}</span></button>`).join('')}<button type="button" class="conflict-opt" data-conflict-choice="cancel"><b>取消</b><span>不加入任何角色</span></button></div><div class="modal-foot"><div class="note">临时覆盖/别名只存在内存；刷新页面、重开 DCCH 或重载 iframe 即恢复内置 13 人；不写入 data、世界观角色库或浏览器持久存储。</div></div></div>`;
    el.hidden = false;
  }
  function closeConflictModal() { const el = $('#wsConflict'); if (el) el.hidden = true; }
  function applyCandidateAdd(candidate, choice) {
    let res;
    try { res = state.ws.add(candidate, { choice, team: state.team }); }
    catch (e) { toast('加入失败：' + (e && e.message || e)); return; }
    if (!res || !res.ok) {
      if (res && res.prompt) { openConflictModal(candidate, res); return; }
      toast((res && (res.issues || []) && (res.issues || []).join('；')) || '加入失败'); return;
    }
    let nextTeam = res.team || state.team;
    refreshRoster();
    const newEntry = res.entry || (res.entryId && rosterEntry(res.entryId));
    const newId = newEntry && newEntry.id || (res.entry && res.entry.id);
    const already = newId && nextTeam.some(t => t && t.id === newId);
    if (newId && !already) {
      let slot = state.activeSlot;
      if (slot == null) slot = nextTeam.findIndex(t => !t);
      if (slot >= 0) {
        const mem = memberMeta(rosterEntry(newId));
        nextTeam = nextTeam.slice();
        nextTeam[slot] = { id: newId, mode: '', config: defaultConfigFor(newId), invest: '0+1' };
        if (mem && mem.isCustom) { nextTeam[slot] = { id: newId }; }
        const rep = state.ws.teamLimitReport(nextTeam);
        if (!rep.ok) { toast(rep.message + '（临时角色已加入角色库，尚未入队）'); nextTeam = res.team || state.team; }
      } else toast('队伍已满 4 人：临时角色已加入角色库，先点队员位选中再点角色卡替换');
    }
    state.team = nextTeam;
    syncGlobalInvest();
    if (res.remappedSlots) toast(`已将 ${res.remappedSlots} 个队伍槽位切到临时角色；原角色已临时隐藏，可在角色库上方撤销`);
    if (res.teamLimit && res.teamLimit.ok === false) toast(res.teamLimit.message || '队伍人数不符合限制');
    state.pendingCandidate = null; state.pendingPreview = null;
    closeConflictModal(); closeWsModal();
    refreshRoster(); renderSetup();
    if (!newId) toast('已加入临时角色');
    else if (res.action === 'overwritten' || res.action === 'overwrite') toast(`已临时覆盖同名角色「${candidate.name}」（仅本会话）`);
    else toast(`已临时加入「${(res.entry && res.entry.name) || candidate.name}」`);
  }
  function removeTemp(id) {
    let res;
    try { res = state.ws.removeTemp(id, { team: state.team }); } catch (e) { toast(String(e && e.message || e)); return; }
    if (!res || !res.ok) { toast((res && res.message) || '撤销失败'); return; }
    state.team = (res.team || state.team).slice(0, 4);
    syncGlobalInvest();
    refreshRoster(); renderSetup();
    toast('已撤销临时角色 / 覆盖' + (res.restoredBuiltinIds && res.restoredBuiltinIds.length ? '，原角色已恢复' : ''));
  }
  function resetWorkspace() {
    let res;
    try { res = state.ws.reset({ team: state.team }); } catch (e) { toast(String(e && e.message || e)); return; }
    if (!res || !res.ok) { toast((res && res.message) || '恢复失败'); return; }
    state.team = (res.team || state.team).slice(0, 4);
    syncGlobalInvest();
    refreshRoster(); renderSetup();
    toast('已全部恢复为内置角色；临时状态已清除');
  }
  function renderWsBar() {
    const host = $('#wsBar'); if (!host) return;
    const tempRows = state.roster.filter(e => e.isCustom);
    const candCount = state.wsSources ? (state.wsSources.candidates || []).length : null;
    let html = `<div class="ws-bar-head"><div><b>创作工作区临时角色</b><span class="hint">同名可选临时覆盖 · 仅本会话内存 · 刷新/重启恢复 · ${candCount == null ? '来源未读取' : `当前可加入 ${candCount} 个`}</span></div><button type="button" class="btn tiny primary" data-ws-open>＋ 从创作工作区临时加入…</button></div>`;
    if (tempRows.length) {
      html += `<div class="ws-temp-list"><span class="ws-temp-label">临时生效（${tempRows.length}）</span>` + tempRows.map(e => `<span class="ws-temp-chip${e.override ? ' override' : ''}"><b>${esc(e.name)}</b>${e.override ? '<i>覆盖中</i>' : '<i>临时</i>'}<button type="button" class="ws-undo" data-remove-temp="${esc(e.id)}" title="撤销并恢复">撤销</button></span>`).join('') + `<button type="button" class="btn tiny ghost" data-ws-reset>全部恢复</button></div>`;
    }
    host.innerHTML = html;
  }

  /* ================= 配置页渲染 ================= */
  function renderFilters() { $$('.filter-btn', $('#roleFilters')).forEach(b => b.classList.toggle('active', b.dataset.filter === state.filter)); }
  function renderRoster() {
    const rows = state.roster.filter(r => state.filter === 'all' || r.path === state.filter);
    $('#rosterCount').textContent = state.filter === 'all' ? String(state.roster.length) : `${rows.length} / ${state.roster.length}`;
    $('#rosterGrid').innerHTML = rows.map(entry => {
      const m = memberMeta(entry);
      const pickedEntry = state.team.find(t => t && t.id === entry.id);
      const picked = Boolean(pickedEntry);
      const selMode = (pickedEntry && pickedEntry.mode) || state.modeChoice[entry.id] || (m.modes[0] && m.modes[0].id) || '';
      const modesHtml = m.modes.length ? `<span class="mode-chips" data-mode-for="${esc(entry.id)}"><span class="mode-label">模态</span>${m.modes.map(mm => `<button type="button" class="mode-chip${mm.id === selMode ? ' active' : ''}" data-mode-pick="${esc(entry.id)}" data-mode-id="${esc(mm.id)}" title="${esc(mm.label)}">${esc(mm.short)}</button>`).join('')}</span>` : '';
      const badges = [m.isCustom ? `<span class="mini-badge custom">${m.override ? '覆盖中' : '临时'}</span>` : '', m.modes.length ? '<span class="dual-tag">双模态</span>' : '', m.teamLimit === 2 ? '<span class="mini-badge warn">孤胆 ≤2</span>' : '', m.isCustom ? '<span class="mini-badge approx">近似</span>' : ''].join('');
      return `<div role="button" tabindex="0" class="roster-card${picked ? ' picked' : ''}${m.isCustom ? ' custom' : ''}" data-roster-id="${esc(entry.id)}" aria-pressed="${picked}" title="${esc(m.name)} · ${esc(m.roleLabel)} · ${esc(m.elementLabel)}${m.isCustom ? ' · 创作工作区临时角色（details 近似解析）' : ''}">
        <span class="roster-avatar" aria-hidden="true">${m.isCustom ? '' : `<img src="${portraitSrc(entry.id)}" alt="" loading="lazy" onerror="this.remove()">`}${esc(m.mark)}</span>
        <span class="roster-info"><span class="roster-name">${esc(m.name)} <span class="star">${m.rarity}★</span> ${badges}</span><span class="roster-meta">${esc(m.roleLabel)} · ${esc(m.elementLabel)}${m.override ? ' · 覆盖同名内置' : ''}${picked ? ' · 已上阵' : ''}</span>${modesHtml}</span>
        <span class="roster-pick" aria-hidden="true">${picked ? '✓' : '＋'}</span>
      </div>`;
    }).join('');
  }
  function renderTeamSlots() {
    const members = [0, 1, 2, 3].map(resolveMember);
    const filled = members.filter(Boolean).length;
    const countEl = $('#teamCount'); countEl.textContent = `${filled} / 4`; countEl.classList.toggle('incomplete', filled === 0 || filled < 4);
    $('#teamSlots').innerHTML = members.map((m, i) => {
      const active = state.activeSlot === i;
      if (!m) return `<div class="team-slot empty${active ? ' active' : ''}" data-team-slot="${i}"><span class="slot-badge">${i + 1}</span><span class="team-empty-hint">${active ? '已选中此位 · 点角色库放入 / 替换' : '＋ 从角色库选一名角色'}</span></div>`;
      const modes = m.modes.length ? `<div class="team-modes" title="切换模态"><span class="mode-label">模态</span>${m.modes.map(mm => `<button type="button" class="mode-chip${mm.id === m.modeId ? ' active' : ''}" data-team-mode="${i}" data-mode-id="${esc(mm.id)}" title="${esc(mm.label)}">${esc(mm.short)}</button>`).join('')}</div>` : '';
      const summary = summaryFor(m);
      const loadoutBtns = m.isCustom
        ? `<div class="slot-loadout-row"><span class="slot-loadout-note">自定义角色 · 近似编译（武器/装备来自表单，不可在此编辑）</span></div>`
        : `<div class="slot-loadout-row"><button type="button" class="slot-loadout-btn primary" data-slot-loadout="${i}" data-tab="weapon" title="选择武器：17 把（含他人专武 / 通用），覆写 1–5 阶">武器</button><button type="button" class="slot-loadout-btn" data-slot-loadout="${i}" data-tab="gear" title="选择 6 件装备：逐件套装 / 主属性 / 4 副词条 / 5 次命中">6 件装备</button><button type="button" class="slot-loadout-btn" data-slot-loadout="${i}" data-tab="basic" title="权阶 E0–E6 / 技能等级">权阶·等级</button></div>`;
      return `<div class="team-slot${active ? ' active' : ''}${m.isCustom ? ' custom' : ''}" data-team-slot="${i}">
        <span class="slot-badge">${i + 1}</span>
        <div class="team-avatar" aria-hidden="true">${m.isCustom ? '' : `<img src="${portraitSrc(m.id)}" alt="" loading="lazy" onerror="this.remove()">`}${esc(m.mark)}</div>
        <div class="team-info"><div class="team-name">${esc(m.name)} <span class="mini-badge" title="该角色独立金数档（可在下方配装区修改）">${esc(investOf(m))}</span> ${m.isCustom ? `<span class="mini-badge custom">${m.override ? '覆盖中' : '临时'}</span>` : ''} ${m.teamLimit === 2 ? '<span class="mini-badge warn">孤胆 ≤2</span>' : ''}</div><div class="team-meta">${esc(m.roleLabel)} · ${esc(m.elementLabel)} · ${m.modeInfo ? esc(m.modeInfo.label) : '标准'} · ${esc(summary)}</div>${loadoutBtns}</div>
        ${modes}<button type="button" class="slot-remove" data-remove-slot="${i}" aria-label="移除 ${esc(m.name)}" title="移除">×</button></div>`;
    }).join('');
    const rep = state.ws ? state.ws.teamLimitReport(state.team) : { ok: true };
    const countEl2 = $('#teamCount');
    if (rep && !rep.ok) countEl2.classList.add('bad'); else countEl2.classList.remove('bad');
  }
  function renderLoadoutOverview() {
    const host = $('#loadoutOverview'); if (!host) return;
    const members = [0, 1, 2, 3].map(resolveMember).filter(Boolean);
    const cnt = $('#loadoutCount'); if (cnt) cnt.textContent = `${members.length} 人`;
    if (!members.length) {
      host.innerHTML = '<div class="lo-ov-empty">还没有队员。先在上方「出战队伍」加入角色，再在这里选择每名角色的<b>武器</b>与<b>6 件装备</b>。</div>';
      return;
    }
    host.innerHTML = members.map(m => {
      const i = m.slot - 1;
      if (m.isCustom) {
        return `<div class="lo-ov-row custom"><div class="lo-ov-head"><b>${i + 1} · ${esc(m.name)}</b><span class="mini-badge custom">${m.override ? '覆盖中' : '临时'}</span><span class="lo-ov-note">创作工作区角色 · 近似编译；武器/装备取自表单，不可在此编辑</span></div></div>`;
      }
      const built = buildSafe({ id: m.id, mode: m.modeId, config: configOf(m) });
      if (!built.ok) {
        return `<div class="lo-ov-row error"><div class="lo-ov-head"><b>${i + 1} · ${esc(m.name)}</b><span class="lo-ov-note">配装错误：${esc(built.error)}</span></div><div class="lo-ov-actions"><button type="button" class="lo-ov-btn primary" data-loadout-open data-slot="${i}" data-tab="gear">重新编辑装备</button></div></div>`;
      }
      const r = built.r; const lv = r.skillLevels || {};
      const inv = investOf(m);
      const invOpts = INVEST_TIERS.map(v => `<option value="${v}"${v === inv ? ' selected' : ''}>${v}</option>`).join('')
        + `<option value="自定义"${inv === '自定义' ? ' selected' : ''}>自定义</option>`;
      const weaponLine = r.weaponId
        ? `<b>${esc(r.weaponName || '武器')}</b> <span class="lo-ov-tier">覆写 ${r.weaponTier} 阶</span>${r.weaponEffect && r.weaponEffect.matched === false ? ' <span class="lo-ov-warn">类型不契合 · 仅主副属性生效</span>' : ''}${r.weaponEffect && r.weaponEffect.matched === true ? ' <span class="lo-ov-ok">类型契合</span>' : ''}`
        : '<span class="lo-ov-muted">空武器（0+0 本体；主副属性/特效均不生效）</span>';
      const sets = (r.setCounts || []).map(x => `${esc(x.setName)}×${x.count}`).join(' + ') || '全散件';
      const tierTxt = (r.setEffects || []).map(x => x.pieces === 4 ? '4 件套' : (x.pieces === 2 ? '2 件套' : x.pieces + ' 件')).join(' + ') || '无套装效果';
      const slotChips = (r.gear && r.gear.pieces || []).map(p => `<span class="lo-ov-slot" title="${esc((p.slotName || p.slot) + ' · ' + (p.setName || '散件') + ' · 主属性 ' + p.mainStat)}">${esc(String(p.slotName || p.slot).slice(0, 2))}<small>${esc(p.setName || '散件')}</small></span>`).join('');
      return `<div class="lo-ov-row">
        <div class="lo-ov-head"><b>${i + 1} · ${esc(m.name)}</b><span class="lo-ov-meta">E${r.eidolon} · 技 ${lv.basic || 10}/${lv.resonance || 10}/${lv.ultimate || 10}${r.mode && r.mode !== 'default' ? ' · ' + esc(r.mode) : ''}</span><label class="lo-ov-invest" title="该角色的独立金数档（8 档）"><span>金数档</span><select data-slot-invest="${i}" aria-label="${esc(m.name)} 独立金数档">${invOpts}</select></label></div>
        <div class="lo-ov-line"><span class="lo-ov-k">武器</span><span class="lo-ov-v">${weaponLine}</span><button type="button" class="lo-ov-btn primary" data-loadout-open data-slot="${i}" data-tab="weapon">选择武器</button></div>
        <div class="lo-ov-line"><span class="lo-ov-k">6 件装备</span><span class="lo-ov-v">${sets} <small>（${tierTxt}）</small></span><button type="button" class="lo-ov-btn" data-loadout-open data-slot="${i}" data-tab="gear">选择装备</button></div>
        <div class="lo-ov-slots">${slotChips}</div>
        <div class="lo-ov-actions"><button type="button" class="lo-ov-btn ghost" data-loadout-open data-slot="${i}" data-tab="basic">权阶 / 技能等级…</button></div>
      </div>`;
    }).join('');
  }
  function renderStartState() {
    const members = activeMembers();
    let ok = members.length >= 1;
    let msg = ok ? `已就绪 · ${members.length} 人队 · 金数档：${investSummary()}` : '至少选择 1 名角色';
    if (ok && state.ws) {
      const v = state.ws.validateTeam(state.team, { enemyCategories: ['anomaly'] });
      if (!v.ok) { ok = false; msg = (v.issues || []).map(x => x.message || x).join('；'); }
    }
    $('#btnStart').disabled = !ok;
    const hint = $('#startHint'); hint.textContent = msg; hint.classList.toggle('ready', ok);
  }
  // ── 2026-12-29 task-31：敌人预设 + 图鉴（601–604）─────────────────────────
  function enemyPresetDefs() {
    const D = window.DCCHSimData;
    return (D && D.enemies) ? Object.values(D.enemies) : [];
  }
  function selectedEnemyDefs() {
    return Array.from({ length: state.targetCount }, (_, i) => state.enemySlots[i]).filter(Boolean)
      .map(id => enemyPresetDefs().find(e => e.id === id)).filter(Boolean);
  }
  // 2026-12-29 task-31 的敌人图鉴扩展为逐位（task-56）：把选中的每个敌人分别渲染。
  function enemyCodexHtml(d) {
    const b = d.base || {}, ts = d.teamSim || {};
    const sk = (d.skills || []).map(s => `<b>${esc(s.name)}</b>${s.kind === 'talent' ? '（天赋）' : ''}`).join(' · ');
    let mech = '';
    if (ts.outerShieldPct != null) mech += `<div class="ec-sk">外壁 ${Math.round(ts.outerShieldPct * 100)}% HP；破盾 → 空壳 1 行动（眩晕/易伤+10%/速−30%）→ 内壁 ${Math.round(ts.innerShieldPct * 100)}% HP（每场 1 次）。</div>`;
    if (ts.curtain) mech += `<div class="ec-sk">开场召唤 2 具「线偶」（1 段 90% 物理）；丝幕：场上 1/2 具 → 本体最终减伤 25%/45%；全灭 → 落梁（1 行动眩晕 + 易伤 20%）→ 下回合续丝 1 具（每场 ≤2 次）。</div>`;
    if (ts.counter) mech += `<div class="ec-sk">碾磨 ${ts.basic.hits} 段 × ${Math.round(ts.basic.multiplier * 100)}% 物理（随机我方单体）；反磨：每单位回合首次受到直接伤害 → 对攻击者 ${Math.round(ts.counter.multiplier * 100)}% 物理；引雷容量 ${ts.shockCap}${ts.shockCap >= 5 ? '（可叠到 5 层）' : ''}；无冻结免疫。</div>`;
    if (ts.choke) mech += `<div class="ec-sk">只吞火：火伤 −30%、火异常无法积蓄（冰/雷/共振不抗）；炉息：我方全体「呛咳」（每层 攻−8% / 速−8%，最多 2 层，2 自然回合）；普攻 150% 物理。</div>`;
    return `<div class="ec-head"><b>${esc(d.name)}</b><span class="ec-code">${esc(d.ccrfCode || d.id)}</span><span class="ec-tier">${esc(d.tier || '')} · Lv${d.level || 90}</span></div>`
      + `<div class="ec-stats">HP ${fmt(b.hp)} · ATK ${fmt(b.atk)} · DEF ${fmt(b.def)} · SPD ${b.speed} · 能量 ${b.energyMax == null ? 0 : b.energyMax} · threat ${b.threat == null ? '-' : b.threat}</div>`
      + `<div class="ec-sum">${esc((d.codex && d.codex.summary) || '')}</div>${mech}`
      + `<div class="ec-sk">技能：${sk || '—'}${d.resist && Object.keys(d.resist).length ? ' · 抗性：' + esc(Object.entries(d.resist).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(' / ')) : ''}</div>`;
  }
  function renderEnemyCodex() {
    const box = $('#enemyCodex'); if (!box) return;
    const defs = selectedEnemyDefs();
    if (!defs.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = defs.map((d, i) => `<div class="ec-item">${defs.length > 1 ? `<div class="ec-slot-tag">敌人位置 ${state.enemySlots.findIndex(x => x === d.id) + 1}</div>` : ''}${enemyCodexHtml(d)}</div>`).join('');
    box.hidden = false;
  }
  // task-56：敌人逐位选择（5 个位置，各自独立）。每个位置默认木桩；已有敌人来自 DATA.enemies（当前 6 个）。
  function renderEnemySlotControls() {
    const host = $('#enemySlotGrid'); if (!host) return;
    const defs = enemyPresetDefs();
    host.innerHTML = Array.from({ length: state.targetCount }, (_, i) => {
      const cur = state.enemySlots[i] || '';
      const opts = '<option value="">木桩（默认）</option>' + defs.map(d => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${esc(d.ccrfCode || '')} ${esc(d.name)} · ${esc(d.tier || '')}</option>`).join('');
      return `<label class="enemy-slot"><span class="enemy-slot-no">${i + 1} 号位</span><select data-enemy-slot="${i}" aria-label="敌人位置 ${i + 1}：木桩或已有敌人">${opts}</select></label>`;
    }).join('');
  }

  function renderControls() {
    $$('[data-count]').forEach(b => { const on = Number(b.dataset.count) === state.targetCount; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $$('[data-energy]').forEach(b => { const on = b.dataset.energy === state.startEnergy; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $$('[data-invest]').forEach(b => { const on = b.dataset.invest === state.invest; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    const bi = $('#battleInvest'); if (bi) { bi.textContent = investSummary(); bi.title = '逐人金数档：' + activeMembers().map(m => `${m.name} ${investOf(m)}`).join(' / '); }
    const map = { optDummyAttack: 'dummyAttack', optDummyFinite: 'dummyFinite', optDummyShield: 'dummyShield' };
    Object.keys(map).forEach(id => { const el = $('#' + id); if (el) el.checked = Boolean(state[map[id]]); });
    // 木桩勾选只作用于「木桩位」；有敌人位时不再禁用（混合位生效）。
    renderEnemySlotControls();
    renderEnemyCodex();
  }
  function renderSetup() {
    renderFilters(); renderRoster(); renderTeamSlots(); renderLoadoutOverview(); renderWsBar(); renderControls(); renderStartState();
  }

  function dropBattle() {
    clearUltTimers();
    state.battle = null; state.battleInfo = null; state.snap = null; state.awaiting = null;
    state.actions = { basic: null, resonance: null }; state.ultOptions = {}; state.targetInfo = null;
    state.ultPhase = null; state.ultPrep = null; state.pendingFloats = []; state.eventPos = 0;
    state.healByActor = {}; state.shieldByActor = {}; state.turnByActor = {};
    state.enemyTargetId = ''; state.allyTargetId = ''; state.selectedSkill = 'basic';
    const cine = $('#ultCine'); if (cine) cine.hidden = true;
    const banner = $('#castBanner'); if (banner) banner.hidden = true;
  }

  /* ================= 配装编辑器入口 ================= */
  function openLoadoutForSlot(i, tab) {
    const m = resolveMember(i); if (!m) return;
    if (m.isCustom) { toast('自定义角色按创作工作区 details 近似编译；不支持配装编辑器（可在表单改权阶/武器/技能文本）'); return; }
    if (state.view === 'battle') { toast('战斗中不能改配装；请先「← 编队与设置」或「↺ 重来」'); return; }
    try {
      EDIT.openLoadoutEditor({
        charId: m.id, mode: m.modeId, config: configOf(m), tab: ['basic', 'weapon', 'gear'].indexOf(tab) >= 0 ? tab : 'basic',
        onSave: (cfg) => {
          const entry = state.team[i]; if (!entry) return;
          entry.config = cfg;
          entry.invest = '自定义';
          syncGlobalInvest();
          renderSetup();
          toast(`已保存「${m.name}」配装`);
        },
      });
    } catch (e) { toast('打开配装失败：' + (e && e.message || e)); }
  }

  /* ================= 战斗：引擎 ↔ UI ================= */
  function clearUltTimers() {
    for (const t of state.ultTimers || []) clearTimeout(t);
    state.ultTimers = [];
  }
  function clearCine() {
    clearUltTimers();
    const el = $('#ultCine');
    if (el) { el.hidden = true; el.classList.remove('show', 'out', 'leaving'); }
  }
  function normKind(k) { return String(k || '').toLowerCase().replace(/[\s_-]+/g, ''); }
  function unitById(id) { return (state.snap && state.snap.units || []).find(u => u.id === id) || null; }
  function allyUnits(snap = state.snap) { return (snap && snap.units || []).filter(u => u.side === 'ally' && u.kind === 'character'); }
  function enemyUnits(snap = state.snap) { return (snap && snap.units || []).filter(u => u.side === 'enemy' && u.alive).sort((a, b) => a.position - b.position); }
  function targetModeOf(action) {
    if (!action) return 'enemy';
    if (action.targetMode) return action.targetMode;
    const t = String(action.targetType || '').toLowerCase();
    if (t === 'ally' || t === 'support') return 'ally';
    if (t === 'none' || t === 'self') return t === 'self' ? 'ally' : 'none';
    return 'enemy';
  }
  function isUltAction(a) { return Boolean(a && (a.isUltimate || normKind(a.kind) === 'ultimate' || normKind(a.kind) === 'enhancedultimate' || /ultimate/i.test(a.skillKey || ''))); }
  function isEnhanced(a) { return Boolean(a && (normKind(a.kind) === 'enhancedbasic' || normKind(a.kind) === 'enhancedresonance' || normKind(a.kind) === 'enhancedultimate' || /enhanced/i.test(a.skillKey || ''))); }
  function pickSlotAction(acts, slot) {
    const want = slot === 'basic' ? ['enhancedbasic', 'basic'] : ['enhancedresonance', 'resonance'];
    const cands = (acts || []).filter(a => want.includes(normKind(a.kind)) || (slot === 'basic' ? /basic/i.test(a.skillKey || '') : /resonance/i.test(a.skillKey || '')) && !isUltAction(a));
    const playable = cands.filter(a => a.playable);
    return playable.find(a => normKind(a.kind) === want[0]) || playable.find(a => normKind(a.kind) === want[1]) || cands.find(a => normKind(a.kind) === want[1]) || cands[0] || null;
  }
  function pickUltAction(acts) {
    const cands = (acts || []).filter(isUltAction);
    const playable = cands.filter(a => a.playable);
    return playable.find(a => normKind(a.kind) === 'enhancedultimate') || playable.find(a => normKind(a.kind) === 'ultimate') || cands.find(a => normKind(a.kind) === 'ultimate') || cands[0] || null;
  }
  function safeTargetInfo(actorId, skillKey) {
    if (!state.battle || !actorId || !skillKey) return null;
    try { return state.battle.getTargetInfo(actorId, skillKey); } catch { return null; }
  }
  function currentActorId() { return state.awaiting && state.awaiting.actorId || (state.snap && state.snap.currentActor) || ''; }
  function currentActorUnit() { return unitById(currentActorId()); }
  function selectedAction() {
    if (state.ultPhase === 'targeting' && state.ultPrep && state.ultPrep.action) return state.ultPrep.action;
    return state.actions[state.selectedSkill] || null;
  }
  function ensureTargets() {
    const snap = state.snap; if (!snap) return;
    const action = selectedAction();
    const mode = targetModeOf(action);
    if (mode === 'enemy') {
      const es = enemyUnits();
      if (!es.some(u => u.id === state.enemyTargetId)) state.enemyTargetId = es[0] ? es[0].id : '';
    } else if (mode === 'ally') {
      const actorId = state.ultPrep ? state.ultPrep.actorId : currentActorId();
      const ti = action ? safeTargetInfo(actorId, action.skillKey) : null;
      let valid = ti && Array.isArray(ti.validTargets) ? ti.validTargets.slice() : [];
      if (!valid.length) valid = allyUnits().filter(u => u.alive).map(u => u.id);
      if (!valid.includes(state.allyTargetId)) state.allyTargetId = valid.includes(actorId) ? actorId : (valid[0] || '');
    }
  }
  function hitIdsFor(action) {
    if (!action) return [];
    const mode = targetModeOf(action);
    if (mode === 'none') return [];
    if (mode === 'ally') {
      const actorId = state.ultPrep ? state.ultPrep.actorId : currentActorId();
      const ti = safeTargetInfo(actorId, action.skillKey);
      if (ti && Array.isArray(ti.validTargets) && ti.validTargets.length) return ti.validTargets;
      return allyUnits().filter(u => u.alive).map(u => u.id);
    }
    const es = enemyUnits();
    const type = String(action.targetType || '').toLowerCase();
    if (type === 'single') return state.enemyTargetId ? [state.enemyTargetId] : [];
    if (type === 'blast') {
      const p = es.find(u => u.id === state.enemyTargetId);
      if (!p) return [];
      return es.filter(u => Math.abs(Number(u.position) - Number(p.position)) <= 1).map(u => u.id);
    }
    if (['aoe', 'all', 'bounce', 'spread', 'random'].includes(type)) return es.map(u => u.id);
    if (state.enemyTargetId && es.some(u => u.id === state.enemyTargetId)) return [state.enemyTargetId];
    return es.map(u => u.id);
  }
  function targetIdForAction(action, actorId) {
    if (!action) return '';
    const mode = targetModeOf(action);
    if (mode === 'none') return '';
    if (mode === 'ally') {
      const ti = safeTargetInfo(actorId, action.skillKey);
      const valid = ti && Array.isArray(ti.validTargets) ? ti.validTargets : allyUnits().filter(u => u.alive).map(u => u.id);
      if (valid.includes(state.allyTargetId)) return state.allyTargetId;
      return valid.includes(actorId) ? actorId : (valid[0] || '');
    }
    const es = enemyUnits();
    return es.some(u => u.id === state.enemyTargetId) ? state.enemyTargetId : (es[0] ? es[0].id : '');
  }
  function targetLabelFor(action) {
    if (!action) return '—';
    const mode = targetModeOf(action);
    if (mode === 'none') return '自身 / 无需目标';
    if (mode === 'ally') {
      const actorId = state.ultPrep ? state.ultPrep.actorId : currentActorId();
      const ti = safeTargetInfo(actorId, action.skillKey);
      const valid = ti && Array.isArray(ti.validTargets) ? ti.validTargets : allyUnits().filter(u => u.alive).map(u => u.id);
      if (valid.length > 1) return `我方目标（${valid.map(id => { const u = unitById(id); return u ? u.name : id; }).join(' / ')}）`;
      const u = unitById(state.allyTargetId) || unitById(valid[0]) || unitById(actorId);
      return u ? u.name : '我方';
    }
    const es = enemyUnits();
    if (!es.length) return '无可选敌人';
    const main = es.find(u => u.id === state.enemyTargetId) || es[0];
    const type = String(action.targetType || '').toLowerCase();
    if (type === 'aoe' || type === 'all' || type === 'spread') return `敌方全体（${es.length}）`;
    if (type === 'bounce') {
      let acts = null;
      try { acts = state.battle.availableActions(currentActorId()); } catch { /* noop */ }
      return `敌方弹射（${es.length} 个候选）`;
    }
    if (type === 'blast') {
      const p = es.find(u => u.id === main.id);
      const ids = es.filter(u => Math.abs(Number(u.position) - Number(p.position)) <= 1).map(u => u.name);
      return ids.join('、') || main.name;
    }
    return main ? main.name : '敌方';
  }
  function refreshActions() {
    const b = state.battle; const snap = state.snap; if (!b || !snap) { state.actions = { basic: null, resonance: null }; state.ultOptions = {}; return; }
    let acts = [];
    const cur = snap.currentActor;
    if (cur) { try { acts = b.availableActions(cur) || []; } catch { acts = snap.availableActions || []; } }
    state.actions = { basic: pickSlotAction(acts, 'basic'), resonance: pickSlotAction(acts, 'resonance') };
    const ult = {};
    const members = allyUnits().filter(u => u.kind === 'character');
    for (const u of members) {
      if (!u.alive) continue;
      let list = [];
      try { list = b.availableActions(u.id) || []; } catch { list = []; }
      let a = pickUltAction(list);
      if (!a && u.id === cur && acts.length) a = pickUltAction(acts);
      if (a) ult[u.id] = a;
    }
    state.ultOptions = ult;
    // current selected skill must still exist; otherwise default to the first usable slot
    const curSel = state.actions[state.selectedSkill];
    if (!curSel || !curSel.playable) {
      if (state.actions.basic && state.actions.basic.playable) state.selectedSkill = 'basic';
      else if (state.actions.resonance && state.actions.resonance.playable) state.selectedSkill = 'resonance';
    }
    state.targetInfo = cur && selectedAction() ? safeTargetInfo(cur, selectedAction().skillKey) : null;
    ensureTargets();
  }
  function refreshSnapshot() {
    const b = state.battle; if (!b) return;
    let s;
    try { s = b.snapshot(); } catch (e) { toast('快照读取失败：' + (e && e.message || e)); return; }
    // snapshot omits resourceMeta / camel custom fields; copy from live units for presentation
    const live = b.units || [];
    for (const u of s.units || []) {
      const bu = live.find(x => x.id === u.id);
      if (bu && bu.resourceMeta && !u.resourceMeta) u.resourceMeta = bu.resourceMeta;
    }
    state.snap = s;
    state.awaiting = s.awaiting || null;
    // reset selection when a new unit-turn begins
    const aw = state.awaiting;
    const key = aw ? `${aw.actorId}|${aw.turn}|${aw.reason}` : '';
    if (key && key !== state.awaitKey) {
      state.ultPrep = null;
      if (state.ultPhase === 'targeting') state.ultPhase = null;
      state.selectedSkill = 'basic';
      state.allyTargetId = '';
    }
    state.awaitKey = key;
    refreshActions();
  }
  function idOf(x) { if (!x) return ''; if (typeof x === 'string') return x; return x.id || ''; }
  function buildFloat(ev) {
    const kind = ev.kind || 'damage';
    let text = ev.text;
    let cls = 'dmg';
    let color = ev.element && ELEMENT_COLOR[ev.element] || '#e03131';
    if (kind === 'crit') { cls = 'dmg crit'; color = '#e8590c'; }
    if (kind === 'heal') { cls = 'heal'; color = '#0f8b74'; }
    if (kind === 'shield') { cls = 'shield'; color = '#2563eb'; }
    if (kind === 'anomaly') { cls = 'dmg anomaly'; color = ev.element && ELEMENT_COLOR[ev.element] || '#c2255c'; }
    if (kind === 'disorder') { cls = 'dmg disorder'; color = '#7048e8'; }
    if (kind === 'miss') { cls = 'dmg miss'; color = '#868e96'; }
    if (text == null) {
      if (kind === 'heal') text = `+${fmt(ev.value)}`;
      else if (kind === 'shield') text = `🛡 ${fmt(ev.value)}`;
      else text = `-${fmt(ev.value)}`;
    }
    if (text && /^[-+]?\d/.test(text) && kind !== 'heal' && kind !== 'shield' && !text.startsWith('-')) text = '-' + text;
    return { targetId: idOf(ev.targetId || ev.target), text: String(text), cls, color };
  }
  function processEvents(evs, opts = {}) {
    if (!Array.isArray(evs) || !evs.length) return;
    const quiet = opts.quiet != null ? opts.quiet : state.demoQuiet;
    for (const ev of evs) {
      if (!ev || !ev.type) continue;
      if (ev.type === 'heal') {
        const sid = idOf(ev.source) || idOf(ev.sourceId) || idOf(ev.actor) || idOf(ev.actorId);
        const amt = Number(ev.actual != null ? ev.actual : (ev.amount != null ? ev.amount : ev.value));
        if (sid && Number.isFinite(amt)) state.healByActor[sid] = (state.healByActor[sid] || 0) + amt;
      } else if (ev.type === 'shieldApply') {
        const sid = idOf(ev.source) || idOf(ev.sourceId) || idOf(ev.actor) || idOf(ev.actorId);
        const amt = Number(ev.amount != null ? ev.amount : (ev.value != null ? ev.value : ev.actual));
        if (sid && Number.isFinite(amt)) state.shieldByActor[sid] = (state.shieldByActor[sid] || 0) + amt;
      } else if (ev.type === 'float') {
        if (!quiet) state.pendingFloats.push(buildFloat(ev));
      } else if (ev.type === 'banner') {
        if (!quiet) showCastBanner(ev);
      }
    }
  }
  function showCastBanner(ev) {
    const banner = $('#castBanner'); if (!banner) return;
    const actor = unitById(ev.actorId || '');
    const color = (actor && ELEMENT_COLOR[actor.element]) || '#3b6fe0';
    const kindLabel = ev.kind === 'ultimate' ? '终结技' : ev.kind === 'anomaly' ? '异常' : ev.kind === 'disorder' ? '元素紊乱' : (BANNER_LABEL[ev.kind] || '行动');
    banner.innerHTML = `<span class="cb-actor">${esc(ev.actorName || actor && actor.name || '')}</span><span class="cb-arrow">▸</span><span class="cb-skill">${esc(ev.text || ev.skillName || ev.name || '')}</span>`;
    banner.style.setProperty('--el-color', color);
    banner.hidden = false;
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(state.bannerTimer);
    state.bannerTimer = setTimeout(() => banner.classList.remove('show'), 1450);
  }
  function drainEvents(opts = {}) {
    if (!state.battle) return;
    const all = state.battle.events || [];
    if (state.eventPos > all.length) state.eventPos = 0;
    const evs = all.slice(state.eventPos);
    state.eventPos = all.length;
    processEvents(evs, opts);
  }
  function resetBattleRuntime() {
    clearUltTimers(); clearCine();
    state.battle = null; state.battleInfo = null; state.snap = null; state.awaiting = null;
    state.actions = { basic: null, resonance: null }; state.ultOptions = {}; state.targetInfo = null;
    state.ultPhase = null; state.ultPrep = null; state.selectedSkill = 'basic';
    state.enemyTargetId = ''; state.allyTargetId = '';
    state.eventPos = 0; state.awaitKey = ''; state.pendingFloats = [];
    state.healByActor = {}; state.shieldByActor = {}; state.turnByActor = {};
    const banner = $('#castBanner'); if (banner) banner.hidden = true;
    const ae = document.activeElement; if (ae && ae.blur && $('#viewBattle').contains(ae)) ae.blur();
  }
  function buildBattleTeam() {
    const out = [];
    for (let i = 0; i < 4; i++) {
      const pick = state.team[i]; if (!pick) continue;
      const entry = rosterEntry(pick.id); if (!entry) continue;
      if (entry.isCustom) {
        const character = entry.character;
        let loadout;
        try { loadout = LOAD.buildLoadout(character, character.loadoutConfig || {}); }
        catch (e) { throw new Error(`${entry.name} 的自定义配装构建失败：${e && e.message || e}`); }
        const unit = WS.toBattleUnit(character, { loadout, position: i + 1, startEnergy: state.startEnergy });
        out.push({ customUnit: unit, slot: i });
      } else {
        const cfg = Object.assign({}, pick.config || defaultConfigFor(pick.id));
        if (pick.mode) cfg.mode = pick.mode;
        out.push({ charId: pick.id, mode: pick.mode || '', config: cfg, slot: i });
      }
    }
    return out;
  }
  // task-56：单源构造「模拟请求」。startBattle 与 __DCCH_TEAM_SIM__.getRequest() 共用，
  // 后续队伍榜/推荐只依赖这个可序列化形状即可复现同一场战斗（含逐人 config / 逐位 enemySlots）。
  function buildSimulationOptions(bt) {
    const slots = state.enemySlots.slice(0, state.targetCount).map(x => x || null);
    const hasEnemy = slots.some(Boolean);
    return {
      team: bt.map(x => x.customUnit ? { customUnit: x.customUnit } : { charId: x.charId, mode: x.mode, config: x.config }),
      targetCount: state.targetCount, startEnergy: state.startEnergy, seed: 20261226, maxRounds: 40,
      dummyAttack: state.dummyAttack ? 'basic' : 'none',
      dummyHp: state.dummyFinite ? 10000 : null,
      dummyShield: state.dummyShield ? 3000 : 0,
      dummyElite: false,
      // task-85：team-sim 界面与统一榜同口径启用队伍编成平衡规则（单核协同/多核机会成本/孤星辅助适配）。
      rules: { task85Balance: true, task85LoneStar: true },
      // task-56：逐位敌人。每个位置 null = 木桩（默认）；全空时不传 → 完全走原木桩路径。
      ...(hasEnemy ? { enemySlots: slots } : {}),
    };
  }
  function currentSimulationRequest() {
    const bt = buildBattleTeam();
    return {
      requestVersion: 'team-sim-request-1',
      ...buildSimulationOptions(bt),
      invest: activeMembers().map(m => ({ slot: m.slot, charId: m.id, name: m.name, invest: investOf(m) })),
      enemySlotLabels: state.enemySlots.slice(0, state.targetCount).map((x, i) => x || '木桩'),
      seed: 20261226, maxRounds: 40,
    };
  }
  function startBattle(opts = {}) {
    if (state.demoRunning && !opts.force) return;
    state.demoEnding = false;
    const members = activeMembers();
    if (!members.length) { toast('至少选择 1 名角色才能开始模拟'); return; }
    const v = state.ws.validateTeam(state.team, { enemyCategories: ['anomaly'] });
    if (!v.ok) { toast((v.issues || []).map(x => x.message || x).join('；')); return; }
    let bt;
    try { bt = buildBattleTeam(); } catch (e) { toast(String(e && e.message || e)); return; }
    resetBattleRuntime();
    let info;
    try {
      info = ADP.createBattleFromTeam(buildSimulationOptions(bt));
    } catch (e) { toast('创建战斗失败：' + (e && e.message || e)); return; }
    state.battle = info.battle; state.battleInfo = info;
    // map original team slots ↔ battle unit ids (for rendering & keyboard 1–4)
    state.slotByUnitId = {};
    bt.forEach(x => { const uid = x.customUnit ? x.customUnit.id : (x.charId); state.slotByUnitId[uid] = x.slot; });
    state.eventPos = 0;
    try { state.battle.start(); }
    catch (e) { console.error(e); toast('战斗启动失败：' + (e && e.message || e)); state.battle = null; return; }
    drainEvents();
    refreshSnapshot();
    // initial target preference: leftmost dummy; ally target = current actor
    const es = enemyUnits(); if (es.length) state.enemyTargetId = es[0].id;
    state.allyTargetId = currentActorId() || '';
    state.selectedSkill = 'basic';
    ensureTargets(); refreshActions();
    state.view = 'battle';
    $('#viewSetup').hidden = true; $('#viewBattle').hidden = false; $('#viewQuery').hidden = true;
    $$('.main-tab').forEach(b => b.classList.toggle('active', b.dataset.nav === 'team'));
    document.body.style.overflow = '';
    window.scrollTo(0, 0);
    state.pendingFloats = [];
    renderAll();
    if (state.snap && state.snap.ended) handleBattleEnded();
    else if (!state.demoRunning) toast('进入真实战斗：Q/E 切换技能，空格/执行出手；1–4 终结技随时插队（不占回合；每名角色每自然回合最多主动施放 1 次，kit 派生另计）');
  }
  function switchView(view) {
    state.view = view;
    $('#viewSetup').hidden = view !== 'setup';
    $('#viewBattle').hidden = view !== 'battle';
    $('#viewQuery').hidden = view !== 'query';
    $$('.main-tab').forEach(b => b.classList.toggle('active', b.dataset.nav === (view === 'setup' ? 'team' : view)));
    if (view === 'setup') renderSetup(); else if (view === 'battle') renderAll();
    window.scrollTo(0, 0);
  }
  function handleBattleEnded() {
    if (!state.snap || !state.snap.ended) return;
    if (!state.battle || state.demoRunning || state.demoEnding) return;
    state.demoEnding = true;
    setTimeout(() => {
      state.demoEnding = false;
      if (state.view === 'battle' && state.snap && state.snap.ended && $('#resultModal').hidden) openResult({auto: true});
    }, 700);
  }
  function consumeEngineResult(r) {
    if (!r || !r.ok) {
      toast('执行失败：' + (r && (r.reason || r.code) || '未知原因'));
      refreshSnapshot(); renderAll();
      return false;
    }
    // events in r.events are a suffix; use battle.events authoritative position
    drainEvents();
    refreshSnapshot();
    renderAll();
    if (state.snap && state.snap.ended) handleBattleEnded();
    return true;
  }
  function executeSelected() {
    if (state.demoRunning || state.ultPhase) return;
    const b = state.battle; if (!b) return;
    const aw = state.awaiting;
    if (!aw || state.snap && state.snap.ended) return;
    const action = state.actions[state.selectedSkill];
    if (!action) {
      // 无可用技能：允许跳过本回合（自定义白板 / 被禁用）
      try { b.endTurn(); } catch (e) { toast(String(e && e.message || e)); return; }
      drainEvents(); refreshSnapshot(); renderAll(); return;
    }
    if (!action.playable) { toast(`无法执行：${action.reason || '当前不可用'}`); return; }
    const mode = targetModeOf(action);
    const target = targetIdForAction(action, aw.actorId);
    if (mode === 'enemy' && !target) { toast('没有可选目标'); return; }
    if (mode === 'ally' && !target) { toast('没有可选我方目标'); return; }
    let r;
    try { r = b.performPlayerAction({ actor: aw.actorId, skillKey: action.skillKey, target: target || undefined }); }
    catch (e) { console.error(e); toast('执行异常：' + (e && e.message || e)); return; }
    consumeEngineResult(r);
  }
  function endTurnBySkip() {
    if (!state.battle || state.demoRunning || state.ultPhase) return;
    try { state.battle.endTurn(); } catch (e) { toast(String(e && e.message || e)); return; }
    drainEvents(); refreshSnapshot(); renderAll();
  }
  function cycleTarget(dir) {
    if (!state.snap || state.demoRunning) return;
    const action = selectedAction(); if (!action) return;
    const mode = targetModeOf(action);
    if (mode === 'none') { toast('当前技能无需选择目标'); return; }
    if (mode === 'ally') {
      const actorId = state.ultPrep ? state.ultPrep.actorId : currentActorId();
      const ti = safeTargetInfo(actorId, action.skillKey);
      let valid = ti && Array.isArray(ti.validTargets) ? ti.validTargets.slice() : allyUnits().filter(u => u.alive).map(u => u.id);
      if (!valid.length) return;
      let i = valid.indexOf(state.allyTargetId); if (i < 0) i = 0;
      state.allyTargetId = valid[(i + dir + valid.length) % valid.length];
      renderAll();
      return;
    }
    const es = enemyUnits(); if (!es.length) return;
    let i = es.findIndex(u => u.id === state.enemyTargetId); if (i < 0) i = 0;
    state.enemyTargetId = es[(i + dir + es.length) % es.length].id;
    renderAll();
  }
  function selectSkill(kind) {
    if (state.ultPhase || state.demoRunning) return;
    if (!state.awaiting || state.actions[kind] == null) { if (!state.actions[kind]) toast('当前没有可用技能'); return; }
    if (!state.actions[kind].playable) { toast('当前无法使用：' + (state.actions[kind].reason || '不可用')); return; }
    state.selectedSkill = kind;
    renderAll();
  }

  /* ---- 终结技（插队，不占回合） ---- */
  function playUltCine(actorId, action, done) {
    clearUltTimers();
    const el = $('#ultCine');
    if (!el) { if (done) done(); return; }
    const u = unitById(actorId) || {};
    const elName = ELEMENT_LABEL[u.element] || '';
    const color = ELEMENT_COLOR[u.element] || '#3b6fe0';
    el.style.setProperty('--el-color', color);
    $('#ultCineName').textContent = u.name || '';
    $('#ultCineSkill').textContent = `${isEnhanced(action) ? '二段终结技' : '终结技'}「${action.name || ''}」`;
    $('#ultCineKicker').textContent = `${elName} · ${isEnhanced(action) ? '二段终结技' : '终结技'} · 插队不占回合`;
    const img = $('#ultCineImg');
    img.style.display = '';
    img.src = portraitSrc(actorId);
    img.onerror = () => { img.style.display = 'none'; };
    el.hidden = false;
    el.classList.remove('show', 'out', 'leaving');
    void el.offsetWidth;
    el.classList.add('show');
    const t1 = setTimeout(() => el.classList.add('out'), 1120);
    const t2 = setTimeout(() => { el.classList.remove('show'); el.classList.add('leaving'); }, 1740);
    const t3 = setTimeout(() => { el.hidden = true; el.classList.remove('show', 'out', 'leaving'); clearUltTimers(); if (done) done(); }, 2260);
    state.ultTimers = [t1, t2, t3];
  }
  function beginUltimate(actorId) {
    if (!state.battle || state.demoRunning || state.ultPhase || !state.awaiting) return;
    if (state.view !== 'battle') return;
    const opt = state.ultOptions[actorId];
    const u = unitById(actorId);
    if (!opt) { toast('该角色目前没有可查询的终结技'); return; }
    if (!u || !u.alive) { toast('角色已无法战斗'); return; }
    if (!opt.playable) { toast(opt.reason || '终结技尚未就绪'); return; }
    state.ultPrep = { actorId, action: opt, skillKey: opt.skillKey };
    state.ultPhase = 'cinematic';
    ensureTargets();
    renderAll();
    playUltCine(actorId, opt, () => {
      if (!state.ultPrep || state.ultPrep.actorId !== actorId) return;
      state.ultPhase = 'targeting';
      ensureTargets();
      renderAll();
      const btn = $('#ultExecBtn'); if (btn) btn.focus();
    });
  }
  function cancelUltimate() {
    if (!state.ultPhase) return;
    clearUltTimers(); clearCine();
    state.ultPhase = null; state.ultPrep = null;
    const ae = document.activeElement; if (ae && ae.blur) ae.blur();
    renderAll();
  }
  function confirmUltimate() {
    if (state.ultPhase !== 'targeting' || !state.ultPrep || state.demoRunning) return;
    const p = state.ultPrep; const action = p.action;
    if (!action.playable) { toast(action.reason || '终结技尚未就绪'); cancelUltimate(); return; }
    const mode = targetModeOf(action);
    const target = targetIdForAction(action, p.actorId);
    if (mode === 'enemy' && !target) { toast('没有可选目标'); return; }
    if (mode === 'ally' && !target) { toast('没有可选我方目标'); return; }
    state.ultPhase = 'resolving';
    let r;
    try { r = state.battle.performPlayerAction({ actor: p.actorId, skillKey: action.skillKey, target: target || undefined, insert: true }); }
    catch (e) { console.error(e); state.ultPhase = 'targeting'; toast('终结技异常：' + (e && e.message || e)); renderAll(); return; }
    if (!r || !r.ok) { state.ultPhase = 'targeting'; toast('终结技失败：' + (r && (r.reason || r.code) || '未知')); renderAll(); return; }
    state.ultPhase = null; state.ultPrep = null;
    drainEvents(); refreshSnapshot(); renderAll();
    if (state.snap && state.snap.ended) handleBattleEnded();
  }

  /* ---- 战斗渲染 ---- */
  function resourceView(u) {
    if (!u) return { empty: true };
    const en = u.energy || {};
    const res = u.resources || {};
    const meta = u.resourceMeta || {};
    const resKeys = Object.keys(res).filter(k => typeof res[k] === 'number' && !k.startsWith('_'));
    if (en.max > 0) return { kind: 'energy', label: '能量', value: Number(en.current) || 0, max: Number(en.max) || 0, overflow: en.overflowCap || 0, res, resKeys, meta };
    if (resKeys.length) {
      const k = resKeys[0]; const mm = meta[k] || {};
      return { kind: 'resource', label: mm.label || mm.name || k, value: Number(res[k]) || 0, max: Number(mm.max || mm.cap || 0) || 0, res, resKeys, meta };
    }
    return { kind: 'none', label: '资源', value: 0, max: 0, res, resKeys, meta };
  }
  function renderResourceRows(u) {
    const rv = resourceView(u);
    let html = '';
    if (rv.kind === 'energy' || rv.kind === 'resource') {
      const max = rv.max, val = rv.value;
      const p = max > 0 ? Math.max(0, Math.min(100, val / max * 100)) : 0;
      const overflowTxt = rv.kind === 'energy' && rv.overflow ? ` (+${rv.overflow} 溢出)` : '';
      html += `<div class="energy-row${max > 0 && val >= max ? ' ready' : ''}" title="${esc(rv.label)} ${val} / ${max}${overflowTxt}"><span class="energy-label">${esc(rv.label)}</span><span class="energy-bar"><i style="width:${p.toFixed(1)}%"></i></span><span class="energy-num">${Math.round(val)} / ${max}${rv.kind === 'energy' && rv.overflow ? ' · 溢出 ' + rv.overflow : ''}</span></div>`;
    } else {
      html += `<div class="energy-row empty"><span class="energy-label">资源</span><span class="energy-num">无能量槽</span></div>`;
    }
    // 其他资源（中文 key：期望、誓言、星忆、归溟…）
    const extraKeys = rv.resKeys.filter(k => !(rv.kind === 'resource' && k === rv.resKeys[0]));
    if (rv.resKeys.length) {
      html += `<div class="resource-chips">` + rv.resKeys.map((k, idx) => {
        const mm = rv.meta[k] || {};
        const val = rv.res[k]; const mx = Number(mm.max || mm.cap || 0);
        const isMain = rv.kind === 'resource' && idx === 0;
        return `<span class="res-chip${isMain ? ' main' : ''}" title="${esc(mm.label || mm.name || k)} ${val}${mx ? ' / ' + mx : ''}"><b>${esc(mm.label || mm.name || k)}</b> ${val}${mx ? '<small>/' + mx + '</small>' : ''}</span>`;
      }).join('') + `</div>`;
    }
    return html;
  }
  function renderBuffs(u) {
    const chips = [];
    const buffs = Array.isArray(u.buffs) ? u.buffs : [];
    for (const b of buffs) {
      const name = b.name || b.label || b.id || '状态';
      const bits = [esc(name)];
      if (Number(b.stacks) > 1) bits.push(`×${b.stacks}`);
      const rem = b.remaining != null ? b.remaining : (b.turns != null ? b.turns : (b.duration != null ? b.duration : null));
      if (rem != null) bits.push(`· ${rem}回合`);
      const desc = b.description || b.desc || b.descText || '';
      const tick = b.tickSource ? ` · tick=${b.tickSource}` : '';
      const cls = b.kind === 'debuff' ? ' debuff' : (b.kind === 'buff' || b.kind === 'status' ? ' buff' : (b.flags && (b.flags.enhanced || b.flags.ready) ? ' ready' : ''));
      chips.push(`<span class="buff-chip${cls}" title="${esc(String(desc).replace(/<[^>]+>/g, '').slice(0, 300) + tick)}">${bits.join(' ')}</span>`);
    }
    const anoms = Array.isArray(u.anomalies) ? u.anomalies : [];
    for (const a of anoms) {
      const fam = a.family || a.type || '';
      const name = a.name || ANOMALY_LABEL[fam] || fam || '异常';
      const bits = [esc(name)];
      if (Number(a.stacks) > 1) bits.push(`×${a.stacks}`);
      if (a.remaining != null) bits.push(`· ${a.remaining}回合`);
      const color = ANOMALY_COLOR[fam] || '#57606a';
      chips.push(`<span class="status-chip" style="--st-color:${color}" title="异常 ${esc(name)}${a.tickSource ? ' · tick=' + esc(a.tickSource) : ''}">${bits.join(' ')}</span>`);
    }
    const sub = u.sub?.['…'];
    if (!chips.length) return '';
    if (sub) chips.push(`<span class="buff-chip">${esc(sub)}</span>`);
    return `<div class="buff-row">${chips.slice(0, 14).join('')}${chips.length > 14 ? `<span class="buff-chip">+${chips.length - 14}</span>` : ''}</div>`;
  }
  function ultUi(u, idx) {
    const opt = state.ultOptions[u.id];
    if (!opt) return { exists: false, playable: false, main: '终结技', sub: '不可用', cls: ' pending', title: '当前没有可用终结技数据', key: idx + 1 };
    const enh = isEnhanced(opt);
    const main = enh ? '二段终结技' : '终结技';
    let sub = opt.playable ? '可释放' : (opt.reason || '未就绪');
    if (opt.playable && opt.cost && opt.cost.energy) sub = `可释放 · ${opt.cost.energy} 能`; else if (opt.playable) sub = '可释放';
    else if (!opt.playable && opt.cost && opt.cost.energy && !opt.reason) sub = `需能量 ${opt.cost.energy}`;
    return { exists: true, playable: Boolean(opt.playable), main, sub, cls: opt.playable ? (enh ? ' enhanced ready' : ' ready') : ' pending', title: `${u.name} ${main}「${opt.name || ''}」· ${opt.reason || (opt.playable ? '可释放，按 ' + (idx + 1) : '未就绪')}`, key: idx + 1 };
  }
  function renderTargets() {
    const snap = state.snap; if (!snap) return;
    const action = selectedAction();
    const mode = targetModeOf(action);
    const hitIds = new Set(hitIdsFor(action));
    const allyMode = mode === 'ally'; const noneMode = mode === 'none';
    // task-56：按实际战场单位展示（木桩位 + 敌人位 + 602 召唤物），不再用全局预设判断。
    const ds = (snap.units || []).filter(u => u.side === 'enemy' && (u.kind === 'dummy' || u.kind === 'enemy' || u.kind === 'summon')).sort((a, b) => a.position - b.position || String(a.id).localeCompare(String(b.id)));
    const targetCount = ds.length || state.targetCount;
    let html = '';
    for (let i = 0; i < targetCount; i++) {
      const u = ds.find(x => Number(x.position) === i + 1) || ds[i];
      if (!u) continue;
      const on = !allyMode && !noneMode && u.id === state.enemyTargetId;
      const hit = hitIds.has(u.id);
      const dead = !u.alive;
      const tag = dead ? '已击破' : allyMode ? '友方技能' : noneMode ? '无需目标' : on ? '主目标' : (hit ? '可命中' : '目标占位');
      const caption = dead ? '目标已击破' : allyMode ? '当前技能选友方' : noneMode ? '当前技能无目标' : on && hit ? '主目标 · 可命中' : on ? '主目标 · 已选中' : hit ? '可命中' : '点击选择主目标';
      const label = u.kind === 'dummy' ? (u.name || `木桩 ${i + 1}`) : (u.name || `敌人 ${i + 1}`);
      const chips = [];
      for (const a of (u.anomalies || [])) {
        const fam = a.family || a.type || '';
        const nm = a.name || ANOMALY_LABEL[fam] || fam;
        chips.push(`<span class="status-chip" style="--st-color:${ANOMALY_COLOR[fam] || '#57606a'}" title="${esc(nm)} · tick=${esc(a.tickSource || 'unit')}">${esc(nm)}${Number(a.stacks) > 1 ? ' ×' + a.stacks : ''}${a.remaining != null ? ' · ' + a.remaining + '回合' : ''}</span>`);
      }
      for (const b of (u.buffs || [])) {
        const nm = b.name || b.label || b.id; if (!nm) continue;
        chips.push(`<span class="buff-chip debuff" title="${esc(b.description || '')}">${esc(nm)}${Number(b.stacks) > 1 ? ' ×' + b.stacks : ''}${b.remaining != null ? ' · ' + b.remaining : ''}</span>`);
      }
      const hpTxt = u.infiniteHp ? '∞' : `${fmt(u.hp)} / ${fmt(u.maxHp)}`;
      const hpPct = !u.infiniteHp && u.maxHp ? Math.max(0, Math.min(100, u.hp / u.maxHp * 100)) : 100;
      html += `<button type="button" class="dummy${on ? ' selected' : ''}${hit ? ' in-range' : ''}${dead ? ' dead' : ''}" data-target="${esc(u.id)}" aria-pressed="${on}" aria-label="${esc(label)}${on ? '（当前主目标）' : ''}${hit ? '（可命中）' : ''}">
        <span class="dummy-no">${esc(label)}</span><span class="dummy-tag">${tag}</span>
        ${ROBOT_SVG}
        <span class="dummy-hp"><span class="hp-bar"><i style="width:${hpPct.toFixed(1)}%"></i></span><span class="hp-num">${hpTxt}</span>${u.shield > 0 ? `<span class="shield-chip">🛡 ${fmt(u.shield)}</span>` : ''}</span>
        <span class="dummy-caption">${caption}</span>
        ${chips.length ? `<span class="target-status">${chips.slice(0, 10).join('')}${chips.length > 10 ? `<span class="status-chip">+${chips.length - 10}</span>` : ''}</span>` : ''}
      </button>`;
    }
    $('#targets').innerHTML = html;
    const hi = mode === 'ally' ? targetLabelFor(action) : (mode === 'none' ? '无需目标' : (unitById(state.enemyTargetId) || {}).name || '—');
    $('#targetReadout').textContent = hi;
    const cur = currentActorUnit();
    let rangeText = '当前：—';
    if (action && cur) {
      const main = state.ultPhase === 'targeting' ? (isEnhanced(action) ? '二段终结技' : '终结技') : (state.selectedSkill === 'basic' ? (isEnhanced(action) ? '强化普攻' : '普攻') : (isEnhanced(action) ? '强化元素共鸣' : '元素共鸣'));
      rangeText = `${state.ultPhase === 'targeting' ? '终结技目标' : '当前'}：${cur.name} · ${main}「${action.name || ''}」· ${targetLabelFor(action)}`;
    } else if (state.snap && state.snap.ended) rangeText = '战斗已结束';
    $('#rangeHint').textContent = rangeText;
  }
  function renderTeam() {
    const snap = state.snap; if (!snap) return;
    const units = allyUnits().slice().sort((a, b) => (state.slotByUnitId[a.id] != null ? state.slotByUnitId[a.id] : a.position) - (state.slotByUnitId[b.id] != null ? state.slotByUnitId[b.id] : b.position));
    const alive = units.filter(u => u.alive);
    state.ultOrder = alive.map(u => u.id);
    const cur = currentActorId();
    const action = selectedAction();
    const mode = targetModeOf(action);
    const allyHit = new Set(mode === 'ally' ? hitIdsFor(action) : []);
    $('#teamRow').innerHTML = units.map((u, orderIdx) => {
      const slotIdx = state.slotByUnitId[u.id] != null ? state.slotByUnitId[u.id] : (orderIdx);
      const m = resolveMember(slotIdx) || {};
      const isCur = u.id === cur;
      const dead = !u.alive;
      const isAllyHit = allyHit.has(u.id);
      const isAllySel = mode === 'ally' && u.id === state.allyTargetId;
      const ultIdx = alive.findIndex(x => x.id === u.id);
      const ui = dead ? { exists: false, playable: false, main: '终结技', sub: '已倒下', cls: ' pending', title: '已倒下', key: '' } : ultUi(u, ultIdx < 0 ? orderIdx : ultIdx);
      const modeTxt = m.modeInfo ? ` · ${m.modeInfo.short || m.modeInfo.label}` : '';
      const tag = isCur ? (state.awaiting && state.awaiting.reason === 'extraTurn' ? '额外回合' : '当前行动') : dead ? '已倒下' : '等待行动';
      const badge = m.override ? '<span class="mini-badge custom">覆盖中</span>' : (m.isCustom ? '<span class="mini-badge custom">临时</span>' : '');
      const hpPct = u.maxHp ? Math.max(0, Math.min(100, u.hp / u.maxHp * 100)) : 0;
      const buffsHtml = dead ? '' : renderBuffs(u);
      const allyTag = isAllyHit ? `<span class="ally-pick-tag">${isAllySel ? '我方已选' : '友方目标'}</span>` : '';
      return `<div class="member${isCur ? ' current' : ''}${dead ? ' dead' : ''}${isAllyHit ? ' ally-target' : ''}${isAllySel ? ' ally-selected' : ''}${m.isCustom ? ' custom' : ''}" data-slot="${slotIdx + 1}" data-ally-id="${esc(u.id)}" title="${esc(u.name)}：点选我方目标">
        <div class="member-head"><span class="slot-badge">${slotIdx + 1}</span><span class="member-name">${esc(u.name)}</span>${badge}${allyTag}<span class="member-role">${esc(m.roleLabel || '')} · ${esc(ELEMENT_LABEL[u.element] || u.element || '')}${esc(modeTxt)}</span></div>
        <div class="member-body"><div class="portrait" title="${esc(u.name)} 立绘">${String(u.id).startsWith('custom:') ? '' : `<img src="${portraitSrc(u.id)}" alt="" loading="lazy" onerror="this.remove()">`}<span class="portrait-mark">${esc(m.mark || String(u.name || '?').slice(0, 1))}</span><span class="portrait-label">立绘头像</span></div>
          <button type="button" class="ult-btn${ui.cls}" data-ult="${esc(u.id)}" title="${esc(ui.title)}" aria-label="${esc(ui.title)}，按 ${ui.key}"${dead ? ' disabled' : ''}><span class="ult-main">${esc(ui.main)}</span><span class="ult-sub">${esc(ui.sub)}</span>${ui.key ? `<span class="key-badge">${ui.key}</span>` : ''}</button></div>
        <div class="hp-row" title="生命 ${fmt(u.hp)} / ${fmt(u.maxHp)}"><span class="hp-label">生命</span><span class="hp-bar"><i style="width:${hpPct.toFixed(1)}%"></i></span><span class="hp-num">${fmt(u.hp)} / ${fmt(u.maxHp)}</span></div>
        <div class="member-foot"><span>速度 ${Number(u.speed).toFixed(0)}</span>${u.shield > 0 ? `<span class="shield-chip">🛡 ${fmt(u.shield)}</span>` : ''}<span class="actor-tag">${tag}</span></div>
        ${renderResourceRows(u)}
        ${buffsHtml}
      </div>`;
    }).join('');
    // 召唤物/共生灵等独立 strip（不占 4 人位）
    let strip = $('#summonStrip');
    const summons = (snap.units || []).filter(u => u.side === 'ally' && u.kind !== 'character' && u.alive);
    if (summons.length) {
      if (!strip) { strip = document.createElement('div'); strip.id = 'summonStrip'; strip.className = 'summon-strip'; const row = $('#teamRow'); row.parentNode.insertBefore(strip, row.nextSibling); }
      strip.innerHTML = `<span class="summon-label">召唤物 / 共生灵</span>` + summons.map(u => `<span class="summon-card" data-unit-id="${esc(u.id)}"><b>${esc(u.name)}</b><span>${u.infiniteHp ? '∞' : fmt(u.hp) + ' / ' + fmt(u.maxHp)}</span>${renderBuffs(u)}</span>`).join('');
    } else if (strip) strip.remove();
  }
  function renderResonance() {
    const r = state.snap && (state.snap.resonance || state.snap.resources) || {};
    const idx = Number(r.index != null ? r.index : (r.resonanceIndex || 0));
    const cap = Number(r.cap != null ? r.cap : (r.resonanceCap || 5));
    $('#resonancePips').innerHTML = Array.from({ length: Math.max(1, cap) }, (_, i) => `<span class="pip${i < idx ? ' on' : ''}">${i < idx ? '▲' : '△'}</span>`).join('');
    $('#resReadout').textContent = String(idx);
    const rule = $('.res-rule'); if (rule) rule.textContent = `技能各自消耗 / 回复 · 上限 ${cap}`;
  }
  function renderActionPanel() {
    const cur = currentActorUnit(); const isChar = Boolean(cur);
    const targeting = state.ultPhase === 'targeting' && Boolean(state.ultPrep);
    $('#actionArea').classList.toggle('ult-targeting', targeting);
    function setButton(kind, info) {
      const isBasic = kind === 'basic';
      const mainEl = isBasic ? $('#basicMain') : $('#resMain');
      const subEl = isBasic ? $('#basicSub') : $('#resSub');
      const badgeEl = isBasic ? $('#basicBadge') : $('#resBadge');
      const btn = isBasic ? $('#btnBasic') : $('#btnResonance');
      const base = isBasic ? '普攻' : '元素共鸣';
      const enh = info && isEnhanced(info);
      mainEl.textContent = enh ? `强化${base}` : base;
      subEl.textContent = info ? (info.name || (enh ? '强化技能' : '技能')) : '当前不可用';
      badgeEl.hidden = !enh;
      btn.classList.toggle('enhanced', Boolean(enh));
      btn.classList.toggle('selected', Boolean(isChar) && state.selectedSkill === kind && !targeting);
      btn.classList.toggle('disabled', !isChar || !info || !info.playable);
      btn.setAttribute('aria-disabled', String(!isChar || !info || !info.playable));
      btn.title = info ? `${enh ? '强化' : ''}${base}「${info.name || ''}」${info.playable ? '' : ' · ' + (info.reason || '不可用')}（${isBasic ? 'Q' : 'E'}）—— 单击只切换` : `${base}（${isBasic ? 'Q' : 'E'}）—— 当前不可用`;
    }
    setButton('basic', state.actions.basic); setButton('resonance', state.actions.resonance);
    const active = state.actions[state.selectedSkill];
    const confirmBtn = $('#btnConfirm'); const label = $('#confirmLabel');
    if (targeting) {
      // 终结技目标阶段由 #ultExecBtn 执行；隐藏常规确认条
      confirmBtn.classList.add('disabled'); confirmBtn.setAttribute('aria-disabled', 'true');
    } else if (!isChar) {
      confirmBtn.classList.add('disabled'); confirmBtn.setAttribute('aria-disabled', 'true');
      label.textContent = state.snap && state.snap.ended ? '战斗已结束' : '等待下一次行动';
    } else if (!active) {
      confirmBtn.classList.remove('disabled'); confirmBtn.setAttribute('aria-disabled', 'false');
      label.textContent = '当前没有可用技能 · 空格跳过本回合（仍 tick / AV 重置）';
      confirmBtn.title = '当前角色没有可执行技能；按空格或点击可跳过本回合';
    } else if (!active.playable) {
      confirmBtn.classList.add('disabled'); confirmBtn.setAttribute('aria-disabled', 'true');
      label.textContent = `无法执行：${active.reason || '不可用'}`;
      confirmBtn.title = active.reason || '当前技能不可用';
    } else {
      confirmBtn.classList.remove('disabled'); confirmBtn.setAttribute('aria-disabled', 'false');
      const base = state.selectedSkill === 'basic' ? '普攻' : '元素共鸣';
      const main = isEnhanced(active) ? `强化${base}` : base;
      label.textContent = `执行「${main}」→ ${targetLabelFor(active)}`;
      confirmBtn.title = `执行「${main}」「${active.name || ''}」（空格 / Enter）`;
    }
    if (targeting) {
      const p = state.ultPrep; const a = p.action;
      const main = isEnhanced(a) ? '二段终结技' : '终结技';
      $('#ultExecLabel').textContent = `执行${main}「${a.name || ''}」→ ${targetLabelFor(a)}`;
      $('#ultExecBtn').title = `执行${main}「${a.name || ''}」（空格 / Enter）`;
      const mode = targetModeOf(a);
      $('#ultExecHint').textContent = mode === 'none' ? '该终结技无需选择目标' : mode === 'ally' ? 'A / D 或点击队员选择友方目标 · 高亮 = 可选' : (String(a.targetType || '').toLowerCase() === 'single' ? 'A / D 或点击木桩选择终结技目标' : 'A / D 或点击木桩选择主目标 · 高亮 = 可命中');
    }
  }
  function renderTimeline() {
    const snap = state.snap; if (!snap) return;
    const seq = (snap.turnOrder || []).slice(0, 8);
    $('#timeline').innerHTML = seq.map((it, i) => {
      const u = unitById(it.unitId) || {};
      const isDummy = u.side === 'enemy' || u.kind === 'dummy';
      const isSummon = u.kind === 'summon' || u.isSummon;
      const cur = i === 0 && state.awaiting;
      const av = cur ? '当前行动 · 0 行动值' : `距行动 ${Math.round(Number(it.av) || 0)} 行动值`;
      const slot = isDummy ? '桩' : isSummon ? '召' : (state.slotByUnitId[it.unitId] != null ? state.slotByUnitId[it.unitId] + 1 : '·');
      return `<div class="tl-card${cur ? ' current' : ''}${isDummy ? ' dummy' : ''}"><span class="tl-slot">${slot}</span><div class="tl-main"><span class="tl-name">${esc(it.name || u.name || it.unitId)}</span><span class="tl-av">${av}${isDummy ? ' · 木桩' : ''}</span></div></div>`;
    }).join('');
    if (state.awaiting) {
      const u = currentActorUnit();
      $('#tlCurrent').textContent = u ? `当前行动：${u.name}（${state.slotByUnitId[u.id] != null ? (state.slotByUnitId[u.id] + 1) + ' 号位' : ''}${state.awaiting.reason === 'extraTurn' ? ' · 额外回合' : ''}）` : '当前行动：—';
    } else if (snap.ended) $('#tlCurrent').textContent = `战斗已结束 · ${snap.outcome === 'allyWin' ? '敌方全灭' : snap.outcome === 'allyLose' ? '我方全灭' : '达到轮数上限'}`;
    else $('#tlCurrent').textContent = '当前行动：—';
  }
  function renderLog() {
    const snap = state.snap; if (!snap) return;
    const list = snap.actionHistory || [];
    $('#logCount').textContent = `${list.length} 步`;
    if (!list.length) { $('#logChips').innerHTML = '<span class="log-empty">还没有行动 —— 先按 Q / E 切换技能，再按空格或「执行」出手</span>'; return; }
    const shown = list.slice(-7);
    const prefix = list.length > 7 ? '<span class="log-empty">…</span>' : '';
    $('#logChips').innerHTML = prefix + shown.map((a, i) => {
      const idx = list.length - shown.length + i + 1;
      const isDummy = a.isDummy || /^dummy-/.test(a.actorId || '');
      if (isDummy) return `<span class="log-chip dummy"><b>${idx}</b>${esc(a.actorName || '木桩')} · 木桩行动</span>`;
      const tags = [];
      if (a.actionKind === 'insert') tags.push('插队');
      else if (a.trigger === 'follow_up') tags.push('追击');
      else if (a.trigger === 'counter') tags.push('反击');
      else if (a.trigger === 'extra') tags.push('额外');
      const dmg = a.damage ? ` <span class="log-dmg">${fmt(a.damage)}</span>` : '';
      return `<span class="log-chip${a.actionKind === 'insert' ? ' instant' : ''}"><b>${idx}</b>${esc(a.actorName || a.actorId || '')} · ${esc(a.skillName || a.skillKey || '')}${tags.length ? ` <span class="tag-instant">${tags[0]}</span>` : ''}${dmg}</span>`;
    }).join('');
  }
  function flushFloats() {
    if (!state.pendingFloats.length) return;
    const list = state.pendingFloats.splice(0, Math.min(state.pendingFloats.length, 60));
    list.forEach((f, i) => {
      const sel = `.dummy[data-target="${CSS.escape(String(f.targetId))}"], .member[data-ally-id="${CSS.escape(String(f.targetId))}"], .summon-card[data-unit-id="${CSS.escape(String(f.targetId))}"]`;
      let card = null; try { card = document.querySelector(sel); } catch { card = null; }
      if (!card) return;
      const el = document.createElement('span');
      el.className = `fx-float ${f.cls}`; el.textContent = f.text; el.style.setProperty('--fx-color', f.color); el.style.animationDelay = `${Math.min(i * 28, 500)}ms`;
      card.appendChild(el);
      setTimeout(() => el.remove(), 1250 + Math.min(i * 28, 500));
      card.classList.remove('hit-flash', 'heal-flash');
      void card.offsetWidth;
      card.classList.add(f.cls.includes('heal') || f.cls.includes('shield') ? 'heal-flash' : 'hit-flash');
      setTimeout(() => card.classList.remove('hit-flash', 'heal-flash'), 580);
    });
  }
  function renderAll() {
    if (state.view === 'setup') { renderSetup(); return; }
    if (state.view === 'query') return;
    const b = state.battle; if (!b) { switchView('setup'); return; }
    renderControls(); renderTargets(); renderTeam(); renderResonance(); renderActionPanel(); renderTimeline(); renderLog(); flushFloats();
  }

  /* ================= 结算（真实账本 + 来源拆分） ================= */
  const SOURCE_COLORS = ['#3b6fe0', '#e8590c', '#2f9e44', '#7048e8', '#d6336c', '#0c8599', '#f08c00', '#5c7cfa', '#ae3ec9', '#12b886', '#fa5252', '#4c6ef5', '#82c91e', '#f76707', '#7950f2', '#be4bdb'];
  function shareHtml(share, cls) {
    if (share === null || share === undefined) return '<span class="zero">—</span>';
    const width = Math.max(0, Math.min(100, share));
    return `<div class="share-line"><div class="share-bar ${cls}"><i style="width:${width.toFixed(1)}%"></i></div><span class="share-num">${share.toFixed(1)}%</span></div>`;
  }
  function buildResultData() {
    const b = state.battle; if (!b) return null;
    const s = b.snapshot();
    const ledger = b.damageLedger;
    const bySource = (ledger && ledger.bySource ? ledger.bySource() : s.ledger && s.ledger.bySource || []).slice().sort((a, c) => c.value - a.value);
    const byActor = (ledger && ledger.byActor ? ledger.byActor() : s.ledger && s.ledger.byActor || []);
    const byTarget = (ledger && ledger.byTarget ? ledger.byTarget() : s.ledger && s.ledger.byTarget || []);
    const instances = (ledger && ledger.instances || []).slice();
    const allUnits = s.units || [];
    const teamU = allyUnits(s).slice().sort((a, c) => (state.slotByUnitId[a.id] != null ? state.slotByUnitId[a.id] : a.position) - (state.slotByUnitId[c.id] != null ? state.slotByUnitId[c.id] : c.position));
    const allyIdSet = new Set(teamU.map(u => u.id));
    const acts = s.actionHistory || [];
    const turnActs = acts.filter(a => a.actionKind === 'turn' && allyIdSet.has(a.actorId));
    const insertActs = acts.filter(a => a.actionKind === 'insert' && allyIdSet.has(a.actorId));
    const rounds = Math.max(1, Math.ceil(turnActs.length / Math.max(1, teamU.length)));
    const total = bySource.reduce((n, x) => n + (Number(x.value) || 0), 0);
    const totalHp = bySource.reduce((n, x) => n + (Number(x.hpDamage) || 0), 0);
    const totalShieldAbs = bySource.reduce((n, x) => n + (Number(x.shieldAbsorbed) || 0), 0);
    const totalHeal = Object.values(state.healByActor).reduce((n, x) => n + Number(x || 0), 0);
    const totalShield = Object.values(state.shieldByActor).reduce((n, x) => n + Number(x || 0), 0);
    const totalSurv = totalHeal + totalShield;
    const avgDpr = total / rounds;
    const gen = avgDpr >= 90000 ? 'G3' : avgDpr >= 45000 ? 'G2' : 'G1';
    const actorNames = {}; byActor.forEach(x => { actorNames[x.key] = x.name; });
    const actorDmg = {}; byActor.forEach(x => { actorDmg[x.key] = Number(x.value) || 0; });
    const byActorSource = {};
    for (const inst of instances) {
      const aid = inst.actorId || 'unattributed';
      if (!byActorSource[aid]) byActorSource[aid] = {};
      const k = inst.source || 'other';
      const cur = byActorSource[aid][k] || (byActorSource[aid][k] = { key: k, name: ADP.sourceLabel(k) || k, value: 0, hits: 0, crits: 0 });
      cur.value += Number(inst.value) || 0;
      cur.hits += 1;
      if (inst.isCrit) cur.crits += 1;
    }
    const rows = teamU.map(u => {
      const slotIdx = state.slotByUnitId[u.id] != null ? state.slotByUnitId[u.id] : (u.position - 1);
      const m = resolveMember(slotIdx) || { name: u.name, roleLabel: '', elementLabel: ELEMENT_LABEL[u.element] || u.element || '', modeLabel: '', mark: String(u.name || '?').slice(0, 1) };
      const dmg = actorDmg[u.id] || 0;
      const heal = state.healByActor[u.id] || 0;
      const shield = state.shieldByActor[u.id] || 0;
      const surv = heal + shield;
      const actionCount = turnActs.filter(a => a.actorId === u.id).length;
      return { id: u.id, name: u.name || m.name, slot: slotIdx + 1, mark: m.mark, roleLabel: m.roleLabel || '', elementLabel: m.elementLabel || ELEMENT_LABEL[u.element] || '', modeLabel: m.modeLabel || '', invest: investOf(m), dmg, heal, shield, surv, actions: actionCount, dmgShare: total > 0 ? dmg / total * 100 : null, survShare: totalSurv > 0 ? surv / totalSurv * 100 : null };
    });
    const sourceRows = bySource.map((x, i) => ({
      key: x.key, name: x.name || ADP.sourceLabel(x.key) || x.key, value: Number(x.value) || 0, hpDamage: Number(x.hpDamage) || 0, shieldAbsorbed: Number(x.shieldAbsorbed) || 0,
      hits: x.hits || 0, crits: x.crits || 0, share: total > 0 ? (Number(x.value) || 0) / total * 100 : null, color: SOURCE_COLORS[i % SOURCE_COLORS.length],
      actors: [...new Set(instances.filter(inst => inst.source === x.key && inst.actorName).map(inst => inst.actorName))],
    }));
    const actorSourceRows = rows.map(r => {
      const map = byActorSource[r.id] || {};
      const list = Object.values(map).sort((a, c) => c.value - a.value).map(x => ({ ...x, name: ADP.sourceLabel(x.key) || x.name, share: r.dmg > 0 ? x.value / r.dmg * 100 : 0 }));
      return { actorId: r.id, actorName: r.name, dmg: r.dmg, sources: list };
    });
    const dummyTurns = (s.turnHistory || []).filter(t => { const u = allUnits.find(x => x.id === (t.unitId || t.actorId)); return u && u.kind === 'dummy'; }).length;
    return { s, bySource, byActor, byTarget, sourceRows, actorSourceRows, rows, total, totalHp, totalShieldAbs, totalHeal, totalShield, totalSurv, rounds, avgDpr, gen, turnActs: turnActs.length, insertActs: insertActs.length, allActs: acts.length, instanceCount: instances.length, dummyTurns, teamSize: teamU.length, targetCount: state.targetCount };
  }
  function renderSourceBreakdown(r) {
    const host = $('#resSources'); if (!host) return;
    if (!r || !r.sourceRows.length) {
      host.innerHTML = `<div class="src-block"><div class="src-head"><h3>伤害来源拆分</h3></div><div class="src-empty">本次还没有造成伤害（没有伤害账本记录）。</div></div>`;
      return;
    }
    const bar = r.sourceRows.map(x => `<i style="width:${Math.max(0, x.share || 0).toFixed(2)}%;background:${x.color}" title="${esc(x.name)} ${fmt(x.value)} (${(x.share || 0).toFixed(1)}%)"></i>`).join('');
    let html = `<div class="src-block"><div class="src-head"><h3>伤害来源拆分</h3><span class="hint">引擎伤害账本 · 按总伤害 value 聚合（含盾吸收前的全部来源）</span></div><div class="src-stack" aria-hidden="true">${bar}</div><table class="result-table src-table"><thead><tr><th>来源</th><th>伤害</th><th>占比</th><th>次数</th><th>暴击</th><th>归属角色</th></tr></thead><tbody>`;
    html += r.sourceRows.map(x => `<tr><td><span class="src-swatch" style="background:${x.color}"></span><b>${esc(x.name)}</b></td><td class="num">${fmt(x.value)}</td><td class="share-cell">${shareHtml(x.share, 'src')}</td><td class="num">${x.hits}</td><td class="num">${x.crits || '<span class="zero">—</span>'}</td><td><span class="src-actors">${x.actors.length ? x.actors.map(a => `<span class="src-actor">${esc(a)}</span>`).join('') : '<span class="zero">—</span>'}</span></td></tr>`).join('');
    html += `</tbody></table><div class="src-char-title"><h4>各角色 · 伤害来源明细</h4><span class="hint">展开查看每名角色的来源构成（该角色伤害 = 100%）</span></div><div class="src-char-grid">`;
    html += r.actorSourceRows.map((a, idx) => {
      if (!a.sources.length) return `<details class="res-char-src"><summary><b>${esc(a.actorName)}</b><span class="zero">本次未造成伤害</span></summary><div class="src-empty small">无记录（可能只提供了治疗/护盾/辅助）</div></details>`;
      const seg = a.sources.map((x, i) => `<i style="width:${Math.max(0, x.share).toFixed(2)}%;background:${SOURCE_COLORS[(r.sourceRows.findIndex(z => z.key === x.key) >= 0 ? r.sourceRows.findIndex(z => z.key === x.key) : i) % SOURCE_COLORS.length]}"></i>`).join('');
      return `<details class="res-char-src"${idx < 2 ? ' open' : ''}><summary><b>${esc(a.actorName)}</b><span class="src-sum-dmg">${fmt(a.dmg)}</span><span class="src-sum-hint">${a.sources.length} 种来源</span></summary><div class="src-stack small">${seg}</div><table class="result-table src-mini"><thead><tr><th>来源</th><th>伤害</th><th>该角色占比</th><th>次数</th></tr></thead><tbody>${a.sources.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${fmt(x.value)}</td><td class="share-cell">${shareHtml(x.share, 'src')}</td><td class="num">${x.hits}</td></tr>`).join('')}</tbody></table></details>`;
    }).join('');
    html += `</div></div>`;
    host.innerHTML = html;
  }
  function openResult(opts = {}) {
    if (state.view !== 'battle' || !state.battle) return;
    if (state.ultPhase) return;
    refreshSnapshot();
    // task-86：手动/演示结算统一收口——按全程输出结算多核机会成本（幂等、不重复计）。
    try { if (state.battle && state.battle._finalizeTeamBalance) state.battle._finalizeTeamBalance(); } catch (e) { console.error(e); }
    const r = buildResultData(); if (!r) return;
    if (!opts.auto && r.turnActs < 1) {
      toast('还不能结算：先执行至少 1 次普攻 / 元素共鸣（终结技插队不占回合，不能单独算平均 DPR）');
      return;
    }
    state.snap = r.s || state.snap;
    $('#resGen').innerHTML = `${r.gen} <small>示例</small>`;
    $('#resDpr').textContent = fmt(r.avgDpr);
    $('#resTotal').textContent = fmt(r.total);
    $('#resRounds').textContent = `共 ${r.rounds} 轮 · ${r.turnActs} 次角色回合行动${r.insertActs ? ` · ${r.insertActs} 次插队` : ''} · ${r.instanceCount} 笔伤害`;
    $('#resTargets').textContent = `${r.targetCount} 目标`;
    const enLabel = { empty: '空能量', half: '半能量', full: '满能量' }[state.startEnergy] || state.startEnergy;
    $('#resEnergy').textContent = `开局${enLabel} · 金数档：${activeMembers().map(m => `${m.name} ${investOf(m)}`).join(' / ')}`;
    $('#resNote').textContent = `共 ${r.turnActs} 次角色回合行动${r.insertActs ? ` + ${r.insertActs} 次终结技插队` : ''}${r.dummyTurns ? ` · ${r.dummyTurns} 次木桩回合` : ''} · 治愈 ${fmt(r.totalHeal)} / 护盾 ${fmt(r.totalShield)} · 实际 HP 伤害 ${fmt(r.totalHp)} · 盾吸收 ${fmt(r.totalShieldAbs)} · 伤害实例 ${r.instanceCount} 笔 · 木桩不攻击（除非开启测试木桩）；敌人位按各自 kit 行动`;
    $('#resRows').innerHTML = r.rows.map(m => `<tr>
      <td><div class="who"><span class="slot-badge">${m.slot}</span><b>${esc(m.name)}</b><span class="mini-badge" title="该角色独立金数档">${esc(m.invest || '')}</span><span class="hint">${esc(m.roleLabel)} · ${esc(m.elementLabel)}${m.modeLabel ? ` · ${esc(m.modeLabel)}` : ''}</span></div></td>
      <td class="num">${fmt(m.dmg)}</td>
      <td class="share-cell">${shareHtml(m.dmgShare, 'dmg')}</td>
      <td class="num">${m.heal ? fmt(m.heal) : '<span class="zero">—</span>'}</td>
      <td class="num">${m.shield ? fmt(m.shield) : '<span class="zero">—</span>'}</td>
      <td class="share-cell">${shareHtml(m.survShare, 'surv')}</td>
      <td class="num">${m.actions}</td>
    </tr>`).join('');
    renderSourceBreakdown(r);
    const modal = $('#resultModal'); modal.hidden = false;
    document.body.style.overflow = 'hidden';
    state.resultOpen = true;
    const btn = $('#modalClose'); if (btn) btn.focus();
  }
  function closeResult() {
    const el = $('#resultModal'); if (!el) return;
    el.hidden = true; document.body.style.overflow = '';
    state.resultOpen = false;
    const ae = document.activeElement; if (ae && ae.blur && el.contains(ae)) ae.blur();
  }
  function runDemoResult() {
    if (state.demoRunning) return;
    state.demoRunning = true; state.demoQuiet = true;
    try {
      state.invest = '0+1';
      state.team = SAMPLE_TEAM_IDS.map(id => makeTeamEntry(id)).filter(Boolean);
      state.dummyAttack = false; state.dummyFinite = false; state.dummyShield = false;
      state.enemySlots = ['', '', '', '', ''];
      state.targetCount = 5; state.startEnergy = 'full';
      startBattle({ force: true });
      let guard = 0;
      while (state.battle && state.snap && !state.snap.ended && guard < 36) {
        guard++;
        // ready ultimates (insert, no turn) — cast one per ally per loop if playable
        for (const u of allyUnits().filter(x => x.alive)) {
          let list = [];
          try { list = state.battle.availableActions(u.id) || []; } catch { list = []; }
          const ult = pickUltAction(list);
          if (ult && ult.playable) {
            const mode = targetModeOf(ult); let target = '';
            if (mode === 'enemy') { const es = enemyUnits(); target = es[0] ? es[0].id : ''; }
            else if (mode === 'ally') { const ti = safeTargetInfo(u.id, ult.skillKey); target = (ti && ti.validTargets || [])[0] || u.id; }
            let r; try { r = state.battle.performPlayerAction({ actor: u.id, skillKey: ult.skillKey, target: target || undefined, insert: true }); } catch { r = null; }
            if (r && r.ok) { drainEvents({ quiet: true }); refreshSnapshot(); }
            if (state.snap && state.snap.ended) break;
          }
        }
        if (!state.battle || !state.snap || state.snap.ended) break;
        const aw = state.awaiting; if (!aw) break;
        let acts = [];
        try { acts = state.battle.availableActions(aw.actorId) || []; } catch { acts = []; }
        const rAct = pickSlotAction(acts, 'resonance'); const bAct = pickSlotAction(acts, 'basic');
        let chosen = null;
        if (rAct && rAct.playable && (isEnhanced(rAct) || guard % 3 === 0)) chosen = rAct;
        if (!chosen && bAct && bAct.playable) chosen = isEnhanced(bAct) ? bAct : null;
        if (!chosen && bAct && bAct.playable) chosen = bAct;
        if (!chosen && rAct && rAct.playable) chosen = rAct;
        if (!chosen) break;
        const mode = targetModeOf(chosen); let target = '';
        if (mode === 'enemy') { const es = enemyUnits(); target = es[0] ? es[0].id : ''; }
        else if (mode === 'ally') { const ti = safeTargetInfo(aw.actorId, chosen.skillKey); target = (ti && ti.validTargets || [])[0] || aw.actorId; }
        let r; try { r = state.battle.performPlayerAction({ actor: aw.actorId, skillKey: chosen.skillKey, target: target || undefined }); } catch { r = null; }
        if (!r || !r.ok) break;
        drainEvents({ quiet: true }); refreshSnapshot();
      }
    } catch (e) {
      console.error('demo failed', e);
      toast('自动演示失败：' + (e && e.message || e));
    }
    state.demoQuiet = false; state.demoRunning = false; state.demoEnding = true;
    state.pendingFloats = [];
    try { openResult({ auto: true }); } catch (e) { console.error(e); toast('结算失败：' + (e && e.message || e)); }
  }

  /* ================= 配置页交互 ================= */
  function configForInvest(id, invest) {
    const raw = charRaw(id); const val = invest && invest !== '自定义' ? invest : '0+1';
    const tier = INVEST ? INVEST.parseTier(val) : null;
    const bits = String(val).split('+');
    const ei = tier ? tier.eidolon : Math.max(0, Math.min(6, Number(bits[0]) || 0));
    const wj = tier ? tier.weaponRank : Math.max(0, Math.min(5, Number(bits[1]) || 0));
    const caps = LOAD.skillCapsFor(id, ei) || { basic: 10, resonance: 10, ultimate: 10 };
    return { eidolon: ei, weaponId: wj === 0 ? null : (raw && raw.signatureWeapon) || null, weaponTier: wj >= 1 ? wj : 1, skillLevels: { basic: Math.min(10, caps.basic), resonance: Math.min(10, caps.resonance), ultimate: Math.min(10, caps.ultimate) }, gear: 'default' };
  }
  // task-56：每个角色独立金数档。entry.invest 是显式标签；手动改配装/逐件编辑记为「自定义」。
  function investOf(member) {
    if (!member) return '';
    if (member.isCustom) return '自定义';
    const explicit = member.entry?.invest ?? member.pick?.invest;
    if (INVEST_TIERS.includes(explicit)) return explicit;
    const cfg = member.entry?.config || member.config || null;
    if (!cfg) return '0+1';
    if (INVEST) return INVEST.tierForConfig(cfg) || '自定义';
    const label = `${Number(cfg.eidolon) || 0}+${cfg.weaponId ? (Number(cfg.weaponTier) || 1) : 0}`;
    return INVEST_TIERS.includes(label) ? label : '自定义';
  }
  function investSummary() {
    const members = activeMembers();
    if (!members.length) return INVEST_TIERS.includes(state.invest) ? `全员 ${state.invest}` : '逐人金数';
    const labels = members.map(investOf);
    if (labels.every(x => x === labels[0]) && INVEST_TIERS.includes(labels[0])) return `全员 ${labels[0]}`;
    return `逐人 ${labels.join(' / ')}`;
  }
  function syncGlobalInvest() {
    const members = activeMembers();
    if (!members.length) {
      if (!INVEST_TIERS.includes(state.invest) && state.invest !== '自定义') state.invest = '0+1';
      return;
    }
    const labels = members.map(investOf);
    state.invest = labels.every(x => x === labels[0] && INVEST_TIERS.includes(x)) ? labels[0] : '自定义';
  }
  function makeTeamEntry(id) {
    const entry = rosterEntry(id); if (!entry) return null;
    const meta = memberMeta(entry);
    if (meta.isCustom) return { id };
    const mode = meta.modes.length ? meta.modes[0].id : '';
    const tier = INVEST_TIERS.includes(state.invest) ? state.invest : '0+1';
    return { id, mode, config: configForInvest(id, tier), invest: tier };
  }
  function addOrRemoveRoster(id) {
    const entry = rosterEntry(id); if (!entry) return;
    const meta = memberMeta(entry);
    const existing = state.team.findIndex(t => t && t.id === id);
    if (existing >= 0) {
      if (state.activeSlot !== null && state.activeSlot !== undefined && state.activeSlot !== existing) {
        const target = state.activeSlot; const moving = state.team[existing]; const next = state.team.slice();
        next[existing] = next[target]; next[target] = moving;
        if (!withTeam(next)) return;
        state.activeSlot = null; dropBattle(); renderSetup(); toast(`${meta.name} 已换到 ${target + 1} 号位`); return;
      }
      state.team[existing] = null; state.activeSlot = null; dropBattle(); renderSetup(); toast(`已把 ${meta.name} 移出队伍`); return;
    }
    let slot = state.activeSlot;
    if (slot === null || slot === undefined) slot = state.team.findIndex(t => !t);
    if (slot < 0) { toast('队伍已满 4 人：先点一个队员位选中，再点角色卡替换；或先点 × 移除'); return; }
    const next = state.team.slice(); next[slot] = makeTeamEntry(id);
    if (!withTeam(next)) return;
    state.activeSlot = null; dropBattle(); renderSetup(); toast(`${meta.name} 已入队 · ${slot + 1} 号位`);
  }
  function removeFromSlot(i) { const mem = resolveMember(i); state.team[i] = null; state.activeSlot = null; dropBattle(); renderSetup(); if (mem) toast(`已移除 ${mem.name}`); }
  function selectSlot(i) { state.activeSlot = state.activeSlot === i ? null : i; renderTeamSlots(); }
  function setModeFor(id, modeId, slotIndex = null) {
    const entry = rosterEntry(id); if (!entry) return;
    const meta = memberMeta(entry); if (!meta.modes.some(m => m.id === modeId)) return;
    state.modeChoice[id] = modeId;
    const idx = slotIndex !== null ? slotIndex : state.team.findIndex(t => t && t.id === id);
    if (idx >= 0 && state.team[idx]) state.team[idx].mode = modeId;
    dropBattle(); renderSetup();
    const mm = meta.modes.find(m => m.id === modeId);
    toast(`${meta.name} 模态 → ${mm ? mm.label : modeId}`);
  }
  function fillSampleTeam() {
    state.activeSlot = null; state.invest = '0+1';
    state.team = SAMPLE_TEAM_IDS.map(id => makeTeamEntry(id)).filter(Boolean);
    syncGlobalInvest();
    dropBattle(); renderSetup(); toast('已填入示例队伍（全员 0+1 默认配装）');
  }
  function clearTeam() { state.team = [null, null, null, null]; state.activeSlot = null; dropBattle(); renderSetup(); toast('已清空队伍'); }
  function applyInvest(val) {
    if (!/^\d+\+\d+$/.test(String(val))) return;
    state.invest = val;
    state.team = state.team.map(t => {
      if (!t) return t;
      const entry = rosterEntry(t.id); if (!entry || entry.isCustom) return t;
      return { ...t, config: configForInvest(t.id, val), invest: val };
    });
    syncGlobalInvest();
    dropBattle(); renderSetup();
    toast(`全员金数档 → ${val}（逐人档可在下方配装区单独改）`);
  }
  function applyInvestForSlot(slot, val) {
    if (!INVEST_TIERS.includes(val) || state.demoRunning) return;
    const entry = state.team[slot]; if (!entry) return;
    const roster = rosterEntry(entry.id); if (!roster || roster.isCustom) return;
    const mem = resolveMember(slot);
    entry.config = configForInvest(entry.id, val);
    entry.invest = val;
    syncGlobalInvest();
    dropBattle(); renderSetup();
    toast(`${mem ? mem.name : entry.id} 金数档 → ${val}（${investSummary()}）`);
  }
  function changeCountOrEnergy(kind, val) {
    if (state.demoRunning) return;
    if (kind === 'count') state.targetCount = Number(val); else state.startEnergy = val;
    renderControls();
    if (state.view === 'battle') { startBattle({ force: true }); toast('已按新设置重开模拟'); }
  }
  function handleBattleClick(e) {
    const ult = e.target.closest('[data-ult]'); if (ult) { e.stopPropagation(); beginUltimate(ult.dataset.ult); return; }
    const mem = e.target.closest('.member[data-ally-id]');
    if (mem) {
      const targeting = state.ultPhase === 'targeting';
      const action = targeting ? (state.ultPrep && state.ultPrep.action) : state.actions[state.selectedSkill];
      const actorId = targeting ? (state.ultPrep && state.ultPrep.actorId) : currentActorId();
      if (action && targetModeOf(action) === 'ally' && actorId) {
        const ti = safeTargetInfo(actorId, action.skillKey);
        const valid = ti && ti.validTargets || allyUnits().map(u => u.id);
        if (valid.includes(mem.dataset.allyId)) { state.allyTargetId = mem.dataset.allyId; renderAll(); }
      }
    }
  }
  function handleBattleKey(e) {
    if (state.view !== 'battle') return;
    if (state.demoRunning || state.ultPhase === 'cinematic' || state.ultPhase === 'resolving') {
      if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); return;
    }
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (state.ultPhase === 'targeting') {
      if (k === 'escape') { e.preventDefault(); cancelUltimate(); return; }
      if (k === 'a') { e.preventDefault(); cycleTarget(-1); return; }
      if (k === 'd') { e.preventDefault(); cycleTarget(1); return; }
      if (k === ' ' || k === 'enter') { e.preventDefault(); if (document.activeElement && document.activeElement.id === 'ultCancelBtn') { document.activeElement.click(); return; } confirmUltimate(); return; }
      return;
    }
    const interactive = e.target && e.target.closest && e.target.closest('button, a, input, textarea, select, [role="button"]');
    if ((k === ' ' || k === 'enter') && interactive) {
      const btn = e.target.closest('button');
      if (btn) { e.preventDefault(); if (!btn.disabled) btn.click(); }
      return;
    }
    if (k === 'q') { e.preventDefault(); selectSkill('basic'); }
    else if (k === 'e') { e.preventDefault(); selectSkill('resonance'); }
    else if (['1', '2', '3', '4'].includes(k)) { e.preventDefault(); const id = (state.ultOrder || [])[Number(k) - 1]; if (id) beginUltimate(id); }
    else if (k === 'a') { e.preventDefault(); cycleTarget(-1); }
    else if (k === 'd') { e.preventDefault(); cycleTarget(1); }
    else if (k === ' ' || k === 'enter') { e.preventDefault(); executeSelected(); }
  }
  function bindEvents() {
    $$('.main-tab').forEach(b => b.addEventListener('click', () => {
      const nav = b.dataset.nav;
      if (nav === 'query') switchView('query'); else if (nav === 'team') { if (state.view === 'battle' && state.battle) switchView('battle'); else switchView('setup'); }
      else toast('本页演示「查询角色 → 队伍模拟战」入口；其余页面沿用现有 DCCH。');
    }));
    $('#entryStart').addEventListener('click', () => switchView('setup'));
    $('#roleFilters').addEventListener('click', e => { const b = e.target.closest('.filter-btn'); if (!b) return; state.filter = b.dataset.filter; renderFilters(); renderRoster(); });
    $('#rosterGrid').addEventListener('click', e => {
      if (e.detail > 1) return;
      const mode = e.target.closest('[data-mode-pick]');
      if (mode) { e.stopPropagation(); setModeFor(mode.dataset.modePick, mode.dataset.modeId); return; }
      const card = e.target.closest('.roster-card'); if (card) addOrRemoveRoster(card.dataset.rosterId);
    });
    $('#rosterGrid').addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-mode-pick]')) return;
      const card = e.target.closest('.roster-card'); if (card) { e.preventDefault(); addOrRemoveRoster(card.dataset.rosterId); }
    });
    $('#teamSlots').addEventListener('click', e => {
      const lo = e.target.closest('[data-slot-loadout]'); if (lo) { e.stopPropagation(); openLoadoutForSlot(Number(lo.dataset.slotLoadout), lo.dataset.tab || 'basic'); return; }
      const tm = e.target.closest('[data-team-mode]'); if (tm) { e.stopPropagation(); setModeFor(state.team[Number(tm.dataset.teamMode)].id, tm.dataset.modeId, Number(tm.dataset.teamMode)); return; }
      const rm = e.target.closest('[data-remove-slot]'); if (rm) { e.stopPropagation(); removeFromSlot(Number(rm.dataset.removeSlot)); return; }
      const slot = e.target.closest('[data-team-slot]'); if (slot) selectSlot(Number(slot.dataset.teamSlot));
    });
    const loOverview = $('#loadoutOverview');
    if (loOverview) loOverview.addEventListener('click', e => {
      const b = e.target.closest('[data-loadout-open]'); if (!b) return;
      e.stopPropagation();
      openLoadoutForSlot(Number(b.dataset.slot), b.dataset.tab || 'basic');
    });
    $('#wsBar').addEventListener('click', e => {
      if (e.target.closest('[data-ws-open]')) { openWsModal(); return; }
      const rm = e.target.closest('[data-remove-temp]'); if (rm) { removeTemp(rm.dataset.removeTemp); return; }
      if (e.target.closest('[data-ws-reset]')) resetWorkspace();
    });
    $('#wsModal').addEventListener('click', e => {
      if (e.target === $('#wsModal') || e.target.closest('[data-ws-close]')) { closeWsModal(); return; }
      if (e.target.closest('[data-ws-refresh]')) { refreshWsSources(); return; }
      const add = e.target.closest('[data-ws-add]'); if (add) previewCandidate(Number(add.dataset.wsAdd));
    });
    $('#wsConflict').addEventListener('click', e => {
      if (e.target === $('#wsConflict') || e.target.closest('[data-ws-close]')) { closeConflictModal(); return; }
      const ch = e.target.closest('[data-conflict-choice]');
      if (ch && state.pendingCandidate) {
        const choice = ch.dataset.conflictChoice;
        const cand = state.pendingCandidate;
        closeConflictModal();
        if (choice === 'cancel') { state.pendingCandidate = null; state.pendingPreview = null; return; }
        applyCandidateAdd(cand, choice);
      }
    });
    $('#btnStart').addEventListener('click', () => startBattle({ force: true }));
    $('#btnSample').addEventListener('click', fillSampleTeam);
    $('#btnClear').addEventListener('click', clearTeam);
    $$('[data-count]').forEach(b => b.addEventListener('click', () => changeCountOrEnergy('count', b.dataset.count)));
    $$('[data-energy]').forEach(b => b.addEventListener('click', () => changeCountOrEnergy('energy', b.dataset.energy)));
    $$('[data-invest]').forEach(b => b.addEventListener('click', () => applyInvest(b.dataset.invest)));
    // task-56：逐人金数档（配装区每个角色一个 select；全员同档仍用上面的 [data-invest] 快捷）。
    const loOv = $('#loadoutOverview');
    if (loOv) loOv.addEventListener('change', e => {
      const sel = e.target.closest('[data-slot-invest]');
      if (sel) applyInvestForSlot(Number(sel.dataset.slotInvest), sel.value);
    });
    ['optDummyAttack', 'optDummyFinite', 'optDummyShield'].forEach(id => {
      const el = $('#' + id); if (!el) return;
      el.addEventListener('change', () => { state[{ optDummyAttack: 'dummyAttack', optDummyFinite: 'dummyFinite', optDummyShield: 'dummyShield' }[id]] = el.checked; });
    });
    // task-56：敌人逐位（每个位置一个 select；空 = 木桩）。切换后刷新图鉴 + 控件状态。
    const esg = $('#enemySlotGrid');
    if (esg) esg.addEventListener('change', e => {
      const sel = e.target.closest('[data-enemy-slot]'); if (!sel) return;
      const idx = Number(sel.dataset.enemySlot);
      state.enemySlots[idx] = sel.value || '';
      renderSetup();
      const d = sel.value ? enemyPresetDefs().find(x => x.id === sel.value) : null;
      toast(d ? `敌人位置 ${idx + 1} → ${d.ccrfCode || ''} ${d.name}（${d.tier}）；其余位置不变` : `敌人位置 ${idx + 1} → 木桩（默认）`);
    });
    $('#btnBackSetup').addEventListener('click', () => { dropBattle(); switchView('setup'); });
    $('#btnReset').addEventListener('click', () => { if (state.demoRunning) return; startBattle({ force: true }); });
    $('#btnSettle').addEventListener('click', () => openResult());
    $('#btnBasic').addEventListener('click', () => selectSkill('basic'));
    $('#btnResonance').addEventListener('click', () => selectSkill('resonance'));
    $('#btnConfirm').addEventListener('click', () => { if (state.ultPhase === 'targeting') confirmUltimate(); else executeSelected(); });
    $('#ultExecBtn').addEventListener('click', confirmUltimate);
    $('#ultCancelBtn').addEventListener('click', cancelUltimate);
    $('#targets').addEventListener('click', e => {
      const t = e.target.closest('[data-target]'); if (!t || state.demoRunning) return;
      if (state.ultPhase === 'cinematic' || state.ultPhase === 'resolving') return;
      const action = selectedAction();
      if (!action || targetModeOf(action) !== 'enemy') return;
      state.enemyTargetId = t.dataset.target;
      renderAll();
    });
    $('#teamRow').addEventListener('click', handleBattleClick);
    $('#modalClose').addEventListener('click', closeResult);
    $('#modalBackSetup').addEventListener('click', () => { closeResult(); dropBattle(); switchView('setup'); });
    $('#modalAgain').addEventListener('click', () => { closeResult(); startBattle({ force: true }); });
    $('#modalContinue').addEventListener('click', () => { closeResult(); if (state.battle) { state.view = 'battle'; switchView('battle'); } else switchView('setup'); });
    document.addEventListener('keydown', e => {
      const loadoutOpen = $('#loadoutModal') && !$('#loadoutModal').hidden;
      if (loadoutOpen) return; // editor handles its own Esc
      const resultOpen = $('#resultModal') && !$('#resultModal').hidden;
      const wsOpen = $('#wsModal') && !$('#wsModal').hidden;
      const conflictOpen = $('#wsConflict') && !$('#wsConflict').hidden;
      if (e.key === 'Escape') {
        if (resultOpen) { e.preventDefault(); closeResult(); return; }
        if (conflictOpen) { e.preventDefault(); closeConflictModal(); return; }
        if (wsOpen) { e.preventDefault(); closeWsModal(); return; }
      }
      if (resultOpen || wsOpen || conflictOpen) return;
      handleBattleKey(e);
    });
  }

  /* ================= 启动 ================= */
  function init() {
    if (!DATA || !LOAD || !SIM || !ADP || !WS || !EDIT) {
      document.body.innerHTML = '<div style="padding:32px;font:15px/1.7 sans-serif">队伍模拟战模块加载失败：缺少 sim/data.js / loadout.js / engine.js / workspace.js / adapter.js / loadout-editor.js 之一。请确认文件完整。</div>';
      return;
    }
    initWorkspace();
    state.team = SAMPLE_TEAM_IDS.map(id => makeTeamEntry(id)).filter(Boolean);
    // task-56：?enemy=anom-ccrf-601 兼容直达（放 1 号位，目标数=1，其余默认木桩）；不填=默认木桩。
    try { const ep = new URLSearchParams(location.search).get('enemy'); if (ep && enemyPresetDefs().some(d => d.id === ep)) { state.enemySlots = ['', '', '', '', '']; state.enemySlots[0] = ep; state.targetCount = 1; } } catch { /* noop */ }
    syncGlobalInvest();
    renderSetup();
    bindEvents();
    refreshWsSources();
    const params = new URLSearchParams(location.search);
    if (params.get('embedded') === '1') document.documentElement.classList.add('embedded');
    const initialView = ['setup', 'battle', 'query'].includes(params.get('view')) ? params.get('view') : 'setup';
    if (params.get('demo') === 'result') { switchView('battle'); runDemoResult(); }
    else if (initialView === 'battle') { startBattle({ force: true }); }
    else { switchView(initialView); }
  }
  init();
  // QA / 调试钩子（只读 state 引用 + 关键入口；不改玩法）
  window.__DCCH_TEAM_SIM__ = {
    version: '4.1.0-task56',
    get state() { return state; },
    startBattle, executeSelected, endTurnBySkip, selectSkill, cycleTarget, beginUltimate, confirmUltimate, cancelUltimate, openResult, closeResult, runDemoResult,
    // task-56 stable hooks（供后续队伍榜/推荐/自动化复用；不提前造榜单数据）：
    //  getRequest() → 可序列化模拟请求（team 逐人 config/invest + enemySlots + 设置 + 种子）；
    //  getResultData() → 当前战斗的真实账本汇总（与结算页同源 buildResultData）。
    getRequest: currentSimulationRequest,
    getResultData: buildResultData,
    getSnapshot: () => state.snap,
  };
})();
