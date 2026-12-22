// Combines quoted words and meaning to decide which verse is being spoken.
import type { Ref, Source } from './types'
import { Lexical, words } from './lexical'
export interface Hit { ref: Ref; verse: number; score: number; source: Source; bits: number; cos: number; margin: number; auto: boolean }
export interface Ctx { ref: Ref | null; shown: { verse: number; at: number }[] }
export type Level = 'careful' | 'balanced' | 'eager'
const sig = (x: number) => 1 / (1 + Math.exp(-x))
export class Detector {
  readonly refs: Ref[] = []; private at: number[][] = []; private lx: Lexical; private lens: number[]
  constructor(kjv: string[][][], others: string[][][][], private vecs: { m: Int8Array; w: number }[] = []) {
    const flat: string[][] = [[], ...others.map(() => [])]
    kjv.forEach((bk, b) => { this.at[b] = []; bk.forEach((c, i) => { this.at[b][i] = this.refs.length; c.forEach((v, j) => { this.refs.push({ book: b, chapter: i + 1, verse: j + 1 }); flat[0].push(v); others.forEach((o, k) => flat[k + 1].push(o[b]?.[i]?.[j] || v)) }) }) })
    this.lx = new Lexical(flat); this.lens = flat[0].map(t => words(t).length)
  }
  id(r: Ref) { return this.at[r.book][r.chapter - 1] + r.verse - 1 }
  keyword(q: string, limit?: number) { return this.lx.keyword(q, limit).map(i => this.refs[i]) }
  private cosines(v: Float32Array): Float32Array {
    const n = this.refs.length, s = new Float32Array(n)
    for (const { m, w } of this.vecs) for (let i = 0, o = 0; i < n; i++, o += 384) { let x = 0; for (let d = 0; d < 384; d += 4) x += v[d] * m[o + d] + v[d + 1] * m[o + d + 1] + v[d + 2] * m[o + d + 2] + v[d + 3] * m[o + d + 3]; s[i] += w * x / 400 }
    return s
  }
  /** Search by meaning, for the search box. */
  search(q: string, v: Float32Array | null, limit = 40): { ref: Ref; score: number }[] {
    const s = v ? this.cosines(v) : new Float32Array(this.refs.length); for (const h of this.lx.match(q, 60)) s[h.verse] += Math.min(0.35, h.bits * 0.008)
    const top: number[] = []; const a = Array.from(s.keys()); a.sort((x, y) => s[y] - s[x]); for (const i of a) { if (top.length >= limit || s[i] <= 0.05) break; top.push(i) }
    return top.map(i => ({ ref: this.refs[i], score: Math.min(0.99, s[i]) }))
  }
  /** Quoted words only. Fast enough to run while words are still arriving. */
  quote(ws: string[], ctx: Ctx, now = 0, level: Level = 'balanced'): Hit | null {
    if (ws.length < 2) return null
    const hits = this.lx.match(ws, 8); if (!hits.length) return null
    const cur = ctx.ref ? this.id(ctx.ref) : -99, curEnd = ctx.ref?.end ? cur + ctx.ref.end - ctx.ref.verse : cur
    const adj = hits.map(h => { let b = h.bits; const d = h.verse - curEnd; if (d === 1) b += 9; else if (d > 1 && d < 6) b += 4; else if (h.verse >= cur && h.verse <= curEnd) b += 6; return { ...h, adj: b } }).sort((a, b) => b.adj - a.adj)
    const h = adj[0], rival = adj.find(x => x.verse !== h.verse && !this.twin(x.verse, h.verse)), margin = h.adj - (rival?.adj ?? 0), next = h.verse - curEnd === 1
    const complete = h.cover > 0.82 && h.matched >= 2, run = h.to - h.from
    if (next && h.bits >= 13 && h.matched >= 4 && margin > 2) return this.hit(h.verse, 0.9, 'reading', h.bits, 0, margin, true)
    if (h.verse >= cur && h.verse <= curEnd) return null // still reading what is shown
    let p = sig((h.bits - 24) / 5) * sig((margin - 1.5) / 1.6 + 1) * (h.matched >= 4 || complete ? 1 : 0.6)
    if (complete) p = Math.max(p, sig((h.bits - 11) / 3) * sig((margin - 0.5) / 1.5 + 1) * (run <= ws.length ? 0.93 : 1))
    if (p < 0.5) return null
    const need = level === 'careful' ? 0.94 : level === 'balanced' ? 0.86 : 0.74
    return this.hit(h.verse, p, 'quote', h.bits, 0, margin, p >= need && !this.recent(h.verse, ctx, now))
  }
  /** Meaning and words together, for paraphrases. */
  meaning(text: string, v: Float32Array | null, ctx: Ctx, now = 0, level: Level = 'balanced'): Hit | null {
    const ws = words(text); if (ws.length < 5) return null
    const c = this.rank(text, v, ctx); if (!c) return null
    const p = c.p; if (p < 0.42) return null
    const need = level === 'careful' ? 0.95 : level === 'balanced' ? 0.82 : 0.68
    const cur = ctx.ref ? this.id(ctx.ref) : -99; if (c.verse === cur) return null
    return this.hit(c.verse, p, 'meaning', c.bits, c.cos, c.margin, p >= need && (c.bits >= (level === 'eager' ? 6 : 10) || c.total > 0.92) && !this.recent(c.verse, ctx, now))
  }
  rank(text: string, v: Float32Array | null, ctx: Ctx) {
    const s = v ? this.cosines(v) : new Float32Array(this.refs.length); const cos = s.slice(), bits = new Map<number, number>()
    for (const h of this.lx.match(text, 40)) { bits.set(h.verse, h.bits); s[h.verse] += Math.min(40, h.bits) * W.g }
    if (ctx.ref) { const a = this.at[ctx.ref.book][ctx.ref.chapter - 1], n = this.chapterLen(a); for (let i = a; i < a + n; i++) s[i] += 0.03 }
    let a = -1, b = -1; for (let i = 0; i < s.length; i++) if (a < 0 || s[i] > s[a]) a = i
    for (let i = 0; i < s.length; i++) if (i !== a && !this.twin(i, a) && (b < 0 || s[i] > s[b])) b = i
    const m = s[a] - s[b], z = W.b0 + W.b1 * s[a] + W.b2 * m
    return { verse: a, second: b, total: s[a], cos: cos[a], bits: bits.get(a) ?? 0, margin: m, p: sig(z) }
  }
  private chapterLen(a: number) { const r = this.refs[a]; let n = 0; while (a + n < this.refs.length && this.refs[a + n].chapter === r.chapter && this.refs[a + n].book === r.book) n++; return n }
  private hit(verse: number, score: number, source: Source, bits: number, cos: number, margin: number, auto: boolean): Hit { return { ref: this.refs[verse], verse, score: Math.min(0.99, score), source, bits, cos, margin, auto } }
  private recent(v: number, ctx: Ctx, now: number) { return ctx.shown.some(x => x.verse === v && now - x.at < 180000) }
  /** Verses that say the same thing (Gospel parallels, repeated psalms) or sit side by side should not count against each other. */
  private tw = new Map<string, boolean>()
  private twin(a: number, b: number): boolean {
    if (Math.abs(a - b) <= 1) return true
    const k = a < b ? a + ',' + b : b + ',' + a; let t = this.tw.get(k); if (t !== undefined) return t
    t = false; const m = this.vecs[0]?.m
    if (m) { let x = 0; for (let d = 0; d < 384; d++) x += m[a * 384 + d] * m[b * 384 + d]; t = x / 160000 > W.twin }
    if (this.tw.size > 200000) this.tw.clear(); this.tw.set(k, t); return t
  }
}
export const W = { g: 0.008, b0: -14, b1: 18, b2: 25, twin: 0.8 }
