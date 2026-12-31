const fs=require('fs');const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/';
const lb=JSON.parse(fs.readFileSync(D+'team-leaderboard.json','utf8')); const t=lb.counts.byTier;
const rows01=t['0+1'], rows61=t['6+1'], rows65=t['6+5'];
for(const w of lb.anomalyWarnings||[]){
 if(w.id==='e6-main-split'){ w.summary='task-87 v8 final：含千语星遥的 37 支队的 6+1/6+5 继续移出主榜 → e6-anomaly.json；主榜 6+1/6+5 各 '+rows61+' 行（无星遥；0 星遥行），0+1 共 '+rows01+' 行（v8 final 全量重扫 8566 + 去重；含新标准/辅助候选）；E6 union 41 队/82 条（当前移出 37 队/74 条）。'; w.counts=w.counts||{}; w.counts.mainRowsAfter={...t}; w.mainRowsAfterSource='team-leaderboard.counts.byTier'; }
 if(w.id==='xingyao-e6-strength'){ w.summary='星遥 E6 仍 held（v8 final 沿用）；6+1/6+5 含星遥队全在 e6-anomaly（当前主榜移出 37 队/74 条；e6 union 41 队/82 条）。本轮仅按 v8 final 行数/规则同步，未重核 E6 强度专项，不进主榜。'; }
 if(w.id==='unified-v7'){ w.id='unified-v8'; w.summary='task-87 v8 final：rows '+lb.rows.length+'（unique rowId '+new Set(lb.rows.map(r=>r.rowId)).size+'；0+1 '+rows01+' 行/177 team；6+1/6+5 各 '+rows61+'/'+rows65+'）；0+1 全量重扫 8566；其他 8 档 v7 roster 全量重评；4+1 已知双C队复评未成立（未重搜）；高金 28 行（carry18/core10）；动态 actualOutputCore；无重复。'; }
}
lb.e6Held=lb.e6Held||{}; lb.e6Held.mainLeaderboardCountsAfter={...t};
fs.writeFileSync(D+'team-leaderboard.json',JSON.stringify(lb)); console.log('P2 metadata patched: byTier',JSON.stringify(t));
