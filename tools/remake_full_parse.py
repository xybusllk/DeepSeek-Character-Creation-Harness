# 2026-12-27 P0-03 修复归档：自 .tmp/remake_full_parse.py 复制（修复：parse_lore_bullets / split_relationships / rec['relationships']）。
# 仍用当时绝对路径（DESK=桌面 1223全角色重制；OUT=.tmp/remake-full-parsed.json）；后续重跑用。
import os,re,json
DESK=r"C:\Users\mc\Desktop\1223全角色重制"
OUT=r"C:\Users\mc\Desktop\game\.tmp\remake-full-parsed.json"
REPORT=r"C:\Users\mc\Desktop\game\.tmp\remake-parse-report.txt"

def split_sections(text):
    lines=text.splitlines()
    secs=[]; cur=None; pre=[]
    for ln in lines:
        m=re.match(r'^##\s+(.+?)\s*$',ln)
        if m:
            if cur: secs.append(cur)
            cur={'heading':m.group(1).strip(),'lines':[]}
        elif cur is not None:
            cur['lines'].append(ln)
        else:
            pre.append(ln)
    if cur: secs.append(cur)
    return pre,secs

def parse_bullets(lines):
    """Return list of {label, value_lines[], raw_first} for top-level bullets; continuation lines preserved."""
    items=[]; cur=None
    for ln in lines:
        m=re.match(r'^\s*[-*]\s+(.*)$',ln)
        if m:
            if cur: items.append(cur)
            content=m.group(1)
            # split first colon
            mm=re.match(r'^(.*?)[：:]\s*(.*)$',content)
            if mm: label=mm.group(1).strip(); first=mm.group(2)
            else: label=content.strip(); first=''
            cur={'label':label,'first':first,'rest':[],'raw_lines':[ln]}
        elif cur is not None:
            cur['rest'].append(ln); cur['raw_lines'].append(ln)
    if cur: items.append(cur)
    out=[]
    for it in items:
        # trim leading/trailing blank lines from rest; preserve interior newlines
        rest=it['rest']
        while rest and not rest[0].strip(): rest=rest[1:]
        while rest and not rest[-1].strip(): rest=rest[:-1]
        val=it['first']
        if rest:
            val=(val+'\n'+'\n'.join(rest)).strip('\n') if val else '\n'.join(rest).strip('\n')
        out.append({'label':it['label'],'value':val,'raw':'\n'.join(it['raw_lines'])})
    return out

LORE_FIELD_LABELS = ['代表台词', '剧情技能', '性格 / 行为逻辑', '秘密 / 关系', '说话风格', '背景故事']

def parse_lore_bullets(lines):
    """剧情人设专用（P0-03 修复）：顶层 bullet 只认已知字段；未知 label 的 bullet 视为上一字段的续行。
    卡尔「秘密 / 关系」后紧跟 5 条 `- 千语星遥（…）：…` 关系 bullet —— 旧 parse_bullets 把 5 条当成了 5 个 lore 键。"""
    items=[]; cur=None
    for ln in lines:
        m=re.match(r'^\s*[-*]\s+(.*)$',ln)
        if m:
            content=m.group(1)
            mm=re.match(r'^(.*?)[：:]\s*(.*)$',content)
            label=mm.group(1).replace('**','').strip() if mm else content.strip()
            first=mm.group(2) if mm else ''
            if label in LORE_FIELD_LABELS or cur is None:
                if cur: items.append(cur)
                cur={'label':label,'first':first,'rest':[],'raw_lines':[ln]}
            else:
                # 未知 label：关系条目 → 归入当前字段的续行（保留原始 `- …` 行）
                cur['rest'].append(ln); cur['raw_lines'].append(ln)
        elif cur is not None:
            cur['rest'].append(ln); cur['raw_lines'].append(ln)
    if cur: items.append(cur)
    out=[]
    for it in items:
        rest=it['rest']
        while rest and not rest[0].strip(): rest=rest[1:]
        while rest and not rest[-1].strip(): rest=rest[:-1]
        val=it['first']
        if rest:
            val=(val+'\n'+'\n'.join(rest)).strip('\n') if val else '\n'.join(rest).strip('\n')
        out.append({'label':it['label'],'value':val,'raw':'\n'.join(it['raw_lines'])})
    return out

def split_relationships(block):
    """P0-03：把「秘密 / 关系」块里【关系】后的 `- 名称：说明` 抽成结构化列表；返回 (secrets_text, relationships)。
    没有【关系】段的角色 → relationships=[]、secrets_text 原样（不改变已正确角色）。"""
    if '【关系】' not in block:
        return block.strip(), []
    head, tail = block.split('【关系】', 1)
    rels=[]
    for ln in tail.splitlines():
        m=re.match(r'^\s*[-*]\s+(.*?)[：:]\s*(.*)$', ln)
        if m:
            rels.append({'name': m.group(1).strip(), 'description': m.group(2).strip()})
    return head.strip(), rels

def table_rows(lines):
    rows=[]
    for ln in lines:
        s=ln.strip()
        if not s.startswith('|'): continue
        cells=[c.strip() for c in s.strip('|').split('|')]
        if all(re.fullmatch(r':?-{2,}:?',c or '') for c in cells): continue
        rows.append(cells)
    return rows

def parse_one(path):
    fn=os.path.basename(path)
    text=open(path,encoding='utf-8').read()
    pre,secs=split_sections(text)
    secmap={s['heading']:s for s in secs}
    warnings=[]; errors=[]
    exportedAt=next((m.group(1).strip() for m in [re.search(r'导出时间[：:]\s*(.+)',l) for l in pre] if m), '')
    source=next((m.group(1).strip() for m in [re.search(r'来源[：:]\s*(.+)',l) for l in pre] if m), '')
    # basic
    basic_rows=table_rows(secmap.get('基础档案',{}).get('lines',[]))
    basic={}
    for r in basic_rows:
        if len(r)>=2: basic[r[0]]= '|'.join(r[1:]).strip()
    # tags
    tagsec=secmap.get('角色标签',{}).get('lines',[])
    tags=[]
    for it in parse_bullets(tagsec):
        m=re.match(r'^\*\*(.+?)\*\*\s*[：:]\s*(.*)$',it['value'])
        if m: tags.append({'name':m.group(1).strip(),'description':m.group(2).strip()})
        else:
            # maybe raw label was **x**？split issue: label/first parsed before; reconstruct
            mm=re.match(r'^(.*?)[：:]\s*(.*)$',it['value'])
            tags.append({'name':mm.group(1).strip() if mm else it['label'],'description':mm.group(2).strip() if mm else ''})
    # lore（P0-03 修复：剧情人设 bullet 只认已知字段；卡尔【关系】5 条不再变成 5 个 lore 键）
    lore_items=parse_lore_bullets(secmap.get('剧情人设',{}).get('lines',[]))
    lore={}; relationships=[]
    for it in lore_items:
        label=it['label'].replace('**','').strip()
        if label=='秘密 / 关系':
            secrets_text, relationships = split_relationships(it['value'])
            lore[label]=secrets_text
        else:
            lore[label]=it['value'].strip()
    # skills table
    skill_lines=secmap.get('技能组',{}).get('lines',[])
    rows=table_rows(skill_lines)
    rows=[r for r in rows if len(r)>=6 and r[0] not in ('模态',) and not r[0].startswith('---')]
    skill_rows=[]
    for r in rows:
        if r[0]=='模态': continue
        if len(r)<6:
            warnings.append('技能表行少于6列: '+str(r)); continue
        try: gain=float(r[4])
        except: gain=None; warnings.append('回能非数字: '+str(r))
        try: cost=float(r[5])
        except: cost=None; warnings.append('耗能非数字: '+str(r))
        skill_rows.append({'mode':r[0],'slot':r[1],'type':r[2],'name':r[3],'energyGain':gain,'energyCost':cost})
    # ### skill blocks: split by headings at any level within 技能组 section
    blocks=[]; cur=None
    for ln in skill_lines:
        hm=re.match(r'^###\s+(.+?)\s*$',ln)
        if hm:
            if cur: blocks.append(cur)
            cur={'heading':hm.group(1).strip(),'lines':[]}
        elif cur is not None:
            cur['lines'].append(ln)
    if cur: blocks.append(cur)
    skill_blocks=[]
    for b in blocks:
        its=parse_bullets(b['lines']); d={}
        for it in its:
            label=it['label'].replace('**','').strip()
            d[label]=it['value'].strip()
        # fields: 模态; 位置 / 类型; 回能 / 耗能; 描述; unknown
        mode=d.get('模态',''); pos=''; typ=''
        pt=d.get('位置 / 类型') or d.get('位置/类型') or ''
        if '/' in pt: pos,typ=[x.strip() for x in pt.split('/',1)]
        else: pos=pt
        en=d.get('回能 / 耗能') or d.get('回能/耗能') or ''
        nums=re.findall(r'-?\d+(?:\.\d+)?',en)
        gain=float(nums[0]) if len(nums)>=1 else None; cost=float(nums[1]) if len(nums)>=2 else None
        known={'模态','位置 / 类型','位置/类型','回能 / 耗能','回能/耗能','描述'}
        extra={k:v for k,v in d.items() if k not in known}
        skill_blocks.append({'name':b['heading'],'mode':mode,'slot':pos,'type':typ,'energyGain':gain,'energyCost':cost,'description':d.get('描述',''),'extra':extra})
    # compare table vs blocks
    if len(skill_rows)!=len(skill_blocks):
        warnings.append(f'技能表 {len(skill_rows)} 行 vs 技能详述 {len(skill_blocks)} 段')
    for i,(r,b) in enumerate(zip(skill_rows,skill_blocks)):
        for k in ('name','mode','slot','type','energyGain','energyCost'):
            if r.get(k)!=b.get(k):
                warnings.append(f'技能{i+1} {r.get("name")}/{b.get("name")} 字段 {k}: table={r.get(k)!r} block={b.get(k)!r}')
    # eidolons
    erows=table_rows(secmap.get('权阶',{}).get('lines',[]))
    eidolons=[]
    for r in erows:
        if len(r)>=3 and re.fullmatch(r'\d+',r[0]):
            eidolons.append({'rank':int(r[0]),'name':r[1],'effect':'|'.join(r[2:]).strip()})
    if len(eidolons)!=6: warnings.append(f'权阶行数 {len(eidolons)} (期望6)')
    # weapon
    wits=parse_bullets(secmap.get('专武',{}).get('lines',[]))
    weapon={}; tiers=[]
    for it in wits:
        lab=it['label'].replace('**','').strip(); val=it['value'].strip()
        tm=re.match(r'^(\d)\s*阶$',lab)
        if tm: tiers.append({'rank':int(tm.group(1)),'effect':val})
        else: weapon[lab]=val
    if len(tiers)!=5: warnings.append(f'专武阶数 {len(tiers)} (期望5)')
    # gear
    gits=parse_bullets(secmap.get('专属装备',{}).get('lines',[]))
    gear={}
    for it in gits: gear[it['label'].replace('**','').strip()]=it['value'].strip()
    # energy
    eits=parse_bullets(secmap.get('充能参数',{}).get('lines',[]))
    energy={}
    for it in eits: energy[it['label'].replace('**','').strip()]=it['value'].strip()
    # unknown sections
    known={'基础档案','角色标签','剧情人设','技能组','权阶','专武','专属装备','充能参数'}
    unknown_sections=[s['heading'] for s in secs if s['heading'] not in known]
    rec={'file':fn,'exportedAt':exportedAt,'source':source,'basic':basic,'tags':tags,'lore':lore,
         'skillRows':skill_rows,'skillBlocks':skill_blocks,'eidolons':eidolons,'weapon':weapon,'weaponTiers':tiers,
         'gear':gear,'energy':energy,'unknownSections':unknown_sections,'warnings':warnings,'errors':errors,
         'rawText':text}
    # P0-03：只给有【关系】段的角色（卡尔）加结构化关系；其余 12 人字段不变
    if relationships: rec['relationships']=relationships
    return rec

allrecs=[]
for f in sorted(os.listdir(DESK)):
    if f.endswith('.md'): allrecs.append(parse_one(os.path.join(DESK,f)))
json.dump(allrecs,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
rep=[]
for r in allrecs:
    rep.append(f"\n===== {r['file']} =====")
    rep.append(f"basic: {r['basic'].get('角色名称')} / {r['basic'].get('定位')} / {r['basic'].get('属性')} / {r['basic'].get('武器类型')} / {r['basic'].get('星级')} / {r['basic'].get('设计代际')}")
    rep.append(f"tags({len(r['tags'])}): "+', '.join(t['name'] for t in r['tags']))
    rep.append(f"lore keys: "+', '.join(r['lore'].keys()))
    rep.append(f"skills table={len(r['skillRows'])} blocks={len(r['skillBlocks'])}")
    rep.append("  rows: "+" | ".join(f"{x['slot']}:{x['name']} ({x['energyGain']}/{x['energyCost']})" for x in r['skillRows']))
    rep.append(f"eidolons={len(r['eidolons'])}; weapon keys={list(r['weapon'].keys())} tiers={len(r['weaponTiers'])}; gear keys={list(r['gear'].keys())}; energy={r['energy']}")
    rep.append(f"unknownSections={r['unknownSections']}")
    rep.append(f"WARNINGS ({len(r['warnings'])}): "+'; '.join(r['warnings'][:20]))
open(REPORT,'w',encoding='utf-8').write('\n'.join(rep))
print("parsed",len(allrecs),"warnings",sum(len(r['warnings']) for r in allrecs))
