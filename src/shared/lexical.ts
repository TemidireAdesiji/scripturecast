// Finds verses from quoted words, even when a few words are missing or changed.
import { fold } from './numbers'
const OLD: Record<string, string> = { thee: 'you', thou: 'you', ye: 'you', thy: 'your', thine: 'your', hath: 'have', has: 'have', had: 'have', hast: 'have', doth: 'do', does: 'do', did: 'do', dost: 'do', didst: 'do', unto: 'to', shalt: 'shall', wilt: 'will', saith: 'say', said: 'say', says: 'say', art: 'are', is: 'be', was: 'be', were: 'be', are: 'be', am: 'be', been: 'be', spake: 'speak', spoke: 'speak', spoken: 'speak', whosoever: 'whoever', whoso: 'whoever', whatsoever: 'whatever', brethren: 'brother', brothers: 'brother', begotten: 'beget', gave: 'give', given: 'give', giveth: 'give', came: 'come', cometh: 'come', knoweth: 'know', knew: 'know', known: 'know', wrought: 'work', behold: 'look', hearken: 'listen', nought: 'nothing', naught: 'nothing', upon: 'on', toward: 'towards', savior: 'saviour', loves: 'love', loved: 'love', loveth: 'love', made: 'make', maketh: 'make', took: 'take', taken: 'take', men: 'man', children: 'child', his: 'his', cannot: 'not', 'can\'t': 'not', 'don\'t': 'not', risen: 'rise', rose: 'rise', "won't": 'not', went: 'go', gone: 'go', goeth: 'go', labour: 'labor', honour: 'honor', neighbour: 'neighbor', neighbours: 'neighbor' }
const cache = new Map<string, string>()
export function stem(w: string): string {
  let s = cache.get(w); if (s) return s
  s = OLD[w]
  if (!s) {
    s = w.replace(/'s$|'$/, '')
    if (s.length > 5 && /[^aeiou]eth$/.test(s)) s = s.slice(0, -3)
    else if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3)
    else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2)
    else if (s.length > 4 && s.endsWith('ies')) s = s.slice(0, -3) + 'y'
    else if (s.length > 3 && s.endsWith('s') && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1)
    if (s.length > 4 && s.endsWith('e')) s = s.slice(0, -1)
    if (s.length > 4 && /([^ls])\1$/.test(s)) s = s.slice(0, -1)
  }
  if (cache.size < 60000) cache.set(w, s)
  return s
}
export const words = (t: string) => fold(t).replace(/’/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) ?? []
export interface QuoteHit { verse: number; bits: number; cover: number; from: number; to: number; matched: number }
export class Lexical {
  private id = new Map<string, number>(); private post: Uint32Array[] = []; private idf: Float32Array = new Float32Array(); private docs: Uint16Array[] = []; private docBits: Float32Array; private acc: Float32Array
  readonly count: number; private versions: number
  constructor(versions: string[][]) {
    this.versions = versions.length; this.count = versions[0].length
    const lists: number[][] = []
    versions.forEach((vs, k) => vs.forEach((t, i) => {
      const ws = words(t), d = new Uint16Array(ws.length); const seen = new Set<number>()
      ws.forEach((w, j) => { const s = stem(w); let x = this.id.get(s); if (x === undefined) { x = this.id.size; this.id.set(s, x); lists.push([]) } d[j] = x; if (!seen.has(x)) { seen.add(x); lists[x].push(i * this.versions + k) } })
      this.docs[i * this.versions + k] = d
    }))
    const N = this.count * this.versions
    this.post = lists.map(l => Uint32Array.from(l)); this.idf = Float32Array.from(lists, l => Math.min(10, Math.log2(N / l.length)))
    this.docBits = Float32Array.from(this.docs, d => { let s = 0; for (const x of d) s += this.w(x); return s }); this.acc = new Float32Array(N)
  }
  private w(x: number) { return Math.max(0.4, this.idf[x] - 1) }
  weight(word: string) { const x = this.id.get(stem(word)); return x === undefined ? 0 : this.w(x) }
  /** The strongest stretch of shared words between what was said and each verse. */
  match(text: string | string[], top = 8, only?: Set<number>): QuoteHit[] {
    const ws = typeof text === 'string' ? words(text) : text, q = ws.map(w => this.id.get(stem(w)) ?? -1), acc = this.acc, touched: number[] = []
    const uniq = [...new Set(q)].filter(x => x >= 0).sort((a, b) => this.idf[b] - this.idf[a]).slice(0, 22)
    for (const x of uniq) { if (this.post[x].length > 9000 * this.versions / 2) continue; for (const d of this.post[x]) { if (!acc[d]) touched.push(d); acc[d] += this.w(x) } }
    // prefer verses where the shared words make up more of the verse
    const cand = touched.map(d => [d, acc[d] / Math.sqrt(12 + this.docBits[d])] as const); for (const d of touched) acc[d] = 0
    const pick = (only ? cand.filter(c => only.has((c[0] / this.versions) | 0)) : cand).sort((a, b) => b[1] - a[1]).slice(0, 48), best = new Map<number, QuoteHit>()
    for (const [d] of pick) {
      const h = this.align(q, d), v = (d / this.versions) | 0, o = best.get(v)
      if (h && (!o || h.bits > o.bits)) best.set(v, { verse: v, ...h })
    }
    return [...best.values()].sort((a, b) => b.bits - a.bits).slice(0, top)
  }
  private align(q: number[], d: number) {
    const v = this.docs[d], n = v.length, m = q.length; let prev = new Float32Array(n + 1), cur = new Float32Array(n + 1), bs = 0, bi = 0, bj = 0
    const H: Float32Array[] = [prev]
    for (let i = 1; i <= m; i++) {
      cur = new Float32Array(n + 1)
      for (let j = 1; j <= n; j++) {
        const s = q[i - 1] === v[j - 1] ? this.w(v[j - 1]) : -1.6
        const x = Math.max(0, prev[j - 1] + s, prev[j] - 1.1, cur[j - 1] - 1.1); cur[j] = x
        if (x > bs) { bs = x; bi = i; bj = j }
      }
      H.push(cur); prev = cur
    }
    if (!bs) return null
    let i = bi, j = bj, got = 0, matched = 0
    while (i > 0 && j > 0 && H[i][j] > 0) {
      const x = H[i][j], same = q[i - 1] === v[j - 1], s = same ? this.w(v[j - 1]) : -1.6
      if (Math.abs(x - (H[i - 1][j - 1] + s)) < 1e-3) { if (same) { got += this.w(v[j - 1]); matched++ } i--; j-- }
      else if (Math.abs(x - (H[i - 1][j] - 1.1)) < 1e-3) i--; else j--
    }
    return { bits: bs, cover: got / this.docBits[d], from: i, to: bi, matched }
  }
  /** Plain keyword search: every word must appear. */
  keyword(q: string, limit = 60): number[] {
    const ph = /^"(.+)"$/.exec(q.trim()), ws = [...new Set(words(q))], ids = ws.map(w => this.id.get(stem(w)))
    if (!ids.length || ids.some(x => x === undefined)) return []
    const sets = (ids as number[]).sort((a, b) => this.post[a].length - this.post[b].length); const n = new Map<number, number>()
    for (const d of this.post[sets[0]]) if (sets.every(x => this.docs[d].includes(x))) { const v = (d / this.versions) | 0; n.set(v, Math.max(n.get(v) ?? 0, 1 / Math.sqrt(this.docs[d].length))) }
    let r = [...n.entries()]
    if (ph || ws.length > 1) { const s = words(q).map(w => this.id.get(stem(w))!); const near = (v: number) => { for (let k = 0; k < this.versions; k++) { const d = this.docs[v * this.versions + k]; for (let i = 0; i + s.length <= d.length; i++) if (s.every((x, j) => d[i + j] === x)) return 1 } return 0 }; r = r.map(([v, w]) => [v, w + near(v) * 5]); if (ph) r = r.filter(([, w]) => w >= 5) }
    return r.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, limit).map(x => x[0])
  }
}
