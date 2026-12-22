"""KJV and WEB from the open-bibles project (public domain), and psalm headings kept apart from verse 1 in English Bibles."""
import gzip,json,re,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D=R+'/resources/data/bibles/'; S=R+'/data-src/ob/'
OS='Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split()
US='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split()
def load(i): return json.load(gzip.open(D+i+'.json.gz'))
def save(o):
    with open(D+o['id']+'.json.gz','wb') as f:
        with gzip.GzipFile(fileobj=f,mode='wb',mtime=0,compresslevel=9) as g: g.write(json.dumps(o,ensure_ascii=False,separators=(',',':')).encode())
def tidy(t):
    import html
    t=html.unescape(re.sub(r'<[^>]+>','',t)).replace('¶',''); t=re.sub(r'\s+',' ',t).strip(); return re.sub(r' +([,.;:?!’)])',r'\1',t)
old=load('KJV'); shape=[[len(c) for c in b] for b in old['books']]
def pack(m):
    return [[[m.get((b,c+1,v+1),'') for v in range(max([n]+[k[2] for k in m if k[0]==b and k[1]==c+1]))] for c,n in enumerate(cs)] for b,cs in enumerate(shape)]
# KJV
s=open(S+'eng-kjv.osis.xml',encoding='utf8').read(); s=re.sub(r'<note\b.*?</note>','',s,flags=re.S); titles={}
for m in re.finditer(r'<chapter osisRef="Ps\.(\d+)"[^>]*/>(.*?)<verse ',s,flags=re.S):
    t=re.search(r'<title type="psalm"[^>]*>(.*?)</title>',m[2],flags=re.S)
    if t: titles[int(m[1])]=tidy(t[1])
s=re.sub(r'<title\b.*?</title>','',s,flags=re.S); k={}
from collections import defaultdict
for m in re.finditer(r'<verse osisID="([\w.]+)" sID="([^"]+)"[^>]*/>(.*?)<verse eID="\2" ?/>',s,flags=re.S):
    b,c,v=m[1].split('.')
    if b in OS: k[(OS.index(b),int(c),int(v))]=tidy(m[3])
print('KJV',len(k),'titles',len(titles)); nb=pack2=None
by=defaultdict(dict)
for (b,c,v),t in k.items(): by[(b,c)][v]=t
def pk(by): return [[[by[(b,c+1)].get(v+1,'') for v in range(max([0,*by[(b,c+1)].keys()]))] for c in range(len(cs))] for b,cs in enumerate(shape)]
nk=pk(by); w=lambda t: re.sub(r'[^a-z]','',t.lower()); diff=0; miss=0
for b,cs in enumerate(old['books']):
    for c,vs in enumerate(cs):
        for v,t in enumerate(vs):
            n=nk[b][c][v] if v<len(nk[b][c]) else ''
            if not n: miss+=1
            elif w(n)!=w(t) and not (b==18 and v==0): diff+=1; diff<13 and print('  differs',OS[b],c+1,v+1,'|',t[:90],'|',n[:90])
print('missing',miss,'different wording',diff)
# The older copy follows the standard 1769 wording, so its words are kept. LORD, GOD and similar capitals come from the marked up copy.
import difflib
T=lambda t: re.findall(r"[^\W\d_]+(?:[’'][^\W\d_]+)*|\W+",t); caps=0
for b,cs in enumerate(old['books']):
    for c,vs in enumerate(cs):
        for v,t in enumerate(vs):
            if b==18 and v==0 and c+1 in titles:
                tw=[w(x) for x in titles[c+1].split() if w(x)]; words=t.split(); i=j=0
                while j<len(tw) and i<len(words):
                    if w(words[i]): j+=1
                    i+=1
                t=' '.join(words[i:]); n1=nk[b][c][0]
                if w(t)!=w(n1): print('  psalm',c+1,'|',t[:60],'|',n1[:60]); t=n1
            x,y=T(t),T(nk[b][c][v]); sm=difflib.SequenceMatcher(None,[q.lower() for q in x],[q.lower() for q in y],autojunk=False)
            for bl in sm.get_matching_blocks():
                for q in range(bl.size):
                    g=y[bl.b+q]
                    if len(g)>1 and g.isupper() and not x[bl.a+q].isupper(): x[bl.a+q]=g; caps+=1
            vs[v]=''.join(x)
print('capitals restored',caps); nk=old['books']; print(nk[18][22][0],'|',nk[1][2][13],'|',nk[18][109][0],'|',nk[18][17][0])
save({**old,'books':nk,'titles':titles})
# WEB
s=open(S+'eng-web.usfx.xml',encoding='utf8').read(); s=re.sub(r'<(f|x)\b[^>]*>.*?</\1>','',s,flags=re.S); s=re.sub(r'<(d|s|h|toc|id|cl|ms|mt|sp|qs|rem)\b[^>/]*>.*?</\1>',lambda m: m[0] if m[1]=='qs' else ' ',s,flags=re.S); wb=defaultdict(dict)
for m in re.finditer(r'<book id="(\w+)"[^>]*>(.*?)</book>',s,flags=re.S):
    if m[1] not in US: continue
    b=US.index(m[1]); c=0
    for x in re.finditer(r'<c id="(\d+)"[^>]*/?>|<v id="(\d+)[^"]*"[^>]*/>(.*?)<ve ?/>',m[2],flags=re.S):
        if x[1]: c=int(x[1])
        else: wb[(b,c)][int(x[2])]=tidy(x[3])
o=dict(id='WEB',name='World English Bible',lang='en',license='Public domain',books=pk(wb)); n=sum(1 for q in wb.values() for t in q.values() if t); print('WEB',n,wb[(42,3)][16],wb[(18,23)][1]); save(o)
# headings in the others
H=re.compile(r"\b(Psalme?s?|Song|Maschil|Maskil|Michtam|Miktam|musici[ao]n|overseer|choir|excell|Prayer|Praise by|Shiggaion|contemplation|instruction|David|Dauid|Asaph|Korah|Korahites|Solomon|Moses|Neginoth|Alamoth|Gittith|To the|For the|By |Of |A poem|remembrance|Ethan|Heman|Jeduthun|teach|instruments|ascents|degrees|meditation|Destroy|dedication)",re.I)
for i in ['BSB','ASV','NHEB','YLT','Darby','Webster','Geneva1599']:
    b=load(i); P=b['books'][18]; T={}; odd=[]
    for p in titles:
        if p>len(P) or not P[p-1]: continue
        t=P[p-1][0]; parts=re.split(r'(?<=[.!?:])\s+(?=["“‘\'A-Z(-])',t); h=[]; want=len(titles[p].split())
        while len(parts)>1 and (re.match(r'(--)?(A |An )?(Psalme?|Song|Maschil|Maskil|Michtam|Miktam|By a servant|By David)\b|(When|On the day|After|Who|A maskil|A michtam)\b(?=.*(David|Dauid|Nathan|Saul|Ziph|Doeg|Absalom|cave|Philistines))|(And )?he said[:,]$',parts[0],re.I) or (H.search(parts[0]) and sum(len(x.split()) for x in h)+len(parts[0].split())<=want*1.9+7 and not (h and sum(len(x.split()) for x in h)>=want*.75))): h.append(parts.pop(0))
        if h and p==18: parts[0]=re.sub(r'^.*?\bhe sai[dt]h?[:,] (?=[“"‘]?I )','',parts[0],flags=re.I|re.S); parts[0]=re.sub(r'^(And )?he sai[dt]h?[:,] ','',parts[0],flags=re.I); parts[0]=parts[0][0].upper()+parts[0][1:]
        if h: T[p]=' '.join(h); P[p-1][0]=' '.join(parts)
        else: odd.append(p)
    b['books']=[[[re.sub(r'\bO([A-Z][a-z]+)',r'O \1',v) for v in c] for c in x] for x in b['books']]; b['books'][18]=[[re.sub(r'^--','',v) for v in c] for c in b['books'][18]]; P=b['books'][18]; b['titles']=T; save(b); print(i,'headings moved',len(T),'of',len(titles),'left',odd[:30]); print('   ',P[2][0][:70],'|',P[22][0][:60],'|',P[17][0][:60],'|',P[50][0][:60])
ix=json.load(open(D+'index.json')); ix=[x for x in ix if x['id']!='WEB']; ix[0]['verses']=len(k); ix.insert(2,dict(id='WEB',abbr='WEB',name='World English Bible',lang='en',license='Public domain',verses=n)); json.dump(ix,open(D+'index.json','w'),ensure_ascii=False)
