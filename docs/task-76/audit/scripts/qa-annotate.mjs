import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const qp = path.resolve(here, '..', 'qa-assertions.json');
const qa = JSON.parse(fs.readFileSync(qp, 'utf8'));
qa.testSnapshot = {
  at: '2026-12-26T08:44+08:00（lead 冻结快照）',
  result: 'A 25/25 · B 75/75 · C 58/58 · engine 64/64（含 regress 3）· adapter 9/9 · loadout 2/2（含 gen 1/1，data regen 后）· workspace 1/1 → audit runner 234/234；官方 node --test sim/tests/*.test.mjs = 177 pass / 0 fail（18 files）；audit 独立 spot 15/15',
  evidence: 'test-summary.json / independent-spot.json / frozen-snapshot.json / coverage-matrix.md §9',
};
qa.note = 'QA 验收矩阵（t76-audit 独立写，spec 落盘后按 spec 定稿口径更新）。默认木桩 = Lv80 / 100速 / 无限HP / 不攻击 / 无盾 / DEF600 / 全抗0 / category=anomaly；adapter 另给 nominalMaxHp=100000。断言写机制/边界而非绝对数字，原因：spec A/C 手算 fixture 用技能 1 级、spec B 用 10 级（见 coverage-matrix §9.6）。执行时按对应 spec fixture 取数。';
fs.writeFileSync(qp, JSON.stringify(qa, null, 2));
console.log('qa annotated');
