const fs=require('fs'); const D='C:/Users/mc/Desktop/game/DCCH/data/team-ranking/';
const rec=JSON.parse(fs.readFileSync(D+'character-recommendations.json','utf8')); const hgf=JSON.parse(fs.readFileSync(D+'high-gold-flex.json','utf8'));
for(const c of (hgf.eligible||[])){ if(rec.byChar?.[c] && hgf.byChar?.[c]) rec.byChar[c].highGoldFlex={...(rec.byChar[c].highGoldFlex||{}),...JSON.parse(JSON.stringify(hgf.byChar[c]))}; }
rec.task='task-85'; rec.version=(rec.version||'').replace('V7','V7')||'7.0.0-task85'; rec.generatedAt=new Date().toISOString(); rec.task85Note='0+1 全量 8558+高金受限重算；平衡规则 task85Balance/task85LoneStar 开启；详见 DCCH/docs/maintenance-20261230/README.md 与 data/team-ranking/task85-balance-notes.json';
fs.writeFileSync(D+'character-recommendations.json',JSON.stringify(rec)); console.log('postrec: updated highGoldFlex for', (hgf.eligible||[]).length,'eligible');
