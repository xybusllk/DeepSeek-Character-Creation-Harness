import fs from 'node:fs';
import { launchEdge, newPage, waitFor } from './qa-harness.mjs';
const log=[]; const emit=(k,ok,d)=>{log.push({k,ok:!!ok,detail:d==null?'':String(d)}); console.log((ok?'PASS ':'FAIL ')+k+' :: '+d);};
const edge=await launchEdge(); let p;
try {
 p=await newPage('http://127.0.0.1:19097/index.html');
 await waitFor(async()=>{try{return await p.ev("!!document.querySelector('#team-frame') && document.querySelectorAll('button.tab').length>0")}catch{return false}},12000);
 await p.wait(2500);
 const e0=await p.ev(`({title:document.title, tabs:[...document.querySelectorAll('button.tab')].map(b=>b.dataset.tab), active:[...document.querySelectorAll('.panel.active')].map(x=>x.id), frame:!!document.querySelector('#team-frame'), bridge:typeof window.__DCCH_TEAM_BRIDGE__})`);
 console.log('page', JSON.stringify(e0));
 await p.ev(`document.querySelector('button.tab[data-tab="team"]').click()`); await p.wait(2500);
 await waitFor(async()=>{try{return await p.ev(`(()=>{const f=document.querySelector('#team-frame'); return !!(f.contentWindow && f.contentWindow.__DCCH_TEAM_SIM__ && f.contentWindow.__DCCH_TEAM_SIM__.state)})()`)}catch{return false}},12000);
 const e1=await p.ev(`(()=>{const f=document.querySelector('#team-frame'); let cw=null; try{cw=f.contentWindow;}catch(e){} const has=!!(cw&&cw.__DCCH_TEAM_SIM__); const doc=cw&&cw.document; return {active:[...document.querySelectorAll('.panel.active')].map(x=>x.id), frameVisible:f.offsetParent!==null, frameRect:(()=>{const r=f.getBoundingClientRect(); return {w:Math.round(r.width),h:Math.round(r.height),top:Math.round(r.top)}})(), iframeHasHook:has, embedClass:has&&/embedded/.test(cw.document.documentElement.className), view:has?cw.__DCCH_TEAM_SIM__.state.view:null, rosterCount:has?cw.__DCCH_TEAM_SIM__.state.roster.length:null, title:doc?doc.title:null, headerHidden:doc?(()=>{const h=doc.querySelector('header, .topbar, .site-head'); return h?getComputedStyle(h).display:'n/a'})():null};})()`);
 emit('EM1 real server: 队伍模拟战 tab activates, iframe visible & team-sim booted (13 roster)', e1.frameVisible && e1.iframeHasHook && e1.embedClass && e1.view==='setup' && e1.rosterCount===13, JSON.stringify(e1));
 const e2=await p.ev(`(()=>{try{const v=window.__DCCH_TEAM_BRIDGE__(); return {version:v.version, hasForm:!!v.form, formName:v.form&&v.form.name, worlds:(v.worlds||[]).length, keys:Object.keys(v)};}catch(e){return {error:String(e)}}})()`);
 emit('EM2 real parent bridge returns draft form', e2.version===1 && e2.hasForm===true, JSON.stringify(e2).slice(0,300));
 // open workspace modal inside iframe & refresh through real bridge
 await p.ev(`(()=>{const d=document.querySelector('#team-frame').contentDocument; d.querySelector('[data-ws-open]').click();})()`); await p.wait(600);
 await p.ev(`(()=>{const d=document.querySelector('#team-frame').contentDocument; d.querySelector('#wsModal [data-ws-refresh]').click();})()`); await p.wait(2000);
 const e3=await p.ev(`(()=>{const w=document.querySelector('#team-frame').contentWindow; const d=w.document; return {modalOpen:!d.querySelector('#wsModal').hidden, text:d.querySelector('#wsModal').innerText.replace(/\\s+/g,' ').slice(0,300), cands:w.__DCCH_TEAM_SIM__.state.wsCandidates.length, warnings:w.__DCCH_TEAM_SIM__.state.wsSources&&w.__DCCH_TEAM_SIM__.state.wsSources.warnings};})()`);
 emit('EM3 workspace modal in iframe reads real parent bridge (no error)', e3.modalOpen===true && e3.cands>=0, JSON.stringify(e3).slice(0,500));
 await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-35-embed-real-server.png');
 await p.ev(`(()=>{const d=document.querySelector('#team-frame').contentDocument; d.querySelector('#wsModal [data-ws-close]').click(); d.querySelector('#btnStart').click();})()`); await p.wait(1900);
 const e4=await p.ev(`(()=>{const w=document.querySelector('#team-frame').contentWindow; const s=w.__DCCH_TEAM_SIM__.state; return {view:s.view, aw:s.awaiting&&s.awaiting.actorId, team:s.team.filter(Boolean).map(t=>t.id)};})()`);
 emit('EM4 iframe starts a real battle with default sample team', e4.view==='battle' && !!e4.aw, JSON.stringify(e4));
 await p.screenshot('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-36-embed-battle-real.png');
 const errs=(await p.errors()).filter(e=>!/favicon|Failed to load resource.*404|lazily|Password field/.test(e));
 emit('EM5 embedded main page console errors', errs.length===0, JSON.stringify(errs).slice(0,800));
 fs.writeFileSync('C:/Users/mc/Desktop/game/.tmp/qa-v4/ui-embed-results.json', JSON.stringify(log,null,2));
 p.close();
} catch(e){ console.error('ERR', e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} }
