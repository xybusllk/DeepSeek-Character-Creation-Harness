import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const p = path.resolve(here, '..', 'qa-assertions.json');
const qa = JSON.parse(fs.readFileSync(p, 'utf8'));
const byId = Object.fromEntries(qa.rows.map(r => [r.id, r]));
byId['QA-ROLAND-3'].assert = byId['QA-ROLAND-3'].assert.replace('嘲讽 2自然回合', '嘲讽 2 回合（owner tick）');
byId['QA-VALERIA-2'].assert = byId['QA-VALERIA-2'].assert.split('2自然回合').join('2 回合 owner tick');
byId['QA-VALERIA-4'].assert = byId['QA-VALERIA-4'].assert.split('2自然回合').join('2 回合 owner tick');
byId['QA-VERA-1'].assert = byId['QA-VERA-1'].assert.replace('3自然回合', '3 回合（owner tick）');
byId['QA-VERA-3'].assert = byId['QA-VERA-3'].assert.replace('火枪手3自然回合', '火枪手 3 回合（owner tick）');
byId['QA-DARK-3'].assert = byId['QA-DARK-3'].assert
  .replace('2自然回合', '2 自然回合（领域 100AV）')
  .replace('固有2 再−20%生命上限（合计−30%）', '固有2 再−10%生命上限（合计−20%）；本次 68% 在领域展开前结算（不吃领域加成/不回能）');
const g7 = qa.global.find(x => x.id === 'QA-G7');
g7.assert = g7.assert.replace('至暗 −10% + −20% = −30%', '至暗 领域−10% + 固有2−10% = −20%');
fs.writeFileSync(p, JSON.stringify(qa, null, 2));
// audit-meta also fix gap mentions (search '30%' in darknight risk already fixed)
console.log('qa-fix2 done');
