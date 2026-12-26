const fs=require('fs');
const cov=JSON.parse(fs.readFileSync('coverage.json','utf8'));
console.log('coverage keys', Object.keys(cov));
if (Array.isArray(cov)) { console.log('array len', cov.length, JSON.stringify(cov[0]).slice(0,600)); }
else { for (const k of Object.keys(cov)) { const v=cov[k]; console.log(k, Array.isArray(v)?('array '+v.length):typeof v, v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).slice(0,10):''); } }
