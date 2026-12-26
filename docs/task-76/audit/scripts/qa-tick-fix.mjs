import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const p = path.resolve(here, '..', 'qa-assertions.json');
let t = fs.readFileSync(p, 'utf8');
const reps = [
  ['每自然回合限1次', '每自然回合限1次（100AV）'],
  ['「火力压制」（攻−15%、无法获盾，2自然回合）；自身进入「过热」2自然回合（不能获得转速）', '「火力压制」（攻−15%、无法获盾，2 回合 owner tick）；自身进入「过热」2 回合（owner tick，不能获得转速）'],
  ['（敌方单体攻击必选她），同时获陶瓷复合装甲 2自然回合', '（敌方单体攻击必选她），同时获陶瓷复合装甲 2 回合（owner tick）'],
  ['「余烬天龙」在场时，薇拉每回合首次受到伤害→天龙代承 30%，薇拉获1层鳞隙（每层−6%受伤、上限3、2自然回合）', '「余烬天龙」在场时，薇拉每回合首次受到伤害→天龙代承 30%，薇拉获1层鳞隙（每层−6%受伤、上限3、2 回合 owner tick）'],
  ['进入「火枪手」3自然回合', '进入「火枪手」3 回合（owner tick）'],
  ['施加斗争标记（3自然回合或累计被协同5次）', '施加斗争标记（3 回合 owner tick 或累计被协同5次）'],
  ['（每层−6%受伤、上限3、2自然回合）', '（每层−6%受伤、上限3、2 回合 owner tick）'],
  ['「惊慌」（防−20%、2自然回合）', '「惊慌」（防−20%、2 回合 owner tick）'],
  ['「担惊受怕」（行动延后30%、防−30%、2自然回合）', '「担惊受怕」（行动延后30%、防−30%、2 回合 owner tick）'],
  ['tl;dr', 'tl;dr'],
];
for (const [a, b] of reps) { if (t.includes(a)) t = t.split(a).join(b); }
// rewrite QA-G2 explicitly
const qa = JSON.parse(t);
const g2 = qa.global.find(x => x.id === 'QA-G2');
g2.assert = 'tickSource（lead 2026-12-26 裁定）：所有挂在单位身上的 buff/debuff/异常/标记——即使原文写「N 自然回合」——一律 tickSource=被挂载者（owner）；A、B 各挂 2 回合风蚀，A 行动只 A−1、B 不动。领域/场地=100AV natural；光环=施放者行动；「每自然回合 1 次」节流=100AV；延迟触发（爱丽丝二段「2 自然回合后」）=100AV。';
g2.basis = 'lead 裁定（选项 B）；与 01 字面自然回合冲突处以 lead 为准';
fs.writeFileSync(p, JSON.stringify(qa, null, 2));
console.log('patched qa-assertions.json');
