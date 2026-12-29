# 2026-12-27 P0-03 修复归档：自 .tmp/remake_transform.py 复制（build_lore/build_persona 改用 parser 拆出的 rec['relationships']；remake 存档带 relationships）。
# 仍用当时绝对路径（GAME/DCCH/STAGE）。
# -*- coding: utf-8 -*-
"""Transform 1223全角色重制 dossiers (full verbatim) into DCCH staging data.

Reads:
  .tmp/remake-full-parsed.json
  DCCH/data/... (old, untouched)
Writes:
  .tmp/remake-staging/data/... (full copy of DCCH/data with changes)
  .tmp/remake-staging/character-personas.json
  .tmp/remake-staging/missing-elems.json
  .tmp/remake-staging/remake-dossiers.json
  .tmp/remake-transform-report.txt
"""
import copy
import json
import os
import re
import shutil
import sys

GAME = r"C:\Users\mc\Desktop\game"
DCCH = os.path.join(GAME, "DCCH")
STAGE = os.path.join(GAME, ".tmp", "remake-staging")
PARSED = os.path.join(GAME, ".tmp", "remake-full-parsed.json")
REPORT = os.path.join(GAME, ".tmp", "remake-transform-report.txt")

CID_BY_NAME = {
    "千语星遥": "char-qianyu-xingyao",
    "千语星遥·群星誓约": "char-xingyao-star-oath",
    "千语星遥·至暗长夜": "char-xingyao-darknight",
    "千语镜星": "char-qianyu-jingxing",
    "卡尔尼菲琪亚": "char-karni",
    "守约人": "char-shouyueren",
    "星见爱乃": "char-hoshimi-aino",
    "林靖远": "char-lin-jingyuan",
    "爱丽丝": "char-alice",
    "瓦列里娅": "char-valeria",
    "罗兰达": "char-rolanda",
    "薇拉·约克": "char-vera",
    "贝尔兰德": "char-belrand",
}
ELEMENT = {
    "wind": "wind", "fire": "fire", "ice": "ice", "lightning": "lightning",
    "physical": "physical", "resonance": "resonance", "liye": "liye",
    "aria": "aria", "离谒": "liye", "咏叹": "aria",
    "风": "wind", "火": "fire", "冰": "ice", "雷": "lightning", "物理": "physical",
    "共振": "resonance",
}
ELEMENT_LABEL = {
    "wind": "风", "fire": "火", "ice": "冰", "lightning": "雷", "physical": "物理",
    "resonance": "共振", "liye": "离谒", "aria": "咏叹",
}
ROLE_PATH = {"主C": "dps", "副C": "sub_dps", "辅助": "support", "生存/治疗": "healer"}
WEAPON_TYPE = {"单刀": "dao", "配枪": "gun", "长剑": "sword", "施术仪": "focus"}
SLOT_KIND = {
    "普攻": "basic", "强化普攻": "enhanced_basic", "元素共鸣": "resonance",
    "强化共鸣": "enhanced_resonance", "元素绽放": "bloom", "终结技": "ultimate",
    "二段终结技": "enhanced_ultimate", "天赋": "talent",
    "剧情叙事": "剧情叙事", "固有技能": "inherent",
}
SLOT_BASE_KEY = {
    "普攻": "basic", "强化普攻": "enhancedBasic", "元素共鸣": "resonance",
    "强化共鸣": "enhancedResonance", "元素绽放": "bloom", "终结技": "ultimate",
    "二段终结技": "enhancedUltimate", "天赋": "talent",
    "剧情叙事": "narrative", "固有技能": "inherent",
}
BASE_KEYS = ["角色名称", "称号", "所属阵营", "权限", "生日", "定位", "属性", "武器类型", "星级",
             "性别", "身高", "体重", "服装", "年龄（生理）", "年龄（外貌）", "年龄（真实）",
             "发色", "瞳色", "设计代际"]
LORE_KEYS = ["代表台词", "剧情技能", "性格 / 行为逻辑", "秘密 / 关系", "说话风格", "背景故事"]


def read_json(path):
    with open(path, "r", encoding="utf-8-sig") as f:
        return json.load(f)


def read_text(path):
    with open(path, "rb") as f:
        raw = f.read()
    bom = raw.startswith(b"\xef\xbb\xbf")
    return raw.decode("utf-8-sig"), bom


def write_json(path, obj, bom=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, indent=2) + "\n"
    with open(path, "w", encoding="utf-8-sig" if bom else "utf-8", newline="\n") as f:
        f.write(text)


def clean_tag_name(v):
    return str(v or "").strip().strip("*").strip()


def strip_footer(v):
    if not isinstance(v, str):
        return v
    out = []
    for line in v.splitlines():
        if line.strip().startswith(">"):
            continue
        out.append(line)
    return "\n".join(out).strip()


def split_list(text):
    return [x.strip() for x in re.split(r"[、,，/]", str(text or "")) if x.strip()]


def missing_for(rec):
    basic = rec.get("basic", {})
    lore = rec.get("lore", {})
    missing = []
    for k in BASE_KEYS:
        if not str(basic.get(k, "")).strip():
            missing.append("基础档案:" + k)
    for k in LORE_KEYS:
        if not str(lore.get(k, "")).strip():
            missing.append("剧情人设:" + k)
    if not rec.get("gear"):
        missing.append("专属装备")
    if not rec.get("weapon"):
        missing.append("专武")
    return missing


def target_type(slot, typ, desc):
    if "敌方全体" in desc or typ == "群攻":
        return "aoe"
    if "弹射" in desc or typ == "弹射":
        return "bounce"
    if "相邻" in desc or typ == "扩散":
        return "blast"
    if typ in ("治疗", "护盾"):
        return "ally"
    if typ in ("辅助", "防御", "充能", "领域", "光环"):
        return "support"
    if typ == "其他" and slot in ("剧情叙事", "固有技能"):
        return "support"
    return "single"


def make_skill(cid, block, key, mode_raw):
    slot = block["slot"]
    desc = strip_footer(block.get("description", "")).strip()
    typ = block.get("type", "")
    kind = SLOT_KIND.get(slot, "basic")
    hp_scale = ("生命上限" in desc or "生命值" in desc) and ("伤害" in desc or "造成" in desc or "治疗" in desc)
    gain_res = 0
    cost_res = 0
    if re.search(r"[+＋]\s*1\s*(?:点)?\s*共鸣指数", desc) or "回复1点共鸣指数" in desc or "回复 1 点共鸣指数" in desc:
        gain_res = 1
    if re.search(r"[-−－]\s*1\s*(?:点)?\s*共鸣指数", desc) or "消耗1点共鸣指数" in desc:
        cost_res = 1
    return {
        "id": "skill-remake-" + cid + "-" + key,
        "kind": kind,
        "name": block["name"],
        "targetType": target_type(slot, typ, desc),
        "scalingBase": "hp" if hp_scale else "atk",
        "cost": {"energy": int(block.get("energyCost") or 0), "resonanceIndex": cost_res},
        "gain": {"energy": int(block.get("energyGain") or 0), "resonanceIndex": gain_res},
        "description": desc,
        "rawText": desc,
        "remake": {"mode": mode_raw, "slot": slot, "type": typ},
    }


def add_skill(skills, block, cid):
    slot = block["slot"]
    base = SLOT_BASE_KEY.get(slot, "basic")
    n = 0
    key = base
    while key in skills:
        n += 1
        key = base + str(n + 1)
    key_local = key
    skills[key_local] = make_skill(cid, block, key_local, block.get("mode", ""))
    return key_local


def build_energy(rec, old):
    en = rec.get("energy", {}) or {}
    no = "无能量系统" in "\n".join(str(v) for v in en.values())
    raw_max = en.get("能量上限", "")
    m = re.search(r"-?\d+(?:\.\d+)?", raw_max or "")
    if no:
        return 0, True
    if m:
        total = int(float(m.group(0)))
        old_base = old.get("base") or {}
        old_max = old_base.get("energyMax", 0) or 0
        old_over = old_base.get("energyOverflowCap", 0) or 0
        # 千语镜星：「能量上限：130（基础 110，可额外储存 20 点溢出能量）」= 旧字段 110 + overflow 20
        if old_over and total == old_max + old_over:
            return old_max, False
        return total, False
    return (old.get("base") or {}).get("energyMax", 0), False


def build_age(basic):
    parts = []
    for k in ("年龄（生理）", "年龄（外貌）", "年龄（真实）"):
        v = str(basic.get(k, "")).strip()
        if v:
            parts.append({"年龄（生理）": "生理 ", "年龄（外貌）": "外貌 ", "年龄（真实）": "真实 "}[k] + v)
    return "；".join(parts)


def build_lore(rec, old):
    basic, nl, ol = rec["basic"], rec["lore"], (old.get("lore") or {})
    out = copy.deepcopy(ol)
    out["quote"] = nl.get("代表台词") or ol.get("quote", "")
    out["speechStyle"] = nl.get("说话风格") or ol.get("speechStyle", "")
    out["personality"] = nl.get("性格 / 行为逻辑") or ol.get("personality", "")
    out["secrets"] = [nl["秘密 / 关系"]] if nl.get("秘密 / 关系") else ol.get("secrets", [])
    # P0-03：parser 已把【关系】段拆成 rec['relationships']（[{name,description}]）；secrets 只放秘密正文。
    # data 的 lore.relationships 沿用旧形状：{名称: 说明}。无【关系】段的角色 → {}（与旧行为一致）。
    out["relationships"] = {r["name"]: r["description"] for r in rec.get("relationships", [])}
    if nl.get("背景故事"):
        out["story"] = nl["背景故事"]
    if nl.get("剧情技能"):
        out["narrativeSkills"] = split_list(nl["剧情技能"])
    # 新稿已自带剧情技能清单；旧 fieldSkills（场外技能 ID）不再保留，避免混入旧名
    out.pop("fieldSkills", None)
    # P0-03：parser 修复后剧情人设只产出已知字段（卡尔 5 条关系已进 rec['relationships']），
    # 不再出现 5 个关系名当 lore 键的情况；此处仅保留兜底（正常为空，不再写 remakeExtraLore）。
    extras = {k: v for k, v in nl.items() if k not in LORE_KEYS}
    if extras:
        out["remakeExtraLore"] = extras
    return out


def build_char(cid, rec, old):
    basic, nl = rec["basic"], rec["lore"]
    new = copy.deepcopy(old)
    if basic.get("角色名称"):
        new["name"] = basic["角色名称"]
    if basic.get("称号"):
        new["title"] = basic["称号"]
    if basic.get("星级"):
        m = re.search(r"\d+", basic["星级"])
        if m:
            new["rarity"] = int(m.group(0))
    e = ELEMENT.get(str(basic.get("属性", "")).strip())
    if e:
        new["element"] = e
        if "elements" in old:
            new["elements"] = [e]
    p = ROLE_PATH.get(str(basic.get("定位", "")).strip())
    if p:
        new["path"] = p
    w = WEAPON_TYPE.get(str(basic.get("武器类型", "")).strip())
    if w:
        new["weaponType"] = w
    if basic.get("生日"):
        new["birthday"] = basic["生日"].strip()
    if basic.get("性别"):
        new["genderVariant"] = "双形态" in basic["性别"]
    new["tags"] = [clean_tag_name(t.get("name")) for t in rec.get("tags", []) if clean_tag_name(t.get("name"))]
    new["lore"] = build_lore(rec, old)
    if basic.get("设计代际"):
        new["generation"] = basic["设计代际"].strip()
    # energy
    emax, no_energy = build_energy(rec, old)
    new.setdefault("base", {})["energyMax"] = emax
    if no_energy:
        new["base"]["energyOverflowCap"] = 0
    # eidolons: full original text in description; effects left empty (old mechanics no longer match new text)
    new["eidolons"] = [{"rank": int(e["rank"]), "name": e["name"], "description": e["effect"]} for e in rec.get("eidolons", [])]
    # skills / modes
    blocks = rec.get("skillBlocks", [])
    if old.get("modes") and isinstance(old["modes"], dict):
        modes = copy.deepcopy(old["modes"])
        # map raw mode name -> old mode key
        raw_to_key = {}
        for key, val in modes.items():
            if key == "default" or not isinstance(val, dict):
                continue
            raw_to_key[str(val.get("name", ""))] = key
            val["skills"] = {}
        key_by_raw = {}
        for key, val in modes.items():
            if key == "default" or not isinstance(val, dict):
                continue
            key_by_raw[key] = val.get("name", "")
        unmatched = []
        for b in blocks:
            raw = str(b.get("mode", ""))
            key = raw_to_key.get(raw)
            if not key:
                # tolerant match by distinctive suffix
                for k, nm in key_by_raw.items():
                    if raw and (raw in nm or nm in raw):
                        key = k
                        break
            if not key:
                unmatched.append((raw, b.get("name")))
                continue
            add_skill(modes[key]["skills"], b, cid)
        if unmatched:
            rec.setdefault("_unmatchedModes", []).extend(unmatched)
        new["modes"] = modes
        new.pop("skills", None)
    else:
        skills = {}
        for b in blocks:
            add_skill(skills, b, cid)
        new["skills"] = skills
        new.pop("modes", None)
    # remake archive (full fidelity)
    new["remake"] = {
        "sourceFile": rec["file"],
        "exportedAt": rec.get("exportedAt", ""),
        "source": rec.get("source", ""),
        "importedAt": "2026-12-26",
        "missingInDossier": missing_for(rec),
        "basic": rec.get("basic", {}),
        "tags": rec.get("tags", []),
        "lore": rec.get("lore", {}),
        "skillRows": rec.get("skillRows", []),
        "skillBlocks": rec.get("skillBlocks", []),
        "eidolons": rec.get("eidolons", []),
        "weapon": rec.get("weapon", {}),
        "weaponTiers": rec.get("weaponTiers", []),
        "gear": rec.get("gear", {}),
        "energy": rec.get("energy", {}),
        "rawMarkdown": rec.get("rawText", ""),
    }
    # P0-03：remake 存档带上结构化关系（仅当 parser 抽到【关系】段：卡尔 5 条；其余 12 人无此字段，保持原样）
    if rec.get("relationships"):
        new["remake"]["relationships"] = rec["relationships"]
    new["_remakeImportedAt"] = "2026-12-26"
    return new


def build_persona(cid, rec, old_persona):
    basic, nl, old = rec["basic"], rec["lore"], old_persona
    p = copy.deepcopy(old)
    if basic.get("称号"):
        p["title"] = basic["称号"]
    e = ELEMENT.get(str(basic.get("属性", "")).strip())
    if e:
        p["element"] = ELEMENT_LABEL.get(e, str(basic.get("属性", "")).strip())
    if basic.get("定位"):
        p["path"] = basic["定位"].strip()
    if basic.get("武器类型"):
        p["weapon"] = basic["武器类型"].strip()
    if basic.get("设计代际"):
        p["generation"] = basic["设计代际"].strip()
    if basic.get("星级"):
        m = re.search(r"\d+", basic["星级"])
        if m:
            p["star"] = int(m.group(0))
    if basic.get("所属阵营"):
        p["faction"] = basic["所属阵营"].strip()
    prof = copy.deepcopy(p.get("profile") or {})
    for key, label in (("gender", "性别"), ("height", "身高"), ("weight", "体重"), ("hair", "发色"),
                       ("eyes", "瞳色"), ("costume", "服装"), ("permission", "权限")):
        if basic.get(label):
            prof[key] = basic[label].strip()
    age = build_age(basic)
    if age:
        prof["age"] = age
    p["profile"] = prof
    if nl.get("性格 / 行为逻辑"):
        p["personality"] = {"traits": nl["性格 / 行为逻辑"], "behavior": ""}
    if nl.get("背景故事"):
        p["background"] = nl["背景故事"]
    if nl.get("秘密 / 关系"):
        p["secrets"] = [nl["秘密 / 关系"]]
        # P0-03：关系来自 parser 结构化结果；persona 沿用旧形状（字符串数组「名称：说明」）
        p["relationships"] = [r["name"] + "：" + r["description"] for r in rec.get("relationships", [])]
    if nl.get("代表台词"):
        p["quote"] = nl["代表台词"]
    if nl.get("说话风格"):
        p["speechStyle"] = nl["说话风格"]
    p["tags"] = [clean_tag_name(t.get("name")) for t in rec.get("tags", []) if clean_tag_name(t.get("name"))]
    p["sources"] = ["桌面 1223全角色重制/" + rec["file"] + "（导出 " + rec.get("exportedAt", "") + "；2026-12-26 全量原样导入）"]
    miss = missing_for(rec)
    p["pending"] = []
    if "专属装备" in miss:
        p["pending"].append("重制稿无专属装备段：旧专属装备暂保留，待确认是否仍适用")
    for x in miss:
        if x == "专属装备":
            continue
        if ":" in x:
            p["pending"].append("重制稿未写：" + x.split(":", 1)[1] + "（已保留旧值）")
    # dedupe
    p["pending"] = list(dict.fromkeys(p["pending"]))
    p["_remakeImportedAt"] = "2026-12-26"
    return p


def main():
    recs = read_json(PARSED)
    recs = [r for r in recs if r.get("basic", {}).get("角色名称") in CID_BY_NAME]
    assert len(recs) == 13, len(recs)
    # full staging data copy (fresh)
    if os.path.exists(STAGE):
        shutil.rmtree(STAGE)
    os.makedirs(STAGE)
    shutil.copytree(os.path.join(DCCH, "data"), os.path.join(STAGE, "data"))

    report = []
    unmatched = []
    for rec in recs:
        nm = rec["basic"]["角色名称"]
        cid = CID_BY_NAME[nm]
        old = read_json(os.path.join(DCCH, "data", "characters", cid + ".json"))
        new = build_char(cid, rec, old)
        write_json(os.path.join(STAGE, "data", "characters", cid + ".json"), new, bom=False)
        if rec.get("_unmatchedModes"):
            unmatched.append((nm, rec["_unmatchedModes"]))
        # weapon update
        wid = old.get("signatureWeapon")
        wp = os.path.join(STAGE, "data", "weapons", wid + ".json")
        if wid and os.path.exists(wp):
            w, wbom = read_text(wp)
            wj = json.loads(w)
            wj["name"] = rec["weapon"].get("名称") or wj.get("name")
            eff = wj.setdefault("effect", {})
            if rec["weapon"].get("特效"):
                eff["description"] = rec["weapon"]["特效"].strip()
            if rec.get("weaponTiers"):
                eff["tiers"] = [{"rank": int(t["rank"]), "description": t["effect"]} for t in rec["weaponTiers"]]
            write_json(wp, wj, bom=wbom)
        # gear update (only if dossier has one; if absent, keep old + note missing)
        gid = old.get("gearSet")
        gp = os.path.join(STAGE, "data", "gears", "sets", gid + ".json") if gid else ""
        if rec.get("gear") and gp and os.path.exists(gp):
            g, gbom = read_text(gp)
            gj = json.loads(g)
            for tier in gj.get("tiers", []) or []:
                key = "2 件套" if tier.get("pieces") == 2 else "4 件套" if tier.get("pieces") == 4 else None
                if key and rec["gear"].get(key):
                    tier["description"] = rec["gear"][key].strip()
            write_json(gp, gj, bom=gbom)
    # personas
    personas_path = os.path.join(DCCH, "dsh-balance-client", "character-personas.json")
    personas = read_json(personas_path)
    pmap = {c["id"]: c for c in personas.get("characters", [])}
    for rec in recs:
        nm = rec["basic"]["角色名称"]
        cid = CID_BY_NAME[nm]
        pmap[cid] = build_persona(cid, rec, pmap[cid])
    personas["characters"] = [pmap.get(c["id"], c) for c in personas.get("characters", [])]
    personas["generatedAt"] = "2026-12-26"
    personas["generatedFrom"] = "桌面 1223全角色重制（13 份角色档案 MD，2026-12-26 全量原样导入）"
    personas["_remakeImportedAt"] = "2026-12-26"
    write_json(os.path.join(STAGE, "character-personas.json"), personas)
    # missing-elems: fill texts updated to the remade dossier's eidolon effect (still display-only augment)
    me_path = os.path.join(DCCH, "dsh-balance-client", "missing-elems.json")
    me = read_json(me_path)
    emap = {CID_BY_NAME[r["basic"]["角色名称"]]: {str(e["rank"]): e for e in r["eidolons"]} for r in recs}
    changed_me = 0
    for item in me.get("missing", []):
        cid = item.get("characterId")
        rank = str(item.get("eidolonRank"))
        e = emap.get(cid, {}).get(rank)
        if e:
            item["displayText"] = e["effect"]
            item["displayName"] = e["name"]
            changed_me += 1
    write_json(os.path.join(STAGE, "missing-elems.json"), me)
    # full parsed archive snapshot for DCCH reference
    write_json(os.path.join(STAGE, "remake-dossiers.json"), {"importedAt": "2026-12-26", "source": "桌面 1223全角色重制", "dossiers": recs})
    # report
    report.append("DCCH 重制稿全量原样导入 staging 报告 · 2026-12-26")
    report.append("=" * 60)
    for rec in recs:
        nm = rec["basic"]["角色名称"]
        cid = CID_BY_NAME[nm]
        miss = missing_for(rec)
        report.append(f"\n[{nm}] {cid}")
        report.append(f"  source={rec['file']} | exportedAt={rec.get('exportedAt','')}")
        report.append(f"  basic={json.dumps(rec['basic'], ensure_ascii=False)}")
        report.append(f"  tags={[clean_tag_name(t.get('name')) for t in rec.get('tags', [])]}")
        report.append(f"  skills={len(rec.get('skillBlocks', []))} eidolons={len(rec.get('eidolons', []))} weaponTiers={len(rec.get('weaponTiers', []))} gearKeys={list(rec.get('gear', {}).keys())}")
        report.append(f"  missing={miss}")
    report.append(f"\nmissing-elems updated: {changed_me}")
    report.append(f"unmatchedModes: {unmatched}")
    report.append("\nstaged: " + STAGE)
    open(REPORT, "w", encoding="utf-8").write("\n".join(report) + "\n")
    print("staging ok:", STAGE, "| report:", REPORT)
    print("missing-elems updated:", changed_me, "| unmatched modes:", unmatched)


if __name__ == "__main__":
    main()
