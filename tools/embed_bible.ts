// usage: tsx tools/embed_bible.ts model translation shard shards : writes int8 vectors for that share of the verses
import { Embedder } from '../src/shared/embedder'
import { gunzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'
const [m, tr, sh, ns] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5]]
const L = (t: string) => JSON.parse(gunzipSync(readFileSync(`resources/data/bibles/${t}.json.gz`)).toString()).books as string[][][]
const k = L('KJV'), b = L(tr), T: string[] = []
k.forEach((bk, i) => bk.forEach((c, j) => c.forEach((v, l) => T.push(b[i][j]?.[l] || v))))
const e = await Embedder.load('models-src/' + m, 'node_modules/onnxruntime-web/dist', m === 'bge')
const from = Math.floor(T.length * sh / ns), to = Math.floor(T.length * (sh + 1) / ns), out = new Int8Array((to - from) * 384)
const ix = Array.from({ length: to - from }, (_, i) => i).sort((a, c) => T[from + a].length - T[from + c].length)
const t0 = Date.now()
for (let i = 0; i < ix.length; i += 16) { const J = ix.slice(i, i + 16); (await e.embed(J.map(x => T[from + x]))).forEach((v, q) => v.forEach((x, d) => out[J[q] * 384 + d] = Math.max(-127, Math.min(127, Math.round(x * 400))))) ; if (i === 1600) console.log(m, tr, sh, ((Date.now() - t0) / i).toFixed(2), 'ms each (short verses first)') }
writeFileSync(`build-tmp/${m}_${tr}_${sh}.i8`, out); console.log('done', m, tr, sh, (Date.now() - t0) / 1000)
