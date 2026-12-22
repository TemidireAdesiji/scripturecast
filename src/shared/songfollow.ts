// Recognises which song is being sung and where the singers are in it.
import { stem, words } from './lexical'
interface S { id: string; title: string; lines: { sec: number; words: string[] }[]; set: Set<string> }
export interface Slot { id: string; title: string; sections: string[][] }
export class SongFinder {
  private songs: S[] = []; private df = new Map<string, number>()
  load(list: Slot[]) {
    this.df.clear()
    this.songs = list.map(s => { const lines = s.sections.flatMap((ls, sec) => ls.map(l => ({ sec, words: words(l).map(stem) }))); const set = new Set(lines.flatMap(l => l.words)); set.forEach(w => this.df.set(w, (this.df.get(w) ?? 0) + 1)); return { id: s.id, title: s.title, lines, set } })
  }
  private idf(w: string) { return Math.max(0.3, Math.log2((this.songs.length + 40) / ((this.df.get(w) ?? 0) + 1))) }
  private run(q: string[], v: string[]) { // shared words in order, weighted by rarity
    const n = v.length; let p = new Float32Array(n + 1), best = 0
    for (const w of q) { const c = new Float32Array(n + 1); for (let j = 1; j <= n; j++) { c[j] = Math.max(0, p[j - 1] + (w === v[j - 1] ? this.idf(w) : -1.2), p[j] - 0.9, c[j - 1] - 0.9); if (c[j] > best) best = c[j] } p = c }
    return best
  }
  /** Best song for the last words heard, with how far ahead of the next song it is. */
  find(ws: string[]): { id: string; title: string; score: number; sure: boolean }[] {
    const q = ws.slice(-22).map(stem); if (q.length < 5) return []
    const c = this.songs.map(s => ({ s, o: q.reduce((n, w) => n + (s.set.has(w) ? this.idf(w) : 0), 0) })).sort((a, b) => b.o - a.o).slice(0, 25)
    const r = c.map(({ s }) => ({ id: s.id, title: s.title, score: this.run(q, s.lines.flatMap(l => l.words)) })).sort((a, b) => b.score - a.score).slice(0, 4)
    return r.filter(x => x.score > 14).map((x, i) => ({ ...x, sure: i === 0 && x.score > 20 && x.score - (r[1]?.score ?? 0) > 5 }))
  }
  /** Line the singers have reached. pos is the line shown now. Prefers staying close, but finds repeats and jumps. */
  follow(ws: string[], songId: string, pos: number): { line: number; score: number } | null {
    const s = this.songs.find(x => x.id === songId); if (!s) return null
    const q = ws.slice(-9).map(stem); if (q.length < 2) return null
    // the singers have just begun a line: its first words are the last words heard
    let start = -1; s.lines.forEach((l, i) => { for (let n = Math.min(6, l.words.length); n >= 3; n--) if (q.slice(-n).join(' ') === l.words.slice(0, n).join(' ')) { if (i - pos > -3 && i - pos <= 6 && (start < 0 || Math.abs(i - pos - 1) < Math.abs(start - pos - 1))) start = i; break } })
    if (start >= 0) return { line: start, score: 0.8 }
    let best = -1, bs = 0
    s.lines.forEach((l, i) => { if (!l.words.length) return; const full = l.words.reduce((n, w) => n + this.idf(w), 0); const r = this.run(q, l.words) / Math.max(4, full), d = i - pos; const near = d === 0 ? 0.12 : d === 1 ? 0.14 : d === 2 ? 0.08 : d > 0 && d < 5 ? 0.03 : -0.06; const tail = l.words.length && q.slice(-4).includes(l.words[l.words.length - 1]) ? 0.04 : 0; const x = r + near + tail; if (r > 0.34 && x > bs) { bs = x; best = i } })
    if (best < 0) return null
    const jump = Math.abs(best - pos) > 4; if (jump && bs < 0.62) return null
    return { line: best, score: bs }
  }
}
