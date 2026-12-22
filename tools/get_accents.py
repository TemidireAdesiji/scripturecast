# Fetches a small public set of accented English (EdAcc, University of Edinburgh, CC BY-SA) for testing only. Not shipped.
import json,urllib.request as u,os,collections,concurrent.futures as cf,random
O='test-audio/accents';os.makedirs(O,exist_ok=True);random.seed(4)
def rows(a):
  s,o=a
  for _ in range(3):
    try: return json.load(u.urlopen(f'https://datasets-server.huggingface.co/rows?dataset=edinburghcstr/edacc&config=default&split={s}&offset={o}&length=60',timeout=40))['rows']
    except Exception as e: err=e
  return []
jobs=[(s,o) for s,n in(('test',9000),('validation',9000)) for o in range(0,n,300)]
per=collections.defaultdict(list)
with cf.ThreadPoolExecutor(6) as ex:
  for R in ex.map(rows,jobs):
    for r in R:
      r=r['row'];t=r['text']
      if 14<=len(t.split())<=45 and '<' not in t: per[r['accent']].append(r)
L=[]
for a,rs in per.items(): random.shuffle(rs); L+=[(a,r) for r in rs[:8]]
def get(x):
  i,(a,r)=x;f=f'{O}/{i:03}.wav'
  try: open(f+'.src','wb').write(u.urlopen(r['audio'][0]['src'],timeout=40).read()); os.system(f'ffmpeg -loglevel error -y -i {f}.src -ar 16000 -ac 1 {f}'); os.remove(f+'.src'); return dict(f=f,accent=a,text=r['text'])
  except Exception as e: return None
with cf.ThreadPoolExecutor(6) as ex: D=[x for x in ex.map(get,enumerate(L)) if x]
json.dump(D,open(O+'/list.json','w')); print(len(D),{a:len(r) for a,r in per.items()})
