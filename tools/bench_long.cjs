// node tools/bench_long.cjs <model> <lead silence s>: long phrases (clips joined to about 20 s) and the growing starts of phrases. Counts lost words.
const so=require('sherpa-onnx-node'),fs=require('fs');const [,,m,pad=0]=process.argv,D='models-src/'+m+'/';
const r=new so.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:D+'encoder.int8.onnx',decoder:D+'decoder.int8.onnx',joiner:D+'joiner.int8.onnx'},modelType:'nemo_transducer',tokens:D+'tokens.txt',numThreads:1,provider:'cpu',debug:0}});
const N=t=>t.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu,' ').replace(/\b(um+|uh+|er+m?|mm+|hmm|ah|eh)\b/g,' ').replace(/'/g,'').split(/\s+/).filter(Boolean);
const ed=(a,b)=>{let p=b.map((_,i)=>i+1);p.unshift(0);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]};
const go=w=>{const s=r.createStream(),z=new Float32Array(w.length+pad*16000);z.set(w,pad*16000);s.acceptWaveform({sampleRate:16000,samples:z});r.decode(s);return r.getResult(s).text};
const L=JSON.parse(fs.readFileSync('test-audio/accents/list.json')),J=[];const by={};for(const x of L)(by[x.accent]??=[]).push(x);
for(const l of Object.values(by).filter((_,i)=>i%2==(process.env.H??0))){let a=[],t=[];for(const x of l){const w=so.readWave(x.f,false).samples;if(a.length&&a.length+w.length>22*16000){J.push([a,t]);break}a=Float32Array.from([...a,...w]);t.push(...N(x.text))}}
let E=0,W=0,bad=0,short=0,gr=0,T=Date.now();for(const [a,t] of J){const h=N(go(a)),e=ed(t,h);E+=e;W+=t.length;if(h.length<t.length*.7)bad++}
const n1=J.length;const w=['rom','sp0'].flatMap(f=>{const s=so.readWave('build-tmp/'+f+'.wav',false).samples,o=[];for(let b=0;b<20&&b*16000<s.length-160000;b+=10)for(const n of [3,6,10,15])o.push(s.slice(b*16000,(b+n)*16000));return o});for(const x of w){gr++;if(N(go(x)).length<x.length/16000*1.1)short++}
console.log(m,'lead',pad,'| joined:',n1,'errors',(E/W*100).toFixed(1)+'%','large losses',bad,'| growing starts:',gr,'losses',short,'|',((Date.now()-T)/1000).toFixed(0)+'s');
