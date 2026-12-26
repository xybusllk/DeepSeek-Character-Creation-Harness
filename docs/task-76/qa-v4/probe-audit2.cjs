const fs=require('fs'); const cov=JSON.parse(fs.readFileSync('coverage.json','utf8'));
const keys=Object.keys(cov); console.log('total keys', keys.length);
const states={}; for(const k of keys){ const s=(cov[k]&&cov[k].state)||'<none>'; states[s]=(states[s]||0)+1; }
console.log(states);
const notKit=keys.filter(k=>cov[k].state!=='kit 已接' && !/^hid\./.test(k) && !/^eid:|^weapon:|^gear:|^tag:/.test(k));
console.log('non-hid/eid keys not kit-yijie:', notKit.length, notKit.slice(0,20).map(k=>k+':'+cov[k].state));
const slots=keys.filter(k=>!/^hid\.|^eid:|^weapon:|^gear:|^tag:/.test(k)); console.log('slot-ish keys', slots.length);
const hid=keys.filter(k=>/^hid\./.test(k)); const hidStates={}; for(const k of hid){const s=cov[k].state; hidStates[s]=(hidStates[s]||0)+1;} console.log('hid states', hidStates);
