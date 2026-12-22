const so=require('sherpa-onnx-node');const M=__dirname+'/../models-src/';
const C={zip26:{e:'encoder-epoch-99-avg-1-chunk-16-left-128.int8.onnx',d:'decoder-epoch-99-avg-1-chunk-16-left-128.onnx',j:'joiner-epoch-99-avg-1-chunk-16-left-128.int8.onnx'},kroko:{e:'encoder.onnx',d:'decoder.onnx',j:'joiner.onnx'},fc480:{e:'encoder.int8.onnx',d:'decoder.int8.onnx',j:'joiner.int8.onnx'}};
const [,,m,w]=process.argv,c=C[m],D=M+m+'/';
const r=new so.OnlineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:D+c.e,decoder:D+c.d,joiner:D+c.j},tokens:D+'tokens.txt',numThreads:1,provider:'cpu',debug:0},decodingMethod:'greedy_search',enableEndpoint:1,rule1MinTrailingSilence:2.4,rule2MinTrailingSilence:0.9,rule3MinUtteranceLength:25});
const a=so.readWave(w,false);const s=r.createStream();let t0=Date.now(),out=[];const N=1600;
for(let i=0;i<a.samples.length;i+=N){s.acceptWaveform({sampleRate:16000,samples:a.samples.subarray(i,i+N)});while(r.isReady(s))r.decode(s);if(r.isEndpoint(s)){const t=r.getResult(s).text;if(t)out.push(t);r.reset(s)}}
s.inputFinished();while(r.isReady(s))r.decode(s);out.push(r.getResult(s).text);
console.log('##',m,w,'RTF',((Date.now()-t0)/1000/(a.samples.length/16000)).toFixed(3));console.log(out.join('\n'));
