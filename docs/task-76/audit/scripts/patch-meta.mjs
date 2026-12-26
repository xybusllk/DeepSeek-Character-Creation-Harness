// One-off precise text patches to audit-meta.mjs from final spec rulings (A/B/C).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(here, 'audit-meta.mjs');
let t = fs.readFileSync(p, 'utf8');
const reps = [
  // Lin
  ["flags: ['enhanced-basic', 'bounce-selective', 'ammo-spend', 'no-energy'],\n    risk: '「至多3名」= 目标数上限，不是弹射次数；消耗 3 弹药才可放（前置条件）。'",
   "flags: ['enhanced-basic', 'bounce-selective', 'ammo-spend', 'no-energy'],\n    risk: '「至多3名」= 目标数上限，不是弹射次数；解锁/替换默认：弹药≥3 且场上≥1 坐标；「强化普攻算普攻」→触发饱和打击（spec B A-L2/A-L3）。'"],
  ["flags: ['aoe', 'energy-105', 'fragile', 'auto-basic-echo'],\n    risk: '追加的「精确打击」是否再触发普攻相关效果（坐标/弹药/脆弱联动）？须按「普攻伤害」口径裁决，避免循环。'",
   "flags: ['aoe', 'energy-105', 'fragile', 'auto-basic-echo'],\n    risk: 'spec B D4 定稿：追加「精确打击」只结算伤害 + 刷新坐标（不重复 +弹药/+10能量/+1共鸣）；触发 onAttack/onHit、天赋、饱和打击、4pc/专武；不触发「释放终结技/共鸣」事件。E6 倍率 577%（只主段）；E6 回点条件见 §1.9。'"],
  ["flags: ['passive', 'on-hit', 'fragile-spread'],\n    risk: '「每次攻击」or「每次命中」未写 → 01 默认每次攻击（多段也只触发一次）。'",
   "flags: ['passive', 'on-hit', 'fragile-spread'],\n    risk: '每次攻击 1 次（与段数无关）；多脆弱目标：取主目标优先/否则编号最小者为传播源，至多 2 个邻居（spec B §0.4/A-L3）。'"],
  ["flags: ['single', 'ammo', 'coordinate-mark', 'resource'],\n    gaps: ['「弹药」基础上限未写（仅 E1 +1）→ 旧 07 补全：基础 3、E1 后 4'],\n  },",
   "flags: ['single', 'ammo', 'coordinate-mark', 'resource'],\n    gaps: ['「弹药」基础上限未写（仅 E1 +1）→ 旧 07 补全：基础 3、E1 后 4（spec B D1）'],\n    risk: '坐标：永久不自然消失、只被「连射压制」消耗（spec B D4/A-L1：审查同样永久不 tick）；施加坐标=物理普攻命中目标；清理时机在连射。',\n  },"],
  ["flags: ['passive', 'on-attack', 'execute-proc', 'crit-dmg-buff'],\n    gaps: ['「敌人等阶」字段缺（木桩无 normal/elite 类别）→ 需测试桩'],\n    risk: '1% 随机：需可 seed / 期望；无限血木桩无法处决；需有限血+等阶。'",
   "flags: ['passive', 'on-attack', 'execute-proc', 'crit-dmg-buff'],\n    gaps: ['「敌人等阶」字段缺 → 用 tier=minion 有限血测试桩；01 §6.2 精英+免疫秒杀 → spec 定稿仅杂兵可秒（精英+ 走 99% 分支，dossier「≤精英」按 01 收窄）'],\n    risk: '1% 随机：需可 seed/统计；每次攻击 1 次（与段数无关）；秒杀在伤害前；暴伤 buff 2 层 owner tick、上限3（E2 6）；无限血默认不触发 → 测试桩。'"],
  ["flags: ['passive', 'on-attack', 'execute-proc', 'wind-erosion'],\n    gaps: ['敌人等阶字段缺'],\n    risk: '1% 概率/风蚀叠层；3层上限与持续2回合刷新口径。'",
   "flags: ['passive', 'on-attack', 'execute-proc', 'wind-erosion'],\n    gaps: ['敌人等阶字段缺 → 测试桩；01 精英+免疫 → 仅杂兵可秒'],\n    risk: '99% 分支=给被攻击主目标 +1 风蚀（dossier「持续2回合最多3层」按 100 #82 残留裁定不计，走 01 的 20 层/2 owner tick）；每次攻击 1 次。'"],
  // Xingyao
  ["flags: ['blast', 'resource', 'slot1-faction-check', 'elem-dmg-bonus'],\n    risk: '「一号位 CCRF 阵营」按 faction 任一含 CCRF（含 CCRF-SITE14）；只判定施放时的一号位；持续 2 回合。'",
   "flags: ['blast', 'resource', 'slot1-faction-check', 'elem-dmg-bonus'],\n    risk: '一号位 CCRF：faction 以 CCRF 开头即算（CCRF / CCRF-SITE14）；施放瞬间判定且一号位存活；buff 挂一号位、owner tick 2 回合。扩散段等级 = resonance_spread（1.771@10，spec B X-1）；主段 resonance。'"],
  ["flags: ['passive', 'on-ultimate-after', 'follow-up', 'debuff', 'party-buff', 'energy'],\n    gaps: ['JSON talent gain.energy=10 为条件性（追击时），不可当施放即得'],\n    risk: '「任意我方目标」含自己吗？「释放终结技」含二段/强化终结技？需 spec；追加攻击不占行动/AV，但触发 onHit；同一终结技多目标打多个敌人→追加几次？'",
   "flags: ['passive', 'on-ultimate-after', 'follow-up', 'debuff', 'party-buff', 'energy'],\n    gaps: ['JSON talent gain.energy=10 为条件性（追击时），不可当施放即得'],\n    risk: 'spec B D5：每次「我方终结技动作」触发 1 次（非每命中），目标=该次主目标（死亡→最左命中/选中）；E4 补旧 07：任意我方元素共鸣也触发；冰易伤/减防在追击伤害后施加；+10 能量 ×energyRegen；追击不占行动/AV、触发 onHit/onFollowUp。'"],
  ["flags: ['aoe', 'energy-105', 'party-buff', 'vuln', 'extra-bounce', 'conditional'],\n    risk: '「命中目标≤3」按实际命中目标数；5 次随机单体是终结技伤害（每段独立）；E6 忆库回溯需要伤害账本近3回合按目标聚合。'",
   "flags: ['aoe', 'energy-105', 'party-buff', 'vuln', 'extra-bounce', 'conditional'],\n    risk: '「命中目标≤3」按实际命中目标数；额外 5×45% 乘 ultimate 等级系数、每段独立随机；30% 易伤持续 1 回合 owner tick；欢宴 1 回合（E6 3）；E6 忆库回溯=星遥本人对主目标近 3 自然回合累计伤害×30%（已结算基数、可暴击、照常蓄冰，spec B X-4）。'"],
  // Jingxing
  ["flags: ['summon', 'cleanse', 'dmg-reduction', 'on-destroy', 'buff-copy', 'advance-action'],\n    risk: '「最近被伤害敌人」= 本场最近一次被任意我方造成伤害的敌方；副本增益的持续时间取较短；一号位立即行动（AV=0 插入）。'",
   "flags: ['summon', 'cleanse', 'dmg-reduction', 'on-destroy', 'buff-copy', 'advance-action'],\n    risk: '「最近被伤害敌人」= 本场最近一次被任意我方造成伤害的敌方；副本增益时长 min(3,原剩余)、层数 ×50% 向上取整；一号位立即行动（AV=0 插入）；90% 减伤持续 1 回合并 tickSource=镜星；静止镜像 tickSource=镜星（D6 例外，速度取 102）；顶替先结算旧镜像自然消失回血再生成新镜像。'"],
  ["flags: ['aoe', 'energy-110', 'blade-summon', 'auto-trigger', 'energy-gain'],\n    risk: '镜面之刃是独立飞刃计数（N 把），不是召唤物站位；触发源四类；命中「敌人」是随机/目标？需 spec；E6 暴击/攻击力buff。'",
   "flags: ['aoe', 'energy-110', 'blade-summon', 'auto-trigger', 'energy-gain'],\n    risk: '每层 +5% 为加算百分点（380%+5%×N，非 1.05^N）；镜面之刃=N 把/3 回合（tickSource=镜星）、每次触发事件发 1 把（与命中数无关）、80% 无等级（视为终结技伤害）、+5 能量、不视为追加攻击；E6 暴击+20%/ATK+300 2 回合。'"],
  ["flags: ['passive', 'ri-cap-up', 'cost-waiver', 'mark-share', 'additional-damage'],\n    risk: '附加伤害按星遥每层镜印、每次伤害实例触发；「不蓄共振异常」要显式关；不能触发自身→递归。'",
   "flags: ['passive', 'ri-cap-up', 'cost-waiver', 'mark-share', 'additional-damage'],\n    risk: '附伤按星遥形态每层镜印 30%（E4 50%）、每个伤害实例触发并合并成 1 段、不视为追加攻击、不蓄共振、ignoreAdditionalDamage；只对星遥三形态的冰伤/绽放；免点仅镜星自己的共鸣；镜星死亡后附伤停止但副本保留（JX-9）；镜印上限 6→7（含副本）。'"],
  // StarOath
  ["gaps: ['文本自相矛盾：「最多3层」与「若消耗5层」→ 需 spec 裁决（推测上限=持有层数/最多10，5层触发额外全体）'],\n    risk: '每层 6 次弹射；消耗 5 层条件；随机目标优先未打？未写。'",
   "gaps: ['文本自相矛盾「最多3层」vs「若消耗5层」→ spec B D3 定稿：只做 min(3, 星忆)，「5 层额外 45% 全体」分支不做（等作者修文）'],\n    risk: '每层 6×30% 随机弹射（乘 resonance 等级系数）；消耗 min(3,当前星忆)；不计 RI；0 层不可放。'"],
  ["flags: ['passive', 'targeted-check', 'heal', 'xingyi-resource', 'team-dmg-amp'],\n    risk: '「未被选为攻击目标」默认木桩不攻击→恒为真（每回合触发回血+星忆）；用压力木桩验证被攻击分支；「全属性伤害+10%」是常驻。'",
   "flags: ['passive', 'targeted-check', 'heal', 'xingyi-resource', 'team-dmg-amp'],\n    risk: '「未被选为攻击目标」窗口=单位回合（自上次行动开始）；默认木桩不攻击→恒为真；被攻击分支：+6% 冰属性「伤害加深」（dmgBonusIce+penIce 各 0.06）2 回合 max4、+1 星忆（压力木桩）；末句全属性+10% = tag「团结一致」同一条（仅 4 人满队 +10%，不叠成 20%，D7）。'"],
  ["flags: ['energy-none', 'field', 'xingyi-spend', 'form-state', 'extra-action', 'delayed-detonation', 'action-delay'],\n    gaps: ['E6 文本「首次攻击到的敌方单位数量的星忆」语义不清（需 spec 明确）'],\n    risk: '「终结技状态持续5次行动」= 全队行动计数还是自身行动？「所有增益不损耗」= 不计时；「每层星忆 10 次 8.5%」= 每层 10 段；「立即行动」；结束延后10%。'",
   "flags: ['energy-none', 'field', 'xingyi-spend', 'form-state', 'extra-action', 'delayed-detonation', 'action-delay'],\n    gaps: ['E6 文本「首次攻击到的敌方单位数量的星忆」语义不清 → spec B Q-? 按「每位我方目标首次攻击命中敌人数 ≤3」实现'],\n    risk: '「5 次行动」按群星自己的行动计（含立即行动=第1次）；仅群星自身 buff 不损耗；终段 45%/8.5% 乘 ultimate 系数、每层 10 段；E6 8 次、星忆上限 +99（最多 112 层→1120 段，M2 观察）；结束后行动延后 10%；「E4 允许其他领域」/全队 15% 穿透+无视 25% 防。'"],
  // Karni
  ["flags: ['passive', 'trigger', 'forced-execute', 'extra-turn', 'heal'],\n    risk: '触发监听点：裁决到 3、血量跨越阈值、技能结算后；同一次行动可能反复触发要防循环；E6 额外回合上限+2。'",
   "flags: ['passive', 'trigger', 'forced-execute', 'extra-turn', 'heal'],\n    risk: '边缘触发：敌人「首次」进入可处决→立即对可处决者中 HP% 最低者 1 次处决（插入行动、不占回合/AV、不耗额外回合）；绝罚 sweep 内不触发警报、绝罚内处决击杀不发额外回合；E6 每自然回合额外回合上限 2；处决击杀→额外回合+回 15% HP（E5 另回能 15/30）。'"],
  // Vera
  ["gaps: ['槽位命名冲突：JSON slot=enhancedResonance，文本=强化终结技 → 结算来源应计 enhanced_ultimate（或按 spec 显式约定）'],\n    risk: '数据 kind=enhanced_resonance 但语义是强化终结技（task-70 已指出）；暴击率「锁定100%」实现；扣 40% 当前/最大生命？「最大生命」；可致死？需 spec。'",
   "gaps: ['槽位命名冲突：JSON slot=enhancedResonance，文本=强化终结技 → spec C 定稿：语义=强化终结技；账本 source 用 enhanced_resonance（或引擎统一映 enhanced_ultimate），绝不当强化共鸣'],\n    risk: '100 能量+40% 最大生命（HP 损失非伤害、不低于 1）→ 全队「今日是昨天的明天」（暴击锁 100%、速+20%、暴伤+20%、攻+20% 2 回合 owner）→ 全体敌「终将逝去的黯夜」（防−35%、全抗−20% 3 回合 owner）→ 1132% 物理；E6 火枪手暴击锁 100%/暴伤+50%。'"],
  // Aino
  ["gaps: ['E5 回复共鸣指数数量未写（建议默认 +1）']", "gaps: ['E5 回复共鸣指数数量未写 → spec A 定稿 +1（R-AL-11）']"],
  ["gaps: ['E5「强化共鸣回复共鸣指数」数量未写（建议默认 +1）']", "gaps: ['E5「强化共鸣回复共鸣指数」数量未写 → spec A 定稿 +1（R-AL-11）']"],
  // Shouyue
  ["gaps: ['「敌人等阶」字段缺（木桩无 normal/elite 类别）→ 需测试桩'],\n    risk: '1% 随机：需可 seed / 期望；无限血木桩无法处决；需有限血+等阶。'",
   "gaps: ['「敌人等阶」字段缺 → tier=minion 有限血测试桩；01 §6.2 精英+免疫 → spec C 定稿仅杂兵可秒（dossier「≤精英」按 01 收窄，精英+走 99% 分支）'],\n    risk: '1% 随机：需可 seed / 期望；无限血木桩无法处决；每次攻击 1 次；天赋每自然回合选目标为本次主目标。'"],
];
let ok = 0, miss = 0;
for (const [a, b] of reps) {
  if (!t.includes(a)) { console.log('MISS:', a.slice(0, 70).replace(/\n/g, '\\n')); miss++; continue; }
  t = t.replace(a, b); ok++;
}
fs.writeFileSync(p, t);
console.log('patched', ok, 'miss', miss);
