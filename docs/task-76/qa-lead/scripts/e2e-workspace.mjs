import { startServer, launchEdge, newPage } from './e2e-harness.mjs';
const server = await startServer(); const edge = await launchEdge();
const draft = {
  name: '测试·风语', title: '临时测试角色', role: '主C', element: '风', weaponType: '单刀', rarity: 5,
  tags: ['团结一致', '异常特攻'], noEnergy: false, energy: { energyMax: 100 },
  eidolons: [{ rank: 1, name: '风起', effect: '不生效的权阶文本' }],
  weapon: { name: '试作长刀', mainStat: '攻击力 +20%', subStat: '暴击率 +10%', effect: '不生效的专武文本', overrides: [{ rank: 1, effect: 'x' }] },
  gear: { name: '试作套装', twoPiece: '攻击 +10%', fourPiece: '不生效' },
  skills: [
    { name: '逐风', slot: '普攻', type: '单攻', details: '对指定敌方单体造成 100% 攻击力风属性伤害；+1 共鸣指数；+20 能量', energyGain: 20, energyCost: 0 },
    { name: '风起', slot: '元素共鸣', type: '群攻', details: '对敌方全体造成 200% 攻击力风属性伤害，并施加 1 层风蚀，持续 2 回合；−1 共鸣指数', energyGain: 0, energyCost: 0 },
    { name: '终风', slot: '终结技', type: '群攻', details: '消耗 100 能量，对敌方全体造成 450% 攻击力风属性伤害；并使自身获得 1 个额外回合', energyGain: 0, energyCost: 100 },
    { name: '风之护', slot: '固有技能', type: '护盾', details: '为自身施加等同于生命上限 20% 的护盾，持续 2 回合；并回复 10% 生命上限的生命值' },
    { name: '风之刃', slot: '强化普攻', type: '单攻', details: '对指定敌方单体造成 180% 攻击力风属性伤害' },
    { name: '风之忆', slot: '剧情叙事', type: '辅助', details: '故事里的内容，不进战斗。' },
  ],
};
const draft2 = JSON.parse(JSON.stringify(draft)); draft2.name = '爱丽丝'; draft2.skills[0].name = '覆盖普攻'; draft2.skills[0].details = '对指定敌方单体造成 666% 攻击力风属性伤害';
const bridgeSrc = (form) => `window.__DCCH_TEAM_BRIDGE__ = () => ({version:1, form:${JSON.stringify(form)}, lastCustom:null, worldId:'w-test', worldName:'测试世界观', worlds:[{id:'w-test',name:'测试世界观',builtin:false}], modeRoles:{}, inherentEnabled:false});`;
try {
  const p = await newPage('http://127.0.0.1:18999/team-sim/index.html');
  await p.wait(2800);
  await p.ev(bridgeSrc(draft));
  await p.ev('document.querySelector("#btnClear").click()');
  await p.wait(300);
  await p.ev('document.querySelector("[data-ws-open]").click()');
  await p.wait(500);
  console.log('modal hidden?', await p.ev('document.querySelector("#wsModal").hidden'), 'body:', await p.ev('document.querySelector("#wsModal")?.innerText.slice(0,200)'));
  await p.ev('document.querySelector("#wsModal [data-ws-refresh]").click()');
  await p.wait(1500);
  console.log('cand cards:', await p.ev('document.querySelectorAll("#wsModal .ws-cand").length'), 'text:', await p.ev('document.querySelector("#wsModal .ws-card")?.innerText.slice(0,700)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ws-modal.png');
  await p.ev('document.querySelector("#wsModal [data-ws-add]").click()');
  await p.wait(900);
  console.log('after add rosterCount:', await p.ev('document.querySelector("#rosterCount").textContent'), 'team:', await p.ev('[...document.querySelectorAll("#teamRow .member-name, #teamSlots .team-name")].map(x=>x.textContent.trim()).join("|")'));
  console.log('wsBar:', await p.ev('document.querySelector("#wsBar").innerText.slice(0,400)'));
  console.log('team slot meta:', await p.ev('document.querySelector("#teamSlots .team-slot")?.innerText.slice(0,300)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ws-added.png');
  await p.ev('document.querySelector("#btnStart").click()');
  await p.wait(1600);
  console.log('battle view:', await p.ev('window.__DCCH_TEAM_SIM__.state.view'), 'awaiting:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.awaiting)'), 'actions:', await p.ev('JSON.stringify({b:window.__DCCH_TEAM_SIM__.state.actions.basic?.name,bp:window.__DCCH_TEAM_SIM__.state.actions.basic?.playable,r:window.__DCCH_TEAM_SIM__.state.actions.resonance?.name,rp:window.__DCCH_TEAM_SIM__.state.actions.resonance?.playable,u:Object.keys(window.__DCCH_TEAM_SIM__.state.ultOptions)})'));
  console.log('team name:', await p.ev('document.querySelector("#teamRow .member-name")?.textContent'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ws-battle.png');
  await p.ev('document.querySelector("#btnConfirm").click()');
  await p.wait(1200);
  console.log('after custom basic:', await p.ev('JSON.stringify(window.__DCCH_TEAM_SIM__.state.battle.damageLedger.bySource()).slice(0,600)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ws-battle-after.png');
  // back to setup, then conflict overwrite Alice
  await p.ev('window.__DCCH_TEAM_SIM__.state.view="setup"; document.querySelector("#btnBackSetup").click()');
  await p.wait(500);
  await p.ev(bridgeSrc(draft2));
  await p.ev('document.querySelector("[data-ws-open]").click()');
  await p.wait(500);
  await p.ev('document.querySelector("#wsModal [data-ws-refresh]").click()');
  await p.wait(1500);
  console.log('cand2:', await p.ev('document.querySelector("#wsModal .ws-cand-name")?.textContent'));
  await p.ev('document.querySelector("#wsModal [data-ws-add]").click()');
  await p.wait(700);
  console.log('conflict open?', await p.ev('!document.querySelector("#wsConflict").hidden'), 'text:', await p.ev('document.querySelector("#wsConflict")?.innerText.slice(0,800)'));
  await p.screenshot('C:/Users/mc/Desktop/game/.tmp/shot-ws-conflict.png');
  await p.ev('document.querySelector("#wsConflict [data-conflict-choice=overwrite]").click()');
  await p.wait(1000);
  console.log('after overwrite roster:', await p.ev('document.querySelector("#rosterCount").textContent'), 'alice cards:', await p.ev('[...document.querySelectorAll("#rosterGrid .roster-card")].filter(x=>x.innerText.includes("爱丽丝")).map(x=>x.innerText.replace(/\\s+/g," ")).join(" || ")'));
  console.log('team names:', await p.ev('[...document.querySelectorAll("#teamSlots .team-name")].map(x=>x.textContent.trim()).join("|")'), 'wsBar:', await p.ev('document.querySelector("#wsBar").innerText.slice(0,300)'));
  await p.ev('document.querySelector("[data-remove-temp]")?.click()');
  await p.wait(700);
  console.log('after undo roster:', await p.ev('document.querySelector("#rosterCount").textContent'), 'team names:', await p.ev('[...document.querySelectorAll("#teamSlots .team-name")].map(x=>x.textContent.trim()).join("|")'));
  console.log('errors:', JSON.stringify(await p.errors()).slice(0,2000));
  p.close();
} catch (e) { console.error('ERR', e.stack); }
finally { try { edge.kill(); } catch {} server.close(); }
