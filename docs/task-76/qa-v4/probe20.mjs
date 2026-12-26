import fs from 'node:fs';
import { startServer, launchEdge, newPage, waitFor } from './qa-harness.mjs';
const server=await startServer(); const edge=await launchEdge(); let p;
try {
 p=await newPage('http://127.0.0.1:19099/team-sim/index.html'); await p.wait(2600);
 const draft={name:'爱丽丝',title:'临时测试角色',role:'主C',element:'风',weaponType:'单刀',rarity:5,tags:['团结一致'],noEnergy:false,energy:{energyMax:100},eidolons:[],weapon:{name:'试作长刀',mainStat:'攻击力 +20%',subStat:'暴击率 +10%',effect:'不生效',overrides:[]},gear:{name:'试作套装',twoPiece:'攻击 +10%',fourPiece:'不生效'},skills:[{name:'覆盖普攻',slot:'普攻',type:'单攻',details:'对指定敌方单体造成 666% 攻击力风属性伤害；+1 共鸣指数；+20 能量',energyGain:20,energyCost:0},{name:'风起',slot:'元素共鸣',type:'群攻',details:'对敌方全体造成 200% 攻击力风属性伤害',energyGain:0,energyCost:0}]};
 await p.ev(`window.__DCCH_TEAM_BRIDGE__=()=>({version:1,form:${JSON.stringify(draft)},lastCustom:null,worldId:'w',worldName:'w',worlds:[{id:'w',name:'w',builtin:false}],modeRoles:{},inherentEnabled:false});`);
 await p.ev(`document.querySelector('#btnClear').click()`); await p.wait(200);
 await p.ev(`document.querySelector('[data-ws-open]').click()`); await p.wait(400);
 await p.ev(`document.querySelector('#wsModal [data-ws-refresh]').click()`); await p.wait(1300);
 await p.ev(`document.querySelector('#wsModal [data-ws-add]').click()`); await p.wait(500);
 await p.ev(`document.querySelector('#wsConflict [data-conflict-choice="overwrite"]').click()`); await p.wait(700);
 const id=await p.ev(`window.__DCCH_TEAM_SIM__.state.roster.find(x=>x.isCustom&&x.name==='爱丽丝')?.id`);
 const team=await p.ev(`JSON.stringify(window.__DCCH_TEAM_SIM__.state.team.map(t=>t&&t.id))`);
 console.log('id',id,'team',team);
 await p.ev(`document.querySelector('#btnStart').click()`); await waitFor(()=>p.ev('window.__DCCH_TEAM_SIM__.state.view==="battle"'),6000); await p.wait(500);
 const av=await p.ev(`(()=>{const s=window.__DCCH_TEAM_SIM__.state; const id=${JSON.stringify(id)}; const acts=s.battle.availableActions(id); return {aw:s.awaiting&&s.awaiting.actorId, names:acts.map(a=>a.skillKey+':'+a.name+':'+a.kind+':'+(a.playable?'Y':'N')), aliceName:s.snap.units.find(u=>u.id===id)?.name, hasBuiltin:acts.some(a=>/初风/.test(a.name||'')), teamNames:s.team.map(t=>t&&t.id)};})()`);
 console.log(JSON.stringify(av,null,1));
 // switch to basic slot via btnBasic then execute; check which skill executes
 if (av.aw === id) { await p.ev(`document.querySelector('#btnBasic').click()`); await p.wait(250); const sel=await p.ev(`window.__DCCH_TEAM_SIM__.state.actions.basic?.name`); await p.ev(`document.querySelector('#btnConfirm').click()`); await p.wait(700); const r=await p.ev(`(()=>{const s=window.__DCCH_TEAM_SIM__.state; const xs=s.battle.damageLedger.instances.filter(i=>i.actorId===${JSON.stringify(id)}); return {sel:${JSON.stringify('')}, skills:xs.map(x=>x.skillName+':'+x.source), first:xs[0]&&Math.round(xs[0].value)};})()`); console.log('basic action name=',sel,'executed',JSON.stringify(r)); }
 p.close();
} catch(e){ console.error(e.stack); } finally { try{p&&p.close()}catch{} try{edge.kill()}catch{} server.close(); }
