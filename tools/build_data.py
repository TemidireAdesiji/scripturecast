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
    n=max(len(s) for s in systems); vs=[[] for _ in range(n)]; ch=[]
    # Every verse is printed under the same notes, so a line of poetry starts where most verses have a capital letter on the same note.
    WEAK=r'(the|of|in|to|and|a|an|my|his|her|our|your|thy|with|for|from|by|at|as|that|is|on|its|o|when)'
    HOLY=r"(I|I'm|I'll|I've|God|God's|Lord|Lord's|Thee|Thou|Thy|Thine|Him|His|He|Jesus|Jesus'|Christ|Christ's|Savior|Savior's|Saviour|Father|Father's|Son|Spirit|Spirit's|Holy|King|Lamb|Word|You|Your|Me|My|Redeemer|Master|Friend|Zion|Israel|Bethlehem|O|Oh|Who|Whom|Whose|Alleluia|Hallelujah|Amen|Trinity|Love|Light|Life|Heaven|Lord,|One|Three|Shepherd|Creator|Maker|Mary|David|David's|Jerusalem|Calvary|Scripture|Church|Sabbath|Satan|Adam|Eden|Jordan|Easter|Bread|Rock|Name|Victim|Paschal|Majesty|Ghost|Head|Lord's)[,;:.!?]*"
    def marks(x):   # (note number, place in the text, word) for every word
        x=x.replace('\\-','\xad'); o=[]; k=0; new=True
        for m in re.finditer(r'[^\s_*|-]+|[*_]|-|\s+',x):
            g=m[0]
            if g.isspace() : new=new or not re.search(r'-\s*$',x[:m.start()])
            elif g=='-': new=False
            elif g in '*_': k+=1
            else:
                if new: o.append((k,m.start(),re.sub(r'^\d+\.~?|^Refrain:~?|^Chorus:~?','',g).lstrip('~"“‘(\'`'),bool(re.match(r'\d+\.|Refrain|Chorus',g))))
                k+=1; new=False
        return o
    def cut(s):
        ms=[{k:(at,w,num) for k,at,w,num in marks(x)} for x in s]; out=[]; up=lambda o,k: k in o and o[k][1][:1].isupper(); holy=lambda o,k: bool(re.fullmatch(HOLY,o[k][1].replace('-','')))
        def stop(i,k): return bool(re.search(r'[,;:.!?]["\']*$',s[i][:ms[i][k][0]].rstrip(' *_|~')))
        ends=max((max(o) for o in ms if o),default=0); vote={k:sum(up(o,k) for o in ms)/len(s) for k in range(ends+1)}; places=[]
        if len(s)>1:
            for k in vote:
                near=sum(any(up(o,q) for q in (k-1,k,k+1)) for o in ms)/len(s); plain=sum(up(o,k) and (not holy(o,k) or stop(i,k)) for i,o in enumerate(ms))/len(s)
                if near>=(.7 if len(s)>2 else 1) and vote[k]>=.5 and plain>=.5 and not (places and k-places[-1]<2 and vote[places[-1]]>=vote[k]):
                    if places and k-places[-1]<2: places.pop()
                    places.append(k)
        for i,x in enumerate(s):
            o=ms[i]; b=[v[0] for v in o.values() if v[2]]
            if len(s)==1: b+=[o[k][0] for k in o if up(o,k) and (not holy(o,k) or stop(i,k))]
            for k in places:
                c=[q for q in (k,k-1,k+1) if up(o,q)]; c=[q for q in c if q==k and (stop(i,q) or not holy(o,q))] or [q for q in c if stop(i,q)] or [q for q in c if not holy(o,q)] or c
                if c: b.append(o[c[0]][0])
                elif k in o: b.append(o[k][0])
            for at in sorted(set(b),reverse=True): x=x[:at]+'\x01'+x[at:]
            out.append(x)
        return out
    for s in systems:
        c=cut(s)
        if len(s)==1 and n>1: ch.append(c[0])
        else:
            for i,x in enumerate(c): vs[i].append(x)
    def join(ls):
        x=''
        for l in ls: x=re.sub(r'[\s_*]*-[\s_*]*$','',x)+l.strip() if re.search(r'-[\s_*]*$',x) else x+' '+l.strip()
        o=[re.sub(r'^\s*(\d+\.|Refrain:?|Chorus:?)\s*','',fix(l)) for l in x.split('\x01')]; o=[l for l in o if l]; r=[]
        for l in o:   # a very short piece belongs to the line before it, unless the lines are all short
            if r and len(l)<9 and (l[:1].islower() or ' ' not in l) and len(r[-1])+len(l)<44: r[-1]+=' '+l
            else: r.append(l)
        # no line ends on a word such as "the", which belongs with the words after it
        o,r=r,[]
        for l in o:
            if r and re.fullmatch(r"[\w']+",r[-1]): r[-1]+=' '+l
            elif r and (m:=re.search(r'(?:^|\s)'+WEAK+'$',r[-1],re.I)):
                w=m[1]; head=r[-1][:m.start(1)].strip()
                if w[0].isupper() and head: r[-1]=head; r.append(w+' '+l)
                else: r[-1]+=' '+l
            else: r.append(l)
        return short(r)
    def short(o):
        r=[]
        for x in o:
            while len(x)>58:
                cuts=[m.end() for m in re.finditer(r'[,;:.!?]\s',x)]; mid=len(x)/2; c=min(cuts,key=lambda p:abs(p-mid)) if cuts and min(abs(p-mid) for p in cuts)<len(x)*.3 else min([m.end() for m in re.finditer(r'\s',x) if not re.search(r'(^|\s)'+WEAK+r'\s$',x[:m.end()],re.I)],key=lambda p:abs(p-mid),default=0)
                if c<1: break
                r+=short([x[:c].strip()]) if c>66 else [x[:c].strip()]; x=x[c:].strip()
            r.append(x)
        return [x for x in r if x]
    sec=[]
    for i,v in enumerate(vs):
        if v: sec.append(dict(id=f'v{i+1}',label=f'Verse {i+1}',lines=join(v)))
    # further verses are printed below the music, already in lines
    more=[]; 
    for l in re.findall(r'^W: *(.*)$',part,flags=re.M):
        l=fix(l); m=re.match(r'(\d+)\.\s*(.*)',l)
        if m: more.append((int(m[1]),[m[2]]))
        elif l and more and not re.match(r'(Refrain|Chorus)',l): more[-1][1].append(l)
    for k,ls in more:
        if k==len([q for q in sec if q['id'][0]=='v'])+1 and len(ls)>1 and sum(map(len,ls))<600: sec.append(dict(id=f'v{k}',label=f'Verse {k}',lines=short([y for y in ls if y])))
    if ch: sec.append(dict(id='c',label='Chorus',lines=join(ch)))
    if re.search(r'[\x80-\x9f]',json.dumps(sec,ensure_ascii=False)): skipped+=1; continue
    if any(re.match(r'(ing|tion|ed|ly|ness)\b',l) for x in sec for l in x['lines']): skipped+=1; continue
    a=re.search(r'^C: *Words(?: and Music)?:? *(.+)$',part,flags=re.M); au=a[1] if a else ''
    out.append(dict(id='hym'+re.match(r'\d+',part)[0],title=title,author=re.sub(r'\s+',' ',au)[:140],number=int(re.match(r'\d+',part)[0]),sections=sec))
seen=set(); out=[h for h in out if not(h['title'].lower() in seen or seen.add(h['title'].lower()))]
dump('hymns.json.gz',out); print('hymns',len(out),'skipped',skipped)
# ---- related verses: openbible.info cross references (CC BY). For every verse, the six that most readers voted for.
import zipfile,struct
OS='Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split()
at={}; n=0
for b,cs in enumerate(shape):
    for c,k in enumerate(cs):
        for v in range(k): at[f'{OS[b]}.{c+1}.{v+1}']=n; n+=1
top=[[] for _ in range(n)]
for l in zipfile.ZipFile(S+'xref/cross-references.zip').read('cross_references.txt').decode().split('\n')[1:]:
    c=l.split('\t')
    if len(c)<3: continue
    a,(x,*y),w=at.get(c[0]),c[1].split('-'),int(c[2]); f=at.get(x); t=at.get(y[0]) if y else f
    if a is None or f is None or t is None or w<3 or t<f or (y and x.rsplit('.',1)[0]!=y[0].rsplit('.',1)[0]): continue
    top[a].append((w,f,min(t-f,7)))
o=bytearray()
for l in top:
    l=sorted(l,key=lambda x:-x[0])[:6]
    for i in range(6): o+=struct.pack('<HB',l[i][1],l[i][2]) if i<len(l) else b'\xff\xff\0'
with open(O+'related.bin.gz','wb') as f:
    with gzip.GzipFile(fileobj=f,mode='wb',mtime=0,compresslevel=9) as g: g.write(bytes(o))
print('related',n,'verses',sum(1 for l in top if l),'with',os.path.getsize(O+'related.bin.gz')//1024,'KB')
