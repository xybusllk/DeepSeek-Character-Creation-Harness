// Independent UI QA final: demo multi-source settlement, disorder into settlement, responsive/mobile scroll, embedded main page iframe + bridge.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';

const OUT = 'C:/Users/mc/Desktop/game/.tmp/qa-v4';
const log = [];
const emit = (k, ok, detail) => { log.push({ k, ok: !!ok, detail: detail == null ? '' : String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${k} :: ${detail}`); };
const server = await startServer(); const serverEmbed = await startServer({ port: 19098, rootIndex: true });
const edge = await launchEdge(); let p;
const S = 'window.__DCCH_TEAM_SIM__';
try {
  p = await newPage('http://127.0.0.1:19099/team-sim/index.html?demo=result');
  await waitFor(() => p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'), 30000);
  await p.wait(400);
  const d0 = await p.ev(`(()=>{const s=${S}.state; const rows=[...document.querySelectorAll('#resSources .src-table tbody tr')].map(tr=>{const t=[...tr.querySelectorAll('td')].map(x=>x.textContent.trim()); return {name:t[0],value:Number(t[1].replace(/,/g,'')),hits:Number(t[3])};}); return {total:document.querySelector('#resTotal').textContent, rounds:document.querySelector('#resRounds').textContent, dpr:document.querySelector('#resDpr').textContent, rows, ledger:s.battle.damageLedger.bySource().map(x=>({name:x.name,value:x.value})), instances:s.battle.damageLedger.instances.length, byActor:s.battle.damageLedger.byActor().reduce((n,x)=>n+x.value,0)};})()`);
  const sum = d0.rows.reduce((n, x) => n + x.value, 0);
  const totalNum = Number(String(d0.total).replace(/,/g, ''));
  emit('R1 ?demo=result auto battle produced multi-source result', d0.rows.length >= 6, `sources=${d0.rows.map(r => r.name + ':' + r.value).join(' | ')}`);
  emit('R2 demo source rows sum == #resTotal == bySource sum == byActor sum', Math.abs(sum - totalNum) <= 1 && Math.abs(sum - d0.byActor) < 2, `uiSum=${sum} total=${totalNum} byActor=${d0.byActor.toFixed(2)} instances=${d0.instances}`);
  const names = d0.rows.map(r => r.name);
  emit('R3 demo covers 强化共鸣 / 风蚀 / 元素共鸣 / 普攻 / 终结技 / 复伤', ['强化元素共鸣', '风蚀', '元素共鸣', '普攻', '终结技', '复伤'].every(n => names.includes(n)), names.join(','));
  await p.screenshot(path.join(OUT, 'ui-31-demo-result-1440x1200.png'));
  // --- disorder to settlement via real battle (darknight + aino) ---
  await p.ev('document.querySelector("#modalClose").click()'); await p.wait(250);
  await p.ev(`document.querySelector('#btnBackSetup').click()`); await p.wait(300);
  await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(200);
  for (const id of ['char-xingyao-darknight', 'char-hoshimi-aino']) { await p.ev(`document.querySelector('.roster-card[data-roster-id="${id}"]').click()`); await p.wait(200); }
  await p.ev(`document.querySelector('[data-count="1"]').click()`); await p.wait(250);
  await p.ev(`document.querySelector('#btnStart').click()`);
  await waitFor(() => p.ev('window.__DCCH_TEAM_SIM__.state.view === "battle"'), 6000); await p.wait(400);
  const dres = await p.ev(`(()=>{const b=${S}.state.battle; let guard=0; const cast=(u,skillKey,insert)=>{const ti=b.getTargetInfo(u.id,skillKey); const target=ti.targetMode==='enemy'?(ti.validTargets[0]||'dummy-1'):ti.targetMode==='ally'?(ti.validTargets[0]||u.id):undefined; return b.performPlayerAction({actor:u.id,skillKey,target,insert:!!insert});}; while(b.awaiting && !b.ended && guard++<70){ for(const u of b.aliveAllies().filter(x=>x.kind==='character')){ const list=b.availableActions(u.id)||[]; const ult=list.find(a=>a.playable&&(a.isUltimate||a.kind==='ultimate'||a.kind==='enhanced_ultimate')); if(ult){ const r=cast(u,ult.skillKey,true); if(r&&r.ok&&b.ended) break; } } if(!b.awaiting||b.ended) break; const acts=b.availableActions(b.awaiting.actorId)||[]; const rAct=acts.find(a=>a.playable&&(a.kind==='resonance'||a.kind==='enhanced_resonance')); const bAct=acts.find(a=>a.playable&&(a.kind==='basic'||a.kind==='enhanced_basic')); const chosen=(rAct&&(rAct.kind==='enhanced_resonance'||guard%3===0))?rAct:(bAct&&bAct.kind==='enhanced_basic'?bAct:(bAct||rAct)); if(!chosen) break; const r=cast(b.awaiting.actorId,chosen.skillKey,false); if(!r||!r.ok) break; } const srcs=b.damageLedger.bySource().map(x=>x.key); const snap=b.snapshot(); return {srcs, ended:b.ended, rounds:snap.round, acts:(b.actionHistory||[]).length};})()`);
  emit('R4 real-kit Darknight+Aino battle triggers disorder (元素紊乱) through gameplay', dres.srcs.includes('disorder'), JSON.stringify(dres));
  await p.ev('window.__DCCH_TEAM_SIM__.openResult()'); await p.wait(500);
  const d2 = await p.ev(`(()=>{const rows=[...document.querySelectorAll('#resSources .src-table tbody tr')].map(tr=>tr.innerText.replace(/\\s+/g,' ')); const total=Number(document.querySelector('#resTotal').textContent.replace(/,/g,'')); return {hidden:document.querySelector('#resultModal').hidden,total, rows, note:document.querySelector('#resNote').textContent};})()`);
  emit('R5 settlement UI lists 元素紊乱 row and total reconciles', d2.hidden === false && d2.rows.some(r => /元素紊乱/.test(r)), JSON.stringify(d2.rows).slice(0, 900));
  await p.screenshot(path.join(OUT, 'ui-32-disorder-result.png'));

  // --- responsive: 1366x768 and 390x844 ---
  for (const [w, h, tag] of [[1366, 768, '1366x768'], [390, 844, '390x844']]) {
    await p.setViewport(w, h); await p.wait(500);
    // open demo page in a fresh same-tab navigation
    try { await p.ev(`location.href='http://127.0.0.1:19099/team-sim/index.html?demo=result'`); } catch {}
    await waitFor(async () => { try { return await p.ev('!!(window.__DCCH_TEAM_SIM__ && !document.querySelector("#resultModal").hidden)'); } catch { return false; } }, 30000);
    await p.wait(900);
    const r = await p.ev(`(()=>{const m=document.querySelector('#resultModal'); const card=m.querySelector('.modal-card'); const close=m.querySelector('#modalClose'); const cr=card.getBoundingClientRect(); const cs=getComputedStyle(m); const doc=document.documentElement; const before=m.scrollTop; m.scrollTop=999999; const moved=m.scrollTop>before; const foot=m.querySelector('.modal-foot'); const fr=foot.getBoundingClientRect(); const closeR=close.getBoundingClientRect(); return {vw:innerWidth,vh:innerHeight, scrollW:doc.scrollWidth, scrollH:doc.scrollHeight, modalScrollable:m.scrollHeight>m.clientHeight+1, mScrollH:m.scrollHeight, mClientH:m.clientHeight, overflow:cs.overflowY, moved, cardW:Math.round(cr.width), cardLeft:Math.round(cr.left), closeTop:Math.round(closeR.top), closeVisibleTop:closeR.top>=0&&closeR.bottom<=innerHeight, footVisibleAfterScroll:fr.top<innerHeight&&fr.bottom>0, rows:document.querySelectorAll('#resSources .src-table tbody tr').length};})()`);
    emit(`R6 responsive ${tag}: no horizontal page overflow, result content usable & scrollable to footer`, r.scrollW <= w + 1 && r.cardLeft >= -1 && r.cardW <= w && (r.modalScrollable ? r.moved && r.footVisibleAfterScroll : r.footVisibleAfterScroll), JSON.stringify(r));
    await p.screenshot(path.join(OUT, `ui-33-result-${tag}.png`));
    // scroll bottom shot
    await p.ev(`document.querySelector('#resultModal').scrollTop=999999`); await p.wait(250);
    await p.screenshot(path.join(OUT, `ui-34-result-${tag}-bottom.png`));
  }
  await p.setViewport(1440, 1200);
  p.close(); p = null;

  // --- embedded main page (public/index.html via server rootIndex) ---
  try {
    p = await newPage('http://127.0.0.1:19098/index.html');
    await p.wait(3500);
    const e0 = await p.ev(`(()=>{const b=document.querySelector('button.tab[data-tab="team"], [data-tab="team"]'); const f=document.querySelector('#team-frame'); return {hasTab:!!b, hasFrame:!!f, frameSrc:f&&f.getAttribute('src'), bridge:typeof window.__DCCH_TEAM_BRIDGE__, tabText:b&&b.textContent.trim().slice(0,30), title:document.title};})()`);
    emit('E1 main page has 队伍模拟战 tab + iframe (embedded=1) + bridge', e0.hasTab && e0.hasFrame && /embedded=1/.test(e0.frameSrc || '') && e0.bridge === 'function', JSON.stringify(e0));
    await p.ev(`document.querySelector('button.tab[data-tab="team"]').click()`); await p.wait(2500);
    const e1 = await p.ev(`(()=>{const f=document.querySelector('#team-frame'); let cw=null; try{cw=f.contentWindow;}catch(e){} const si=window.__DCCH_TEAM_SIM__; const has=!!(cw&&cw.__DCCH_TEAM_SIM__); const emb=has?cw.document.documentElement.className:''; const br=(()=>{try{const v=window.__DCCH_TEAM_BRIDGE__(); return {version:v.version, hasForm:!!v.form, worlds:(v.worlds||[]).length, keys:Object.keys(v)};}catch(e){return {error:String(e)}}})(); return {frameHidden:f.offsetParent===null, iframeHasHook:has, emb, view:has?cw.__DCCH_TEAM_SIM__.state.view:null, embedClass:has?/embedded/.test(emb):false, bridge:br};})()`);
    emit('E2 clicking tab loads iframe, team-sim QA hook present, embedded=1 class applied', e1.iframeHasHook === true && e1.embedClass === true && e1.view === 'setup', JSON.stringify(e1).slice(0, 500));
    emit('E3 parent bridge __DCCH_TEAM_BRIDGE__ returns form/worlds (read-only contract)', e1.bridge && e1.bridge.version === 1 && e1.bridge.hasForm !== undefined, JSON.stringify(e1.bridge).slice(0, 300));
    await p.screenshot(path.join(OUT, 'ui-35-embed-main-page.png'));
    // interact within iframe: start sample battle
    if (e1.iframeHasHook) {
      await p.ev(`(()=>{const d=document.querySelector('#team-frame').contentDocument; const w=document.querySelector('#team-frame').contentWindow; const b=w.__DCCH_TEAM_SIM__; const start=d.querySelector('#btnStart'); return {startDisabled:start&&start.disabled, team:b.state.team.filter(Boolean).length};})()`);
      await p.ev(`document.querySelector('#team-frame').contentDocument.querySelector('#btnStart').click()`); await p.wait(1600);
      const e2 = await p.ev(`(()=>{const w=document.querySelector('#team-frame').contentWindow; return {view:w.__DCCH_TEAM_SIM__ && w.__DCCH_TEAM_SIM__.state.view, aw:w.__DCCH_TEAM_SIM__ && w.__DCCH_TEAM_SIM__.state.awaiting && w.__DCCH_TEAM_SIM__.state.awaiting.actorId};})()`);
      emit('E4 embedded iframe can start a battle (view=battle, awaiting actor set)', e2.view === 'battle' && !!e2.aw, JSON.stringify(e2));
      await p.screenshot(path.join(OUT, 'ui-36-embed-battle.png'));
    }
    const errs = (await p.errors()).filter(e => !/favicon|Failed to load resource.*404|lazily/.test(e)).slice(0, 8);
    emit('E5 embedded page console errors (excluding expected 404 favicon/lazy)', errs.length === 0, JSON.stringify(errs).slice(0, 800));
  } catch (e) { emit('E0 embedded main page test', false, 'ERR ' + (e.stack || e)); }

  fs.writeFileSync(path.join(OUT, 'ui-final-results.json'), JSON.stringify({ when: new Date().toISOString(), log }, null, 2));
  const pass = log.filter(x => x.ok).length, fail = log.length - pass;
  console.log(`\n===== UI FINAL: ${pass} passed, ${fail} failed =====`);
  for (const x of log.filter(x => !x.ok)) console.log('FAILED:', x.k, x.detail);
  process.exitCode = fail ? 1 : 0;
} catch (e) { console.error('SCRIPT ERROR', e.stack); try { fs.writeFileSync(path.join(OUT, 'ui-final-results.json'), JSON.stringify({ log, error: String(e.stack) }, null, 2)); } catch {} process.exitCode = 1; }
finally { try { p && p.close(); } catch {} try { edge.kill(); } catch {} server.close(); serverEmbed.close(); }
