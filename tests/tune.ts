// Measures raw lexical and meaning signals on the labelled lines (used while choosing weights).
import { gunzipSync } from 'node:zlib'; import { readFileSync, existsSync } from 'node:fs'
import { Lexical } from '../src/shared/lexical'; import { Embedder } from '../src/shared/embedder'; import { bookName } from '../src/shared/books'
import { PARA, HOLD, NONE } from './cases'
const L = (t: string) => JSON.parse(gunzipSync(readFileSync(`resources/data/bibles/${t}.json.gz`)).toString()).books as string[][][]
const k = L('KJV'), lab: string[] = [], K: string[] = [], B: string[] = [], N: string[] = []; const b = L('BSB'), n = L('NHEB')
k.forEach((bk, i) => bk.forEach((c, j) => c.forEach((v, l) => { lab.push(`${bookName(i)} ${j + 1}:${l + 1}`); K.push(v); B.push(b[i][j]?.[l] || v); N.push(n[i][j]?.[l] || v) })))
let t = Date.now(); const lx = new Lexical([K, B, N]); console.log('index ms', Date.now() - t)
const rate = (s: [string, string][], f: (q: string) => number[]) => { let a = 0, c = 0; for (const [q, w] of s) { const W = w.split(';'), r = f(q).map(i => lab[i]); if (W.includes(r[0])) a++; if (r.slice(0, 5).some(x => W.includes(x))) c++ } return `top1 ${(100 * a / s.length).toFixed(0)}% top5 ${(100 * c / s.length).toFixed(0)}%` }
t = Date.now(); console.log('lexical', rate(PARA, q => lx.match(q).map(x => x.verse)), (Date.now() - t) / PARA.length, 'ms')
for (const m of ['minilm', 'bge']) {
  const V: Record<string, Int8Array> = {}; for (const tr of ['BSB', 'KJV']) { const p = [0, 1, 2, 3].map(s => `build-tmp/${m}_${tr}_${s}.i8`); if (!p.every(existsSync)) continue; V[tr] = new Int8Array(Buffer.concat(p.map(x => readFileSync(x)))) }
  if (!Object.keys(V).length) continue
  const e = await Embedder.load('models-src/' + m, 'node_modules/onnxruntime-web/dist', m === 'bge')
  const pre = ''; const Q = new Map<string, Float32Array>(); t = Date.now(); for (const [q] of [...PARA, ...HOLD]) Q.set(q, (await e.embed([pre + q]))[0]); console.log(m, 'embed ms', (Date.now() - t) / 197)
  const sim = (q: string, w: Record<string, number>) => { const v = Q.get(q)!, s = new Float32Array(lab.length); for (const tr in w) { const M = V[tr]; if (!M) return s; for (let i = 0; i < lab.length; i++) { let x = 0; for (let d = 0, o = i * 384; d < 384; d++) x += v[d] * M[o + d]; s[i] += w[tr] * x / 400 } } return s }
  const top = (s: Float32Array) => [...s.keys()].sort((a, b) => s[b] - s[a]).slice(0, 5)
  for (const w of [{ BSB: 1 }, { KJV: 1 }, { BSB: .65, KJV: .35 }] as Record<string, number>[]) { if (!Object.keys(w).every(x => V[x])) continue
    console.log(m, JSON.stringify(w), rate(PARA, q => top(sim(q, w))))
    for (const g of [0.004, 0.008, 0.015]) console.log('   + lexical', g, rate(PARA, q => { const s = sim(q, w); for (const h of lx.match(q, 40)) s[h.verse] += g * h.bits; return top(s) })) }
}
