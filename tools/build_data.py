"""Builds the packaged Bible, Greek/Hebrew and hymn data from openly licensed sources."""
import json,gzip,re,glob,os,html
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S=R+'/data-src/'; O=R+'/resources/data/'
def dump(p,o):
    with open(O+p,'wb') as f:
        with gzip.GzipFile(fileobj=f,mode='wb',mtime=0,compresslevel=9) as g: g.write(json.dumps(o,ensure_ascii=False,separators=(',',':')).encode())
    print(p,os.path.getsize(O+p)//1024,'KB')
KN=[b['name'] for b in json.load(open(S+'KJV.json'))['books']]
kjv=json.load(open(S+'KJV.json'))
shape=[[len(c['verses']) for c in b['chapters']] for b in kjv['books']]
META=[('KJV','King James Version','en','Public domain'),('BSB','Berean Standard Bible','en','Public domain'),('ASV','American Standard Version (1901)','en','Public domain'),
('NHEB','New Heart English Bible','en','Public domain'),('YLT',"Young's Literal Translation",'en','Public domain'),('Darby','Darby Bible','en','Public domain'),
('Webster','Webster Bible','en','Public domain'),('Geneva1599','Geneva Bible (1599)','en','Public domain'),
('SpaRV','Reina-Valera (1909)','es','Public domain'),('FreJND','Bible Darby (1885)','fr','Public domain'),('GerElb1905','Elberfelder (1905)','de','Public domain'),
('PorBLivre','Bíblia Livre','pt','CC BY 3.0'),('RusSynodal','Синодальный перевод','ru','Public domain'),('DutSVV','Statenvertaling','nl','Public domain')]
def clean(t):
    t=html.unescape(re.sub(r'<[^>]+>','',t)); t=re.sub(r'[\[\]{}¶]','',t); t=re.sub(r'^\s*\[?\d+\]?\s+(?=\D)','',t) if False else t
    return re.sub(r'\s+',' ',t).strip()
idx=[]
for id,name,lang,lic in META:
    p=S+id+'.json'
    if not os.path.exists(p): os.system(f'curl -sf https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/{id}.json -o {p}')
    d=json.load(open(p)); by={b['name']:b for b in d['books']}
    books=[]; n=0
    for bi,bn in enumerate(KN):
        b=by.get(bn); chs=[]
        for c in (b['chapters'] if b else []):
            m={v['verse']:clean(v['text']) for v in c['verses']}
            while len(chs)<c['chapter']-1: chs.append([])
            chs.append([m.get(i,'') for i in range(1,max(m or {0:0})+1)]); n+=sum(1 for x in m.values() if x)
        books.append(chs)
    dump(f'bibles/{id}.json.gz',dict(id=id,name=name,lang=lang,license=lic,books=books)); idx.append(dict(id=id,abbr={'Geneva1599':'GNV','SpaRV':'RVR09','FreJND':'DBYF','GerElb1905':'ELB','PorBLivre':'BLIVRE','RusSynodal':'SYNOD','DutSVV':'SVV','Darby':'DARBY','Webster':'WBT'}.get(id,id),name=name,lang=lang,license=lic,verses=n)); print(id,n)
json.dump(idx,open(O+'bibles/index.json','w'),ensure_ascii=False)
# ---- original languages
AB='Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Ezk Dan Hos Jol Amo Oba Jon Mic Nam Hab Zep Hag Zec Mal Mat Mrk Luk Jhn Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev'.split()
ab={a:i for i,a in enumerate(AB)}
verses={}; used=set()
for f in sorted(glob.glob(S+'step/Translators Amalgamated OT+NT/TA*.txt')):
    nt='TAGNT' in f
    for l in open(f,encoding='utf8'):
        m=re.match(r'^([1-3]?[A-Za-z]{2,3})\.(\d+)\.(\d+)(?:\([^)]*\))?(?:\[[^\]]*\])?(?:\{[^}]*\})?#(\d+)=(\S*)',l)
        if not m or m[1] not in ab: continue
        c=l.rstrip('\n').split('\t'); k=(ab[m[1]],int(m[2]),int(m[3]))
        if nt:
            if 'K' not in m[5].upper(): continue   # words behind the KJV (Textus Receptus)
            w=re.match(r'(.*?)\s*\((.*?)\)',c[1]); word,tr=(w[1],w[2]) if w else (c[1],'')
            g=c[2]; sn=re.match(r'G\d{4}',c[3]); 
        else:
            if m[5].startswith(('Q(K)','K')): continue
            word,tr,g=c[1].split('\\')[0].replace('/',''),c[2].replace('/',''),c[3].replace('/','')
            sn=re.search(r'\{(H\d{4})',c[4])
            sn=sn and re.match(r'H\d{4}',sn[1])
        sid=sn[0] if sn else ''
        if sid: used.add(sid)
        verses.setdefault(k,[]).append([word.strip(),tr.strip(),re.sub(r'\s+',' ',g).strip(),sid])
print('verses with words',len(verses),'strongs',len(used))
bk=[{} for _ in range(66)]
for (b,c,v),w in verses.items(): bk[b][f'{c}:{v}']=w
dump('original.json.gz',bk)
def js(p):
    t=open(p,encoding='utf8').read(); return json.loads(t[t.index('{',t.index('=')):t.rindex('}')+1])
lex={}
for f,p in(('sg.js','G'),('sh.js','H')):
    for k,v in js(S+f).items():
        i=p+k[1:].zfill(4)
        lex[i]=dict(w=v.get('lemma',''),t=v.get('translit') or v.get('xlit',''),p=v.get('pron',''),d=(v.get('strongs_def')or'').strip(),k=(v.get('kjv_def')or'').strip(),o=(v.get('derivation')or'').strip())
for f in glob.glob(S+'step/Lexicons/TBES*.txt'):
    for l in open(f,encoding='utf8'):
        c=l.rstrip('\n').split('\t')
        if len(c)>7 and re.match(r'^[GH]\d{4}$',c[0]):
            e=lex.setdefault(c[0],dict(w=c[3],t=c[4],p='',d='',k='',o=''))
            if 'g' not in e:
                e['g']=c[6]; x=re.sub(r'<br\s*/?>','\n',c[7],flags=re.I); x=html.unescape(re.sub(r'<[^>]+>','',x)); e['l']=re.sub(r'[ \t_]+',' ',x).strip()[:900]
dump('lexicon.json.gz',lex)
# ---- hymns: only entries whose words, music and setting are all marked public domain
t=open(S+'hymnal.abc',encoding='latin1').read(); out=[]; skipped=0
for part in re.split(r'\nX: *',t)[1:]:
    head='\n'.join(re.findall(r'^[CTS]:.*$',part,flags=re.M)); cr=re.findall(r'^C: *copyright:(.*)$',part,flags=re.M|re.I)
    words=' '.join(re.findall(r'^C:.*Words.*$',part,flags=re.M)); yrs=[int(y) for y in re.findall(r'\b(1[89]\d\d|20\d\d)\b',words)]
    if not cr or not re.match(r'\s*public domain\.',cr[0],re.I) or re.search(r'copyright \d{4}|©|used by permission',head,re.I) or not yrs and '1' not in words or any(y>=1929 for y in yrs): skipped+=1; continue
    title=re.search(r'^T: *(.+)$',part,flags=re.M)[1].strip(); systems=[]; cur=[]
    for l in part.split('\n'):
        if l.startswith('w:'): cur.append(l[2:].strip())
        elif l.startswith('%') : continue
        elif cur: systems.append(cur); cur=[]
    if cur: systems.append(cur)
    if not systems: skipped+=1; continue
    def fix(s):
        s=re.sub(r'\$\d\w?','',s).replace('``','"').replace("''",'"').replace('\xad','-')
        s=s.replace('\\-','-').replace('\\',' ')
        s=re.sub(r"(?<=[\w'])[\s_*]*-[-\s_*]+(?=[\w'])",'',s)   # join sung syllables
        s=re.sub(r'[*_|]+',' ',s).replace('~',' ')
        return re.sub(r'\s+([,.;:!?])',r'\1',re.sub(r'\s+',' ',s)).strip()
    n=max(len(s) for s in systems); vs=[[] for _ in range(n)]; ch=[]; cont=None
    for s in systems:
        if len(s)==1 and n>1: ch.append(s[0])
        else:
            for i,x in enumerate(s): vs[i].append(x)
    def join(ls):
        o=[]
        for x in ls:
            x=x.strip()
            if o and re.search(r'-[\s_*]*$',o[-1]): 
                a,_,b=x.partition(' '); o[-1]=re.sub(r'[\s_*]*-[\s_*]*$','',o[-1])+a; x=b
            if x: o.append(x)
        o=[re.sub(r'^\s*(\d+\.|Refrain:?|Chorus:?)\s*','',fix(x)) for x in o]; r=[]
        for x in o:
            if len(x)>46:
                cuts=[m.end() for m in re.finditer(r'[,;:.!?]\s',x)]; mid=len(x)/2; c=min(cuts,key=lambda p:abs(p-mid)) if cuts and min(abs(p-mid) for p in cuts)<len(x)*.25 else x.rfind(' ',0,int(mid)+4)+1
                r+= [x[:c].strip(),x[c:].strip()]
            else: r.append(x)
        return [x for x in r if x]
    sec=[]
    for i,v in enumerate(vs):
        if v: sec.append(dict(id=f'v{i+1}',label=f'Verse {i+1}',lines=join(v)))
    if ch: sec.append(dict(id='c',label='Chorus',lines=join(ch)))
    if re.search(r'[\x80-\x9f]',json.dumps(sec,ensure_ascii=False)): skipped+=1; continue
    if any(re.match(r'(ing|tion|ed|ly|ness)\b',l) for x in sec for l in x['lines']): skipped+=1; continue
    a=re.search(r'^C: *Words(?: and Music)?:? *(.+)$',part,flags=re.M); au=a[1] if a else ''
    out.append(dict(id='hym'+re.match(r'\d+',part)[0],title=title,author=re.sub(r'\s+',' ',au)[:140],number=int(re.match(r'\d+',part)[0]),sections=sec))
seen=set(); out=[h for h in out if not(h['title'].lower() in seen or seen.add(h['title'].lower()))]
dump('hymns.json.gz',out); print('hymns',len(out),'skipped',skipped)
