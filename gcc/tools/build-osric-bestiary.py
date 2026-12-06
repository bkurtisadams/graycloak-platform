#!/usr/bin/env python3
# build-osric-bestiary.py v0.1.0 — reads the OSRIC 3.0 Gamemaster Guide PDF (Chapter Ten, PDF pages 89-260) and writes
# ../adnd-bestiary.js. Needs: pip install pdfplumber. Run from gcc\tools:
#   py build-osric-bestiary.py "C:\path\to\OSRIC_3.0_Gamemaster_Guide.pdf"
# Steps: words with positions per page -> stat-block tables (label column, one value column per monster) -> normalised
# entries. Entries the script could not read cleanly carry check: [...] in the output; their list goes to checks.txt.
import sys, os, re, json, tempfile
TMP = tempfile.mkdtemp()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'adnd-bestiary.js')

# ── 1. words ──
import pdfplumber
PDF=sys.argv[1]
pages=[]
with pdfplumber.open(PDF) as pdf:
    for pno in range(88, 260):
        p=pdf.pages[pno]
        ws=p.extract_words(extra_attrs=['fontname','size'])
        pages.append({'p':pno+1,'W':p.width,'H':p.height,'w':[[w['text'],round(w['x0'],1),round(w['top'],1),w['fontname'].split('+')[-1],round(w['size'],1),round(w['x1'],1)] for w in ws if w['top']<p.height-50]})
json.dump(pages,open(os.path.join(TMP,'words.json'),'w'))

# ── 2. tables ──
P=json.load(open(os.path.join(TMP,'words.json')))
LABELS=['NO. ENCOUNTERED','ARMOUR CLASS','HIT DICE','MELEE ATTACKS','RANGED ATTACKS','LAIR CHANCE','FREQUENCY','SIZE','ALIGNMENT','MOVE','SENSES','INTELLIGENCE','MORALE','LOOT','EXPERIENCE']
def lines_of(ws):
    ws=sorted(ws,key=lambda w:(w[2],w[1])); out=[]
    for w in ws:
        if out and abs(out[-1]['top']-w[2])<2.5: out[-1]['w'].append(w)
        else: out.append({'top':w[2],'w':[w]})
    for l in out: l['w'].sort(key=lambda w:w[1])
    return out
tables=[]
for pg in P:
    ws=pg['w']; W=pg['W']
    # label anchors: first word of a label at a line start
    anchors=[]
    for w in ws:
        for lab in LABELS:
            first=lab.split()[0]
            if w[0]==first:
                rest=lab.split()[1:]
                same=[x for x in ws if abs(x[2]-w[2])<2 and x[1]>w[1] and x[1]<w[1]+90]
                same.sort(key=lambda x:x[1])
                if [x[0] for x in same[:len(rest)]]==rest and w[3].startswith('OpenSans') and w[4]<10:
                    # must be a label: uppercase and followed by gap
                    anchors.append({'lab':lab,'x':w[1],'top':w[2],'xend':(same[len(rest)-1][5] if rest else w[5])})
    # group anchors into tables by x and sequence starting at FREQUENCY
    freqs=sorted([a for a in anchors if a['lab']=='FREQUENCY'],key=lambda a:(a['x'],a['top']))
    for f in freqs:
        col=[a for a in anchors if abs(a['x']-f['x'])<3 and a['top']>=f['top']-1]
        col.sort(key=lambda a:a['top'])
        rows=[]
        for a in col:
            if rows and a['top']-rows[-1]['top']>40: break
            if a['lab'] in [r['lab'] for r in rows]: break
            rows.append(a)
            if a['lab']=='EXPERIENCE': break
        top0=rows[0]['top']-1; top1=rows[-1]['top']+12
        # right bound: another table's label on these rows
        others=[a for a in anchors if a['x']>f['x']+60 and top0-30<a['top']<top1]
        xr=min([a['x'] for a in others],default=W)-2
        xl=max(r['xend'] for r in rows)+4
        # header (variant names) just above FREQUENCY within 30px
        hdr=[w for w in ws if f['top']-30<w[2]<f['top']-2 and xl-5<=w[1]<xr]
        hl=lines_of(hdr)
        name_ws=[w for w in ws if f['top']-60<w[2]<f['top']-2 and w[4]>=10.4 and f['x']-10<w[1]<xr]
        # value columns from FREQUENCY row if header absent
        def cells(line_ws, gap=14):
            cs=[]
            for w in sorted(line_ws,key=lambda w:w[1]):
                if cs and w[1]-cs[-1]['x1']<gap: cs[-1]['t'].append(w[0]); cs[-1]['x1']=w[5]
                else: cs.append({'x0':w[1],'x1':w[5],'t':[w[0]]})
            return cs
        hdr_small=[w for w in hdr if w[4]<10.4 and re.match(r"^[A-Z(][A-Z0-9()’',.&/\-]*$",w[0]) and re.search(r'[A-Z]{2}',w[0]) and w[0] not in ('ATK/DEF','HD','HP')]
        if hdr_small:
            hc=cells(hdr_small)
            # merge header lines that are wraps: use x0 clusters
            xs=[]
            for c in sorted(hc,key=lambda c:c['x0']):
                if xs and abs(c['x0']-xs[-1]['x0'])<12: xs[-1]['t']+=c['t']
                else: xs.append(c)
            colx=[c['x0'] for c in xs]; vnames=[' '.join(c['t']) for c in xs]
        else:
            colx=[xl]; vnames=[None]
        if f['x']<W/2 and (not hdr_small or max(w[5] for w in hdr_small)<W/2): xr=min(xr,W/2-6)
        if f['x']>=W/2-20: xr=W
        lr=[r for r in rows if r['lab']=='LAIR CHANCE']
        if lr:
            lt=[w for w in ws if abs(w[2]-lr[0]['top'])<2 and xl-6<=w[1]<xr and re.match(r'^(Nil|\d+%)$',w[0])]
            prev=[w for w in ws if abs(w[2]-lr[0]['top'])<2 and xl-6<=w[1]<xr]
            starts=[w for w in lt if not any(p[5]<w[1] and w[1]-p[5]<6 for p in prev)]
            if len(starts)>len(colx):
                colx=[w[1] for w in sorted(starts,key=lambda w:w[1])]
                if hdr_small:
                    names=[]
                    for i,x in enumerate(colx):
                        x2=colx[i+1] if i+1<len(colx) else xr
                        names.append(' '.join(w[0] for w in sorted([w for w in hdr_small if x-8<=w[1]<x2-8],key=lambda w:(w[2],w[1]))))
                    vnames=names
                else: vnames=[None]*len(colx)
        # assign value words
        area=[w for w in ws if top0-12<w[2]<top1 and xl-6<=w[1]<xr]
        vals=[{r['lab']:[] for r in rows} for _ in colx]
        for w in area:
            r=min(rows,key=lambda r:abs(r['top']-w[2]))
            if abs(r['top']-w[2])>14: continue
            j=max([i for i,x in enumerate(colx) if w[1]>=x-6] or [0])
            vals[j][r['lab']].append((w[2],w[1],w[0]))
        out=[]
        for j in range(len(colx)):
            d={k:' '.join(t for _,_,t in sorted(v)) for k,v in vals[j].items()}
            out.append({'variant':vnames[j],**d})
        tables.append({'page':pg['p']-1,'name':' '.join(w[0] for w in sorted(name_ws,key=lambda w:(w[2],w[1]))),'x':f['x'],'top':f['top'],'variants':out})
json.dump(tables,open(os.path.join(TMP,'tables.json'),'w'),indent=1)
n=sum(len(t['variants']) for t in tables)
print(len(tables),'tables',n,'monsters')

# ── 3. entries ──
import collections
T=json.load(open(os.path.join(TMP,'tables.json')))
SIZE={'tiny':'T','small':'S','medium':'M','large':'L','huge':'H','gigantic':'G'}
def sc(s): return s[:1].upper()+s[1:].lower() if s else s
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
def num(s): 
    m=re.search(r'-?\d[\d,]*',s or ''); return int(m.group().replace(',','')) if m else None
out={}; checks=[]
prevname=''
for t in T:
    tname=(t['name'] or '').strip() or prevname
    tname=re.sub(r'\s*Languages.*','',tname)
    vs=' '.join((v.get('variant') or '') for v in t['variants'])
    if not (t['name'] or '').strip() and 'GOLEM' in vs: tname='Golem'
    if not (t['name'] or '').strip() and 'WERE' in vs: tname='Lycanthrope'
    prevname=tname
    for v in t['variants']:
        var=(v.get('variant') or '').strip()
        var=re.sub(r'(\w)- (\w)',r'\1\2',var)
        label=sc(tname)+(f' ({var.lower()})' if var else '')
        e={'name':label,'page':t['page']}
        why=[]
        raw={k:(v.get(k) or '').strip() for k in ['FREQUENCY','NO. ENCOUNTERED','SIZE','ALIGNMENT','MOVE','ARMOUR CLASS','HIT DICE','MELEE ATTACKS','RANGED ATTACKS','SENSES','LAIR CHANCE','INTELLIGENCE','MORALE','LOOT','EXPERIENCE']}
        e['freq']=raw['FREQUENCY']; e['noEnc']=raw['NO. ENCOUNTERED']; e['align']=raw['ALIGNMENT']; e['int']=raw['INTELLIGENCE']; e['senses']=raw['SENSES']
        sz=raw['SIZE'].split()[0].lower() if raw['SIZE'] else ''
        e['size']=SIZE.get(sz); 
        if not e['size']: why.append('size')
        mv=raw['MOVE']; m=re.findall(r'(\d+)ft\s*(\w+)?',mv)
        e['move']=None
        for n,kind in m:
            k=(kind or '').lower()
            if k.startswith('fly'): e['fly']=int(n)
            elif k.startswith('swim'): e['swim']=int(n)
            elif k.startswith('burrow'): e['burrow']=int(n)
            elif k.startswith('climb') or k.startswith('web'): e['climb']=int(n)
            elif e['move'] is None: e['move']=int(n)
        if e['move'] is None and not any(k in e for k in ('fly','swim')): why.append('move')
        act=raw['ARMOUR CLASS'].replace('–','-')
        m=re.search(r'(-?\d+)\s*\[',act) or re.match(r'^(-?\d+)$',act)
        e['ac']=int(m.group(1)) if m else None
        if len(act)>8: e['acText']=raw['ARMOUR CLASS']
        if e['ac'] is None: why.append('ac')
        hd=raw['HIT DICE']
        m=re.match(r'^(\d+)\s*([+-])\s*(\d+)$',hd); m2=re.match(r'^(\d+)$',hd); m3=re.match(r'^(\d+d\d+(?:[+-]\d+)?|\d+)\s*(?:hit points|hp)$',hd,re.I)
        if m: e['hd']={'hitDice':int(m.group(1)),'modifier':'plus' if m.group(2)=='+' else 'minus','bonus':int(m.group(3))}
        elif m2: e['hd']={'hitDice':int(hd),'modifier':None,'bonus':0}
        elif m3: e['hd']={'hitDice':0,'modifier':None,'bonus':0}; e['hp']=m3.group(1)
        else:
            hh=hd.replace('–','-')
            r=re.match(r'^(\d+)\s*(?:to|-|or)\s*(\d+)',hh) or re.match(r'^(\d+),\s*(?:\d+,\s*)*(?:or\s*)?(\d+)$',hh)
            g=re.match(r'^(\d+)\s*\(?\+\s*(\d+d\d+)',hh)
            p=re.match(r'^(\d+) hit points?$',hh)
            if r: e['hd']={'hitDice':int(r.group(1)),'modifier':None,'bonus':0}; e['hdRange']=[int(r.group(1)),int(r.group(2))]
            elif g: e['hd']={'hitDice':int(g.group(1)),'modifier':None,'bonus':0}; e['hpBonus']=g.group(2)
            elif p: e['hd']={'hitDice':0,'modifier':None,'bonus':0}; e['hp']=p.group(1)
            else: e['hd']=None; why.append('hd')
            e['hdText']=hd
        atk=raw['MELEE ATTACKS']; attacks=[]
        for cnt,nm,d in re.findall(r'(\d+)\s+([a-z][a-z \-’\']*?)\s*\((\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)[^)]*\)',atk):
            for _ in range(int(cnt)): attacks.append({'name':nm.strip().rstrip('s') if int(cnt)>1 else nm.strip(),'dmg':d.replace(' ','')})
        if ' or ' in atk and attacks:
            # keep the first alternative only
            first=atk.split(' or ')[0]; attacks=[]
            for cnt,nm,d in re.findall(r'(\d+)\s+([a-z][a-z \-’\']*?)\s*\((\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)[^)]*\)',first):
                for _ in range(int(cnt)): attacks.append({'name':nm.strip().rstrip('s') if int(cnt)>1 else nm.strip(),'dmg':d.replace(' ','')})
        m=re.match(r'^(\d+)\s*\(([\dd+/\-]+)\)$',atk)
        if m and not attacks: attacks=[{'name':'attack','dmg':x} for x in m.group(2).split('/')]
        if not attacks and re.search(r'weapon',atk,re.I): attacks=[{'name':'weapon','dmg':'1d8','byWeapon':True}]
        if not attacks:
            first=re.split(r'\bor\b',atk)[0]
            dice=[d.replace(' ','') for d in re.findall(r'\d+d\d+(?:\s*\+\s*\d+(?!d))?',first)]
            lead=re.match(r'^(\d+)\b',first)
            if '/' in first and len(dice)>1: attacks=[{'name':'attack','dmg':d} for d in dice]
            elif len(dice)==1 and lead and int(lead.group(1))>1 and not first.startswith(dice[0]): attacks=[{'name':'attack','dmg':dice[0]}]*int(lead.group(1))
            elif dice:
                for d in dice:
                    w=re.search(r'([A-Za-z][a-z \-]*?)\s*\(?'+re.escape(d.split('+')[0]),first)
                    attacks.append({'name':(w.group(1).strip().lower() if w else 'attack'),'dmg':d})
            if attacks: e['atkApprox']=True
        e['attacks']=attacks
        if not attacks and not re.match(r'^(nil|none|special|0)',atk.strip(),re.I): why.append('attacks')
        e['atkText']=atk
        if raw['RANGED ATTACKS']: e['rangedText']=raw['RANGED ATTACKS']
        lc=raw['LAIR CHANCE']; m=re.match(r'^(\d+)%',lc)
        e['lair']=int(m.group(1)) if m else (0 if lc.lower().startswith('nil') else None)
        if e['lair'] is None: why.append('lair')
        mo=raw['MORALE']; e['morale']=num(mo) if re.match(r'^\d',mo) else None
        xp=raw['EXPERIENCE']; m=re.match(r'^([\d,]+)\s*\+\s*([\d,]+)\s*(?:/|per )\s*hp\.?$',xp,re.I)
        if m: e['xp']=[int(m.group(1).replace(',','')),int(m.group(2).replace(',',''))]
        else:
            e['xp']=None; e['xpText']=xp
            pairs=re.findall(r'(\d+)\s*HD:\s*([\d,]+)\s*\+\s*([\d,]+)/hp',xp,re.I)
            if pairs: e['xpByHd']={int(a):[int(b.replace(',','')),int(c.replace(',',''))] for a,b,c in pairs}
            else: why.append('xp')
        # loot
        lt=raw['LOOT']; carried=[]; lair=[]
        if lt and not lt.lower().startswith('nil'):
            for part in re.split(r';',lt):
                p=part.strip(); tgt=None
                if re.search(r'\beach\b',p): tgt=carried; p=re.sub(r'\beach\b','',p)
                if re.search(r'in lair',p): tgt=lair; p=re.sub(r',?\s*in lair,?','',p)
                for kind,nums in re.findall(r'(Individual|Hoard|Cache)\s+([\d ,()x×and]+)',p):
                    for n,mult in re.findall(r'(\d+)\s*(\((?:x|×)\d+\))?',nums.replace(' and ',', ')):
                        spec=f'{kind} {n}'+(' x'+re.sub(r'\D','',mult) if mult else '')
                        dest=tgt if tgt is not None else (carried if kind=='Individual' else lair)
                        dest.append(spec)
            if re.search(r'doubled',lt): lair=[x+' x2' if ' x' not in x else x for x in lair]
            if not carried and not lair: why.append('loot')
        e['loot']={}
        if carried: e['loot']['carried']=carried if len(carried)>1 else carried[0]
        if lair: e['loot']['lair']=lair if len(lair)>1 else lair[0]
        e['lootText']=lt
        if why: e['check']=why; checks.append((label,t['page'],why))
        k=slug(label); i=2
        while k in out: k=f'{slug(label)}-{i}'; i+=1
        out[k]=e
json.dump(out,open(os.path.join(TMP,'bestiary.json'),'w'),indent=0,ensure_ascii=False)
print(len(out),'entries,',len(checks),'to check')
open(os.path.join(TMP,'checks.txt'),'w').write('\n'.join(f'{c[1]}\t{c[0]}\t{",".join(c[2])}' for c in checks))

# ── 4. adnd-bestiary.js ──
B=json.load(open(os.path.join(TMP,'bestiary.json')))
keep=['name','page','freq','noEnc','size','align','int','move','fly','swim','burrow','climb','ac','hd','hp','hdRange','hpBonus','attacks','atkApprox','lair','morale','xp','xpByHd','loot','check','acText','hdText','xpText','atkText','lootText','senses']
lines=[]
for k,e in sorted(B.items()):
    o={x:e[x] for x in keep if x in e and e[x] not in (None,'',[],{})}
    if 'check' not in o:
        for t in ('atkText','lootText'): o.pop(t,None)
    lines.append('    '+json.dumps(k)+': '+json.dumps(o,ensure_ascii=False)+',')
src=open(OUT,encoding='utf-8').read()
a=src.index('  const B = {\n')+len('  const B = {\n'); z=src.index('\n  };\n  const norm')
open(OUT,'w',encoding='utf-8').write(src[:a]+'\n'.join(lines)+src[z:])
print('wrote',OUT,len(lines),'entries; see',os.path.join(TMP,'checks.txt'))
