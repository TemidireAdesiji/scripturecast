import { bookName } from './books'
import type { Ref } from './types'
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const refLabel = (r: Ref, lang = 'en') => `${r.book === 18 && lang === 'en' ? 'Psalm' : bookName(r.book, lang)} ${r.chapter}:${r.verse}${r.end && r.end > r.verse ? '-' + r.end : ''}`
export const sameRef = (a?: Ref | null, b?: Ref | null) => !!a && !!b && a.book === b.book && a.chapter === b.chapter && a.verse === b.verse && (a.end ?? a.verse) === (b.end ?? b.verse)
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const clock = (s: number) => { const n = Math.abs(Math.floor(s)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, x = String(n % 60).padStart(2, '0'); return (s < 0 ? '+' : '') + (h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`) }
export const deep = <T,>(o: T): T => structuredClone(o)
/** Splits a long passage at natural pauses. */
export function paginate(text: string, max: number): string[] {
  if (text.length <= max) return [text]
  const n = Math.ceil(text.length / max), size = text.length / n, out: string[] = []; let rest = text
  while (rest.length > max) {
    let best = -1, score = 1e9
    for (const m of rest.matchAll(/([.!?;:,]["')\u201d\u2019]*)?\s/g)) { const p = m.index! + m[0].length; if (p > max) break; const c = m[1] ? (/[.!?;:]/.test(m[1]) ? 0 : 14) : 45; const s = Math.abs(p - size) + c; if (s < score) { score = s; best = p } }
    if (best < 1) best = max
    out.push(rest.slice(0, best).trim()); rest = rest.slice(best).trim()
  }
  if (rest) out.push(rest)
  return out
}
