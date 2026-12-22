// Learns how one speaker sounds to the listener. It keeps two simple things that a person can read and undo:
// words to favour, and corrections ("heard this, meant that"). It never touches the stored Bible.
import { fold, readNumber } from './numbers'
export interface Fix { from: string; to: string; n: number; on: boolean; by: 'reading' | 'hand' }
export interface Reading { at: number; cards: number; words: number; before: number; after: number; kept: 'both' | 'words' | 'fixes' | 'none' }
export interface Voice { id: string; name: string; made: number; words: string[]; fixes: Fix[]; reading?: Reading }
/** `words` and `fixes` here belong to the whole church and count for every speaker. */
export interface Voices { active: string; words: string[]; fixes: Fix[]; list: Voice[] }
export const noVoices = (): Voices => ({ active: '', words: [], fixes: [], list: [] })
/** A volunteer has to make the same correction this many times before the app makes it alone. */
export const TIMES = 3

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu
/** Plain form for comparing: small letters, no marks, British and American spelling alike. */
export const plain = (w: string) => fold(w).replace(/['’]/g, '').replace(/([a-z]{2,})our(s|ed|ing|ite|able|er|ers)?$/, '$1or$2').replace(/([a-z]{3,}[lrntm])is(e|es|ed|ing|ation|ations|er)$/, '$1iz$2').replace(/^o$/, 'oh')
/** Words for comparing, with numbers in one form, so "chapter eight" equals "chapter 8". */
export function norm(t: string): string[] {
  const w = (t.replace(/(\d)[:.](\d)/g, '$1 $2').match(WORD) ?? []).map(plain), o: string[] = []
  for (let i = 0; i < w.length;) { const n = readNumber(w, i, 'en'); if (n && n.len > 0 && !/^(a|an)$/.test(w[i])) { o.push(String(n.v)); i += n.len } else o.push(w[i++]) }
  return o
}
/** Fewest changes that turn one list into the other. Gives matched index pairs, with -1 for a missing side. */
export function align(a: string[], b: string[]): [number, number][] {
  const D = Array.from({ length: a.length + 1 }, (_, i) => { const r = new Array<number>(b.length + 1).fill(0); r[0] = i; return r }); for (let j = 0; j <= b.length; j++) D[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + +(a[i - 1] !== b[j - 1]))
  const o: [number, number][] = []; let i = a.length, j = b.length
  while (i || j) { if (i && j && D[i][j] === D[i - 1][j - 1] + +(a[i - 1] !== b[j - 1])) o.push([--i, --j]); else if (i && D[i][j] === D[i - 1][j] + 1) o.push([--i, -1]); else o.push([-1, --j]) }
  return o.reverse()
}
export const mistakes = (heard: string, truth: string) => { const h = norm(heard), t = norm(truth); return align(h, t).filter(([i, j]) => i < 0 || j < 0 || h[i] !== t[j]).length }
/** 1 for the same letters, 0 for nothing in common. */
export function alike(a: string, b: string) { const n = Math.max(a.length, b.length); return n ? 1 - align([...a], [...b]).filter(([i, j]) => i < 0 || j < 0 || a[i] !== b[j]).length / n : 1 }
const raw = (t: string) => t.match(WORD) ?? []
/** Places where the listener wrote something else that sounds close: up to three words on each side. */
export function slips(heard: string, truth: string): { from: string; to: string }[] {
  const H = raw(heard), T = raw(truth), h = H.map(plain), t = T.map(plain), o: { from: string; to: string }[] = []; let f: string[] = [], g: string[] = []
  const cut = () => { if (f.length && g.length && f.length < 4 && g.length < 4) { const from = f.join(' '), to = g.join(' '); if (!/\d/.test(from + to) && plain(from.replace(/ /g, '')) !== plain(to.replace(/ /g, '')) && alike(from.toLowerCase().replace(/ /g, ''), to.toLowerCase().replace(/ /g, '')) >= 0.4) o.push({ from, to }) } f = []; g = [] }
  for (const [i, j] of align(h, t)) { if (i >= 0 && j >= 0 && h[i] === t[j]) cut(); else { if (i >= 0) f.push(H[i]); if (j >= 0) g.push(T[j]) } }
  cut(); return o
}
const key = (s: string) => raw(s).map(plain).join(' ')
/** Makes the corrections in one pass, longest first, and keeps the marks around the words. */
export function mend(text: string, fixes: Fix[]): string {
  const on = fixes.filter(f => f.on && key(f.from) && f.to.trim()); if (!on.length || !text) return text
  const m = new Map<string, string>(); let max = 1; for (const f of on) { const k = key(f.from); if (!m.has(k)) m.set(k, f.to.trim()); max = Math.max(max, k.split(' ').length) }
  const w = [...text.matchAll(WORD)].map(x => ({ s: x.index!, e: x.index! + x[0].length, k: plain(x[0]) })); let out = '', at = 0
  for (let i = 0; i < w.length;) {
    let n = Math.min(max, w.length - i); for (; n > 0; n--) { if (n > 1 && /[.!?;:]/.test(text.slice(w[i].s, w[i + n - 1].e))) continue; const to = m.get(w.slice(i, i + n).map(x => x.k).join(' ')); if (to !== undefined) { const up = i === 0 && /^\p{Lu}/u.test(text.slice(w[i].s)); out += text.slice(at, w[i].s) + (up ? to[0].toUpperCase() + to.slice(1) : to); at = w[i + n - 1].e; break } }
    i += Math.max(1, n)
  }
  return out + text.slice(at)
}
/** True when `phrase` stands in the text as whole words. */
export const has = (text: string, phrase: string) => (' ' + key(text) + ' ').includes(' ' + key(phrase) + ' ')
/** What the listener can be told to favour: plain letters only, long enough to be safe. */
export const favour = (l: string[]) => [...new Set(l.map(w => w.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'").replace(/[^A-Za-z' -]/g, ' ').replace(/\s+/g, ' ').trim()).filter(w => w.replace(/[^A-Za-z]/g, '').length > 3))]
/** `common`: a word people often say, or a run of words that is found in the Bible. `name`: a person or place in the Bible. */
export interface Know { common: (w: string) => boolean; name: (w: string) => boolean }
export interface Card { text: string; heard: string; test: boolean }
/** Words and corrections worth trying, taken only from the cards that are for learning. */
export function gather(cards: Card[], know: Know): { words: string[]; fixes: Fix[] } {
  const L = cards.filter(c => !c.test), words = new Set<string>(), m = new Map<string, Fix>()
  for (const c of L) for (const s of slips(c.heard, c.text)) {
    for (const w of raw(s.to)) if (w.length > 3 && (know.name(w) || !know.common(plain(w)))) words.add(w)
    const k = key(s.from) + '>' + key(s.to), x = m.get(k); if (x) x.n++; else m.set(k, { ...s, n: 1, on: true, by: 'reading' })
  }
  return { words: [...words], fixes: [...m.values()].filter(f => safe(f, know.common) && !L.some(c => has(c.text, f.from))) }
}
/** A correction may work alone only if what it replaces is not something a speaker would often say. */
export const safe = (f: { from: string }, common: (w: string) => boolean) => { const k = key(f.from), w = k.split(' ').filter(Boolean); return w.length > 0 && w.join('').length > 2 && !(w.every(common) && common(k)) }
export const total = (cards: { text: string; heard: string }[], fixes: Fix[] = []) => cards.reduce((n, c) => n + mistakes(mend(c.heard, fixes), c.text), 0)
/**
 * Tries the words, the corrections, and both on the cards that were set aside. Keeps the one with the fewest mistakes,
 * and only if it has at least two fewer than before, since a difference of one is often chance. `hear` listens to a card again with the new words.
 */
export async function learn(cards: Card[], had: Fix[], know: Know, hear: (i: number, words: string[]) => Promise<string>): Promise<{ words: string[]; fixes: Fix[]; reading: Reading }> {
  const g = gather(cards, know), T = cards.map((c, i) => ({ ...c, i })).filter(c => c.test), before = total(T, had), n = T.reduce((x, c) => x + norm(c.text).length, 0)
  const opts: { kept: Reading['kept']; e: number }[] = [{ kept: 'none', e: before }]
  if (g.fixes.length) opts.push({ kept: 'fixes', e: total(T, [...g.fixes, ...had]) })
  if (g.words.length) { const again: { text: string; heard: string }[] = []; for (const c of T) again.push({ text: c.text, heard: await hear(c.i, g.words) }); opts.push({ kept: 'words', e: total(again, had) }); if (g.fixes.length) opts.push({ kept: 'both', e: total(again, [...g.fixes, ...had]) }) }
  const top = opts.reduce((a, x) => x.e < a.e ? x : a), b = before - top.e >= 2 ? top : opts[0], w = b.kept === 'words' || b.kept === 'both', f = b.kept === 'fixes' || b.kept === 'both'
  return { words: w ? g.words : [], fixes: f ? g.fixes : [], reading: { at: Date.now(), cards: cards.length, words: n, before, after: b.e, kept: b.kept } }
}
/** Notes a correction made by hand. It starts to work alone after TIMES, unless the words replaced are ordinary ones. */
export function correct(l: Fix[], from: string, to: string, common: (w: string) => boolean): { fixes: Fix[]; fix: Fix; now: boolean } {
  const k = key(from), t = to.trim().replace(/\s+/g, ' '), i = l.findIndex(f => key(f.from) === k && f.to === t), fix: Fix = i < 0 ? { from: raw(from).join(' '), to: t, n: 1, on: false, by: 'hand' } : { ...l[i], n: l[i].n + 1 }, was = fix.on
  if (!fix.on && fix.n === TIMES && safe(fix, common)) fix.on = true
  // the newest meaning wins when the same sound was corrected in two ways
  const rest = l.filter((_, j) => j !== i).map(f => fix.on && key(f.from) === k ? { ...f, on: false } : f); return { fixes: [fix, ...rest], fix, now: fix.on && !was }
}
/** Passages to read aloud: [book, chapter, verse]. Names and church words come back, so some cards can teach and others can test. */
export const CARDS: ([number, number, number] | string)[] = [
  [42, 3, 16], 'Turn with me to the book of Romans, chapter 8, verse 28.', [44, 8, 28], [18, 23, 1], [44, 10, 9], 'Our reading is from Isaiah chapter 53, verses 5 and 6.', [22, 53, 5], [39, 5, 6], [48, 2, 8],
  [42, 14, 6], 'Let us go to Ephesians chapter 2, verse 8.', [49, 4, 13], [57, 11, 1], [42, 11, 25], 'Look at Philippians chapter 4, verse 13, and then Matthew chapter 11, verse 28.', [39, 11, 28], [57, 11, 6], [43, 1, 8],
  [43, 2, 38], 'We find it in First Corinthians chapter 13, verse 4.', [22, 40, 31], [47, 5, 22], [44, 5, 8], 'Hebrews chapter 11 speaks of Abraham, Isaac and Jacob, and of Moses.', [57, 4, 12], [48, 6, 11], [61, 1, 9]
]
/** Every third card is kept for the test. */
export const forTest = (i: number) => i % 3 === 2
