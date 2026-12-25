import json,os
d=r"C:\Users\mc\Desktop\game\DCCH\data\characters"
out={}
def pick(sk):
    if not sk: return None
    cost=sk.get("cost") or {}; gain=sk.get("gain") or {}
    return {
      "name": sk.get("name") or "",
      "kind": sk.get("kind") or "",
      "targetType": sk.get("targetType") or "",
      "energyCost": int(cost.get("energy") or 0),
      "energyGain": int(gain.get("energy") or 0),
      "resonanceCost": int(cost.get("resonanceIndex") or 0),
      "resonanceGain": int(gain.get("resonanceIndex") or 0),
    }
def variant(skills):
    v={"basic":None,"resonance":None,"ultimate":None,"enhancedBasic":None,"enhancedResonance":None,"enhancedUltimate":None}
    v["basic"]=pick(skills.get("basic")); v["resonance"]=pick(skills.get("resonance")); v["ultimate"]=pick(skills.get("ultimate"))
    for k,sk in skills.items():
        kind=sk.get("kind") or ""
        p=pick(sk)
        if kind=="enhanced_basic": v["enhancedBasic"]=p
        elif kind=="enhanced_resonance": v["enhancedResonance"]=p
        elif kind=="enhanced_ultimate": v["enhancedUltimate"]=p
    # 薇拉「为了，下一个明天」实为强化终结技（数据 kind=enhanced_resonance / 描述强化终结技）
    er=v["enhancedResonance"]
    if er and er.get("name")=="为了，下一个明天":
        v["enhancedUltimate"]=er; v["enhancedResonance"]=None
    return v
for f in sorted(os.listdir(d)):
    j=json.load(open(os.path.join(d,f),encoding="utf-8"))
    entry={"name":j["name"],"variants":{}}
    if j.get("modes"):
        for mk,mv in j["modes"].items():
            if isinstance(mv,dict) and mv.get("skills"):
                entry["variants"][mk]=variant(mv["skills"])
    else:
        entry["variants"]["base"]=variant(j.get("skills") or {})
    out[j["id"]]=entry
js="// 由 DCCH/data/characters 自动抽取的演示元数据（真实技能名 / 目标类型 / cost / gain / 强化变体）\nwindow.PROTO_META = "+json.dumps(out,ensure_ascii=False,indent=2)+";\n"
open(r"C:\Users\mc\Desktop\game\DCCH\docs\task-68\prototype\meta.js","w",encoding="utf-8").write(js)
print("wrote meta.js chars=",len(out),"bytes=",len(js))
for cid in ["char-alice","char-qianyu-xingyao","char-xingyao-star-oath","char-vera","char-lin-jingyuan"]:
    e=out[cid]; v=list(e["variants"].values())[0]
    print(cid, {k:(None if x is None else (x["name"],x["targetType"],x["energyCost"],x["energyGain"],x["resonanceCost"],x["resonanceGain"])) for k,x in v.items() if x})
