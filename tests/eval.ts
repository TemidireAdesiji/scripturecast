// Accuracy report for verse matching. Run: npx tsx tests/eval.ts
import { gunzipSync } from 'node:zlib'; import { readFileSync } from 'node:fs'
import { Detector, W } from '../src/shared/detector'; import { Embedder } from '../src/shared/embedder'; import { refLabel } from '../src/shared/util'; import { words } from '../src/shared/lexical'
import { PARA, HOLD, NONE } from './cases'
const L = (t: string) => JSON.parse(gunzipSync(readFileSync(`resources/data/bibles/${t}.json.gz`)).toString()).books as string[][][]
const m = new Int8Array(gunzipSync(readFileSync('resources/data/meaning.bin.gz'))), h = m.length / 2
const det = new Detector(L('KJV'), [L('BSB'), L('NHEB')], [{ m: m.subarray(0, h), w: .65 }, { m: m.subarray(h), w: .35 }]); const e = await Embedder.load('resources/models/meaning', 'node_modules/onnxruntime-web/dist')
const none = { ref: null, shown: [] }, dump = process.argv.includes('--fit')
const sermons = process.argv.slice(2).filter(x => x.endsWith('.txt')).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(x => x && !x.startsWith('##')).flatMap(x => x.split(/(?<=[.!?])\s+/)).filter(x => words(x).length > 7))
const run = async (name: string, set: [string, string][]) => {
  let one = 0, sugg = 0, auto = 0, wrongAuto = 0, wrongS = 0; const bad: string[] = [], rows: number[][] = []
  for (const [q, w] of set) {
    const ok = w.split(';'), v = (await e.embed([q]))[0], r = det.rank(q, v, none), lab = refLabel(det.refs[r.verse]); const right = ok.includes(lab)
    const a = det.quote(words(q).slice(-24), none), b = det.meaning(q, v, none); const best = [a, b].filter(x => x).sort((x, y) => y!.score - x!.score)
    rows.push([right ? 1 : 0, r.total, r.margin, r.bits]); if (right) one++
    if (best.some(x => ok.includes(refLabel(x!.ref)))) sugg++; else if (best.length) wrongS++
    for (const x of best) if (x!.auto) { if (ok.includes(refLabel(x!.ref))) { auto++; break } else { wrongAuto++; bad.push(`AUTO ${q} => ${refLabel(x!.ref)} ${x!.score.toFixed(2)} ${x!.source} bits ${x!.bits.toFixed(0)}`); break } }
    if (!right) bad.push(`${q.slice(0, 70)} => ${lab} want ${ok[0]} t=${r.total.toFixed(2)} m=${r.margin.toFixed(3)} b=${r.bits.toFixed(0)} p=${r.p.toFixed(2)}`)
  }
  const n = set.length, p = (x: number) => (100 * x / n).toFixed(0) + '%'
  console.log(`${name}: n=${n} best match right ${p(one)} | offered or shown ${p(sugg)} | shown by itself in Auto ${p(auto)} | wrong verse shown by itself ${wrongAuto} | wrong only offer ${wrongS}`); if (process.argv.includes('-v')) console.log(bad.join('\n')); return rows
}
const A = await run('Tuning paraphrases', PARA), B = await run('Held back paraphrases', HOLD)
const neg = async (name: string, list: string[]) => { let s = 0, a = 0; const rows: number[][] = [], out: string[] = []; for (const q of list) { const v = (await e.embed([q]))[0], r = det.rank(q, v, none); rows.push([0, r.total, r.margin, r.bits]); const x = det.quote(words(q).slice(-24), none), y = det.meaning(q, v, none); if (x || y) { s++; if (x?.auto || y?.auto) a++; const z = x?.auto ? x : y?.auto ? y : (x ?? y)!; out.push(`${z.auto ? 'AUTO' : 'offer'} ${q.slice(0, 110)} => ${refLabel(z.ref)} ${z.score.toFixed(2)} ${z.source} b${z.bits.toFixed(0)}`) } } console.log(`${name}: n=${list.length} offered ${s} shown by itself ${a}`); if (process.argv.includes('-v')) console.log(out.join('\n')); return rows }
const C = await neg('Ordinary announcements and stories', NONE); if (sermons.length) await neg('Real sermon sentences (contain real quotations)', sermons)
if (dump) { // logistic fit on tuning lines only
  const D = [...A, ...C]; let w = [W.b0, W.b1, W.b2]; for (let k = 0; k < 60000; k++) { const g = [0, 0, 0]; for (const [y, t, m] of D) { const p = 1 / (1 + Math.exp(-(w[0] + w[1] * t + w[2] * m))); g[0] += p - y; g[1] += (p - y) * t; g[2] += (p - y) * m } w = [w[0] - .05 * g[0], w[1] - .05 * g[1] - .0004 * w[1], w[2] - .05 * g[2] - .0004 * w[2]] } console.log('fit', w.map(x => x.toFixed(2))) }
