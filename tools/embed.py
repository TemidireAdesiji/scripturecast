"""Computes verse meaning vectors. usage: embed.py model translation out.npy shard nshards"""
import sys,json,gzip,numpy as np,onnxruntime as ort,os
from tokenizers import Tokenizer
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); m,tr,out,sh,ns=sys.argv[1:6]; sh=int(sh);ns=int(ns)
tk=Tokenizer.from_file(f'{R}/models-src/{m}/tokenizer.json'); tk.enable_truncation(128); tk.enable_padding()
o=ort.SessionOptions(); o.intra_op_num_threads=1
s=ort.InferenceSession(f'{R}/models-src/{m}/model_quantized.onnx',o)
kj=json.load(gzip.open(f'{R}/resources/data/bibles/KJV.json.gz'))['books']; b=json.load(gzip.open(f'{R}/resources/data/bibles/{tr}.json.gz'))['books']
T=[]
for bi,bk in enumerate(kj):
    for ci,c in enumerate(bk):
        for vi,v in enumerate(c):
            try: t=b[bi][ci][vi] or v
            except IndexError: t=v
            T.append(t)
n=len(T); ix=list(range(n))[sh::ns]; ix.sort(key=lambda i:len(T[i])); V=np.zeros((n,384),np.float32)
for k in range(0,len(ix),32):
    J=ix[k:k+32]; e=tk.encode_batch([T[i] for i in J]); a=np.array([x.ids for x in e],np.int64); am=np.array([x.attention_mask for x in e],np.int64)
    h=s.run(None,{'input_ids':a,'attention_mask':am,'token_type_ids':np.zeros_like(a)})[0]
    v=h[:,0] if m=='bge' else (h*am[...,None]).sum(1)/am.sum(1,keepdims=True)
    V[J]=v/np.linalg.norm(v,axis=1,keepdims=True)
np.save(out,V[ix]); np.save(out.replace('.npy','.ix.npy'),np.array(ix))
