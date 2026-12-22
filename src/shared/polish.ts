// Joins two listeners: a light one that follows at once, and a careful one that hears the same phrase again with more understanding.
import { readNumber } from './numbers'
export interface Heard { text: string; words: [string, number][] }
/** Groups sub word pieces into words, each with the second it began. */
export function wordsAt(tokens: string[] = [], times: number[] = []): [string, number][] {
  const o: [string, number][] = []; tokens.forEach((t, i) => { if (/^[\s\u2581]/.test(t) || !o.length) o.push([t.replace(/^[\s\u2581]+/, ''), times[i] ?? 0]); else o[o.length - 1][0] += t }); return o.filter(w => w[0])
}
/** The two listeners write numbers differently: "eight" and "8" are the same word. */
const bare = (s: string) => { const w = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), n = readNumber([w], 0, 'en'); return n ? String(n.v) : w }
const NAMES = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred'.split(' ')
/** True for the same word, or when the light listener has so far written only the start of a number, such as "twent" for 20. */
const same = (a: string, t: string, open: boolean) => a === t || open && t.length > 2 && NAMES.some(n => n.startsWith(t) && bare(n) === a)
/** Careful words up to near the end of what was checked, then the light words that came after. */
export function join2(fast: Heard, careful: (Heard & { end: number }) | null, full = false): string {
  if (!careful) return fast.text
  if (lost(fast, careful)) return fast.text
  if (full) return careful.text || fast.text
  const edge = careful.end - 0.45, a = careful.words.filter(w => w[1] < edge), tail = fast.words.filter(w => w[1] >= edge - 1.4), A = a.map(w => bare(w[0])), T = tail.map(w => bare(w[0]))
  // the two do not agree exactly on when a word began, so look for the same words first
  let from = -1; for (let k = Math.min(4, A.length); k > 0 && from < 0; k--) for (let j = Math.min(T.length, 9); j >= k; j--) if (A.slice(-k).every((w, i) => w && same(w, T[j - k + i], j === T.length && i === k - 1))) { from = j; break }
  const b = from >= 0 ? tail.slice(from) : tail.filter(w => w[1] >= edge + 0.25)
  // "20." from the careful one and "eight" after it are one number
  const p = +(A.at(-1) ?? 0), q = b.length ? +bare(b[0][0]) : 0; if (p >= 20 && p < 100 && p % 10 === 0 && q > 0 && q < 10) return [...a.slice(0, -1).map(w => w[0]), p + q + /[^\p{L}\p{N}]*$/u.exec(b[0][0])![0], ...b.slice(1).map(w => w[0])].join(' ').trim()
  return [...a, ...b].map(w => w[0]).join(' ').trim()
}
/** True when the careful listener skipped much of what the light one heard. */
export const lost = (fast: Heard, c: Heard & { end: number }) => { const n = fast.words.filter(w => w[1] < c.end - 0.6).length; return n >= 5 && c.words.length < n * 0.6 }
/** Decides how much careful listening this computer can carry. */
export class Pace {
  level: 'live' | 'ends' | 'off' = 'live'; private r: number[] = []; private slow = 0
  note(took: number, secs: number, late = false) {
    if (secs < 2) return this.level; this.r.push(took / 1000 / secs); if (this.r.length > 4) this.r.shift(); const m = [...this.r].sort((a, b) => a - b)[Math.floor(this.r.length / 2)]
    this.slow = late ? this.slow + 1 : 0
    if (this.r.length === 4) { if (this.level === 'live' && m > 0.5) { this.level = 'ends'; this.r = [] } else if (this.level === 'ends' && (m > 0.9 || this.slow > 3)) this.level = 'off'; else if (this.level === 'ends' && m < 0.25) { this.level = 'live'; this.r = [] } }
    return this.level
  }
}
