// Finds the main points of a talk without any online service: groups sentences by subject and keeps the most central ones.
import { words, stem } from './lexical'
const STOP = new Set('the a an and or but if then so of to in on at by for from with about into over after before between out up down off is are was were be been being am do does did have has had will would can could should shall may might must not no yes this that these those it its he him his she her they them their we us our you your i me my mine who whom which what when where why how all any each few more most other some such only own same than too very just also there here now going go get got say said says know like really thing things want lot one two three because as let come came see look right okay well even still back make made think tell told people way time day'.split(' '))
export interface Section { heading: string; points: { text: string; i: number; score: number }[]; from: number; to: number }
export function sentences(text: string): string[] {
  const out: string[] = []
  for (const s of text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[\p{Lu}\d"'“])/u)) { const w = s.split(' '); if (w.length > 45) for (let i = 0; i < w.length; i += 28) out.push(w.slice(i, i + 28).join(' ')); else if (s.trim()) out.push(s.trim()) }
  return out
}
export const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }
export async function outline(ss: string[], embed: (t: string[]) => Promise<(Float32Array | null)[]>, max = 5): Promise<Section[]> {
  if (!ss.length) return []
  const V: (Float32Array | null)[] = []; for (let i = 0; i < ss.length; i += 12) V.push(...await embed(ss.slice(i, i + 12)))
  const tf = ss.map(s => { const m = new Map<string, number>(); for (const w of words(s)) if (!STOP.has(w) && w.length > 2) { const k = stem(w); m.set(k, (m.get(k) ?? 0) + 1) } return m })
  const df = new Map<string, number>(); tf.forEach(m => m.forEach((_, k) => df.set(k, (df.get(k) ?? 0) + 1)))
  const sim = (a: number, b: number) => { const x = V[a], y = V[b]; if (x && y) return dot(x, y); let n = 0; tf[a].forEach((_, k) => { if (tf[b].has(k)) n++ }); return n / (1 + Math.sqrt(tf[a].size * tf[b].size)) }
  // cut where the subject changes most
  const k = Math.min(max, Math.max(1, Math.round(ss.length / 9))), W = 4, gaps: [number, number][] = []
  for (let i = 3; i < ss.length - 2; i++) { let s = 0, n = 0; for (let a = Math.max(0, i - W); a < i; a++) for (let b = i; b < Math.min(ss.length, i + W); b++) { s += sim(a, b); n++ } gaps.push([i, s / n]) }
  const cuts: number[] = []; const min = Math.max(3, Math.floor(ss.length / (k * 2.2)))
  const signpost = /^(so |now |and )?(first|firstly|second|secondly|third|thirdly|finally|lastly|number (one|two|three|four|five)|point (one|two|three|four)|the (first|second|third|last|next) (thing|point|truth|reason|step))/i
  for (const [i] of gaps.map(([i, s]) => [i, s - (signpost.test(ss[i]) ? 0.5 : 0)] as [number, number]).sort((a, b) => a[1] - b[1])) { if (cuts.length >= k - 1) break; if (i >= min && ss.length - i >= Math.min(min, 3) && cuts.every(c => Math.abs(c - i) >= min)) cuts.push(i) }
  const edges = [0, ...cuts.sort((a, b) => a - b), ss.length], out: Section[] = []
  for (let g = 0; g < edges.length - 1; g++) {
    const from = edges[g], to = edges[g + 1], ids = Array.from({ length: to - from }, (_, i) => from + i)
    const sc = ids.map(i => { const len = words(ss[i]).length; let c = 0; for (const j of ids) if (j !== i) c += sim(i, j); c /= Math.max(1, ids.length - 1); let kw = 0; tf[i].forEach((_, w) => kw += Math.min(4, df.get(w)!)); return { i, s: (c + kw / (10 + len) * 0.35 + (signpost.test(ss[i]) ? 0.25 : 0)) * (len < 5 ? 0.4 : len > 32 ? 0.75 : 1) * (/\?$/.test(ss[i]) ? 0.7 : 1) * (/^(good morning|please|amen|let us pray|how many)/i.test(ss[i]) ? 0.3 : 1) } }).sort((a, b) => b.s - a.s)
    const pick: typeof sc = []; for (const x of sc) { if (pick.length >= Math.min(4, Math.max(2, Math.ceil(ids.length / 6)))) break; if (pick.every(p => sim(p.i, x.i) < 0.82)) pick.push(x) }
    out.push({ heading: heading(ids.map(i => ss[i]), df), points: pick.sort((a, b) => a.i - b.i).map(p => ({ text: tidy(ss[p.i]), i: p.i, score: p.s })), from, to })
  }
  return out
}
const DULL = new Set('good morning everyone today finally wait first second third last want welcome glad please amen thank turn look book chapter verse says paul jesus god lord bible church number point talk tell doing done something nothing anything everything someone people being having getting coming going saying seeing giving taking'.split(' '))
function heading(ss: string[], df: Map<string, number>): string {
  const n = new Map<string, { s: number; t: string }>()
  for (const s of ss) { const w = s.match(/[\p{L}']+/gu) ?? []
    for (let i = 0; i < w.length; i++) for (let L = 1; L <= 3; L++) { const g = w.slice(i, i + L); if (g.length < L) break; const f = g.map(x => x.toLowerCase()); if (STOP.has(f[0]) || STOP.has(f[L - 1]) || f[0].length < 3 || f[L - 1].length < 3 || DULL.has(f[0]) || DULL.has(f[L - 1]) || f[0] === 'finally' || f.some(x => /^(chapter|verse)$/.test(x))) continue; const k = f.map(stem).join(' '); const e = n.get(k) ?? { s: 0, t: g.join(' ') }; e.s += L === 1 ? 0.8 : L === 2 ? 1.7 : 2.1; n.set(k, e) } }
  const b = [...n.entries()].map(([k, v]) => ({ ...v, r: v.s * Math.log2(3 + 40 / (df.get(k) ?? 2)) })).sort((a, b) => b.r - a.r)[0]
  const t = b?.t ?? 'Main point'; return t.replace(/(^|\s)(\p{L})/gu, (m, a, c) => a + c.toUpperCase()).replace(/ (Of|The|And|In|To|For|A) /g, m => m.toLowerCase())
}
export function tidy(s: string) { let t = s.trim().replace(/^(so|and|but|now|well|okay|you know|amen)[, ]+/i, '').replace(/\s+/g, ' '); t = t.charAt(0).toUpperCase() + t.slice(1); return /[.!?]$/.test(t) ? t : t + '.' }
