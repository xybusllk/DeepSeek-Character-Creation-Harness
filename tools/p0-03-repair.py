# -*- coding: utf-8 -*-
"""P0-03 定向修复：卡尔尼菲琪亚【关系】5 条从 rawMarkdown 回填到结构化字段。

背景：`.tmp/remake_full_parse.py` 旧 parse_bullets 把「秘密 / 关系」后紧跟的 5 条
      `- 千语星遥（Site-14 设施总监）：…` 关系 bullet 当成了 5 个 lore 键。
修复（2026-12-27）：
  - parser 已改为 parse_lore_bullets() + split_relationships()（同见 .tmp 与 DCCH/tools 副本）。
  - 本脚本按同一逻辑，从 dossier 的【关系】段定向回填：
      DCCH/data/characters/char-karni.json   → lore.secrets / lore.relationships / remake.lore / remake.relationships
      DCCH/data/remake-dossiers.json          → 对应 dossier 记录 lore / relationships
      DCCH/dsh-balance-client/character-personas.json → secrets / relationships
  - 只动卡尔；其余 12 人字节不变；rawMarkdown / 正文不改。
幂等：重复运行结果一致。
"""
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DCCH = os.path.dirname(HERE)
DOSSIER = os.path.join(DCCH, "docs", "remake-20261226", "dossiers", "卡尔尼菲琪亚-角色档案.md")
CHAR = os.path.join(DCCH, "data", "characters", "char-karni.json")
DOSSIERS = os.path.join(DCCH, "data", "remake-dossiers.json")
PERSONAS = os.path.join(DCCH, "dsh-balance-client", "character-personas.json")

LORE_FIELDS = ["代表台词", "剧情技能", "性格 / 行为逻辑", "秘密 / 关系", "说话风格", "背景故事"]
NAMES = ["千语星遥（Site-14 设施总监）", "星见爱乃（Site-14 文娱专员）", "爱丽丝（CCRF-318-1）", "千语镜星", "守约人"]


def read_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, obj):
    # 已在三个目标文件上校验：Python json.dumps(indent=2, ensure_ascii=False) 与现文件字节一致
    text = json.dumps(obj, ensure_ascii=False, indent=2) + "\n"
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def read_block(md):
    """从 rawMarkdown 的「## 剧情人设」取「- 秘密 / 关系：…」整块（到下一个已知 lore 字段 bullet 为止）。"""
    assert "## 剧情人设" in md, "dossier 缺 剧情人设"
    sec = md.split("## 剧情人设", 1)[1].split("\n## ", 1)[0]
    lines = sec.splitlines()
    start = None
    for i, ln in enumerate(lines):
        if re.match(r"^\s*[-*]\s+秘密 / 关系[：:]", ln):
            start = i
            break
    assert start is not None, "找不到 秘密 / 关系 bullet"
    body = [re.sub(r"^\s*[-*]\s+秘密 / 关系[：:]\s*", "", lines[start])]
    for ln in lines[start + 1:]:
        if re.match(r"^\s*[-*]\s+(%s)[：:]" % "|".join(re.escape(x) for x in LORE_FIELDS if x != "秘密 / 关系"), ln):
            break
        body.append(ln)
    while body and not body[-1].strip():
        body.pop()
    block = "\n".join(body).strip("\n")
    assert "【关系】" in block, "秘密/关系块里没有【关系】"
    head, tail = block.split("【关系】", 1)
    rels = []
    for ln in tail.splitlines():
        m = re.match(r"^\s*[-*]\s+(.*?)[：:]\s*(.*)$", ln)
        if m:
            rels.append({"name": m.group(1).strip(), "description": m.group(2).strip()})
    return head.strip(), rels


def main():
    md = open(DOSSIER, "r", encoding="utf-8").read()
    secrets_text, rels = read_block(md)
    assert [r["name"] for r in rels] == NAMES, [r["name"] for r in rels]

    char = read_json(CHAR)
    assert char["remake"]["rawMarkdown"] == md, "char.remake.rawMarkdown 与 dossier 不一致（raw 必须原样）"
    old_raw_hash_text = md
    # 记录其余 12 人（用于断言不动）
    others_before = {}
    for f in sorted(os.listdir(os.path.join(DCCH, "data", "characters"))):
        if f.endswith(".json") and f != "char-karni.json":
            others_before[f] = open(os.path.join(DCCH, "data", "characters", f), "rb").read()

    # ---- 1. data/characters/char-karni.json ----
    rel_obj = {r["name"]: r["description"] for r in rels}
    assert len(rel_obj) == 5
    char["lore"]["secrets"] = [secrets_text]
    char["lore"]["relationships"] = rel_obj
    char["lore"].pop("remakeExtraLore", None)  # 旧兜底字段（5 个关系名）→ 已归位，删除
    # remake.lore：只留 6 个标准字段（去掉 5 个关系键）；秘密/关系只放秘密正文
    rl = dict(char["remake"]["lore"])
    for nm in NAMES:
        rl.pop(nm, None)
    rl["秘密 / 关系"] = secrets_text
    # 保持原键顺序：把「秘密 / 关系」放回原位置（代表台词/剧情技能/性格/秘密/说话风格/背景故事）
    ordered = {k: rl[k] for k in LORE_FIELDS if k in rl}
    for k in rl:
        if k not in ordered:
            ordered[k] = rl[k]
    char["remake"]["lore"] = ordered
    char["remake"]["relationships"] = copy.deepcopy(rels)
    char["remake"]["rawMarkdown"] = old_raw_hash_text  # 不改 raw
    assert char["lore"].get("remakeExtraLore") is None
    write_json(CHAR, char)

    # ---- 2. data/remake-dossiers.json ----
    doss = read_json(DOSSIERS)
    target = None
    for rec in doss["dossiers"]:
        if rec.get("file") == os.path.basename(DOSSIER) or rec.get("basic", {}).get("角色名称") == "卡尔尼菲琪亚":
            target = rec
            break
    assert target is not None
    assert target.get("rawText") == md, "remake-dossiers rawText 与 dossier 不一致"
    tl = target["lore"]
    for nm in NAMES:
        tl.pop(nm, None)
    tl["秘密 / 关系"] = secrets_text
    target["lore"] = {k: tl[k] for k in LORE_FIELDS}
    target["relationships"] = copy.deepcopy(rels)
    # 其余 12 份 dossier 记录逐字节语义不变
    write_json(DOSSIERS, doss)

    # ---- 3. character-personas.json ----
    pf = read_json(PERSONAS)
    p = next(c for c in pf["characters"] if c.get("id") == "char-karni")
    p["secrets"] = [secrets_text]
    p["relationships"] = [r["name"] + "：" + r["description"] for r in rels]
    write_json(PERSONAS, pf)

    # ---- 验证 ----
    for f, b in others_before.items():
        after = open(os.path.join(DCCH, "data", "characters", f), "rb").read()
        assert after == b, "其他角色 data 被改动: " + f
    print("P0-03 repair OK")
    print("  secrets_text chars:", len(secrets_text), "| tail:", repr(secrets_text[-30:]))
    print("  relationships:", len(rels))
    for i, r in enumerate(rels, 1):
        print("   %d. %s :: %s" % (i, r["name"], r["description"][:34] + "…"))
    print("  lore keys:", list(char["lore"].keys()))
    print("  remake.lore keys:", list(char["remake"]["lore"].keys()))
    print("  persona.relationships:", len(p["relationships"]))
    print("  rawMarkdown unchanged:", char["remake"]["rawMarkdown"] == md, "| len", len(md))
    print("  other 12 character data bytes unchanged:", len(others_before))


if __name__ == "__main__":
    main()
