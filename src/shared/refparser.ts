// Finds spoken and written Bible references in a stream of words.
import type { Lang, Ref, Command } from './types'
import { fold, readNumber } from './numbers'
import { readBook, BOOKS } from './books'

export interface Shape { chapters(book: number): number; verses(book: number, chapter: number): number }
export interface Found { ref: Ref; from: number; to: number; chapterOnly: boolean; relative: boolean; score: number; atEnd: boolean }
export interface Tok { w: string; s: number; e: number; comma: boolean; stop: boolean }
const WORDS: Record<Lang, Record<string, Set<string>>> = {
  en: { ch: S('chapter chapters ch chap'), v: S('verse verses vs v vv ver'), to: S('to through thru until till'), and: S('and'), of: S('of in from'), filler: S('the at reading starting beginning from in and verse verses number a book of') },
  es: { ch: S('capitulo capitulos cap'), v: S('versiculo versiculos verso versos'), to: S('al a hasta'), and: S('y'), of: S('de del en'), filler: S('el los en desde del y') },
  fr: { ch: S('chapitre chapitres chap'), v: S('verset versets'), to: S('a au jusqu'), and: S('et'), of: S('de du dans'), filler: S('le les au du et a partir') },
  de: { ch: S('kapitel kap'), v: S('vers verse versen'), to: S('bis'), and: S('und'), of: S('von im in aus'), filler: S('der die das ab von und im') }
}
function S(s: string) { return new Set(s.split(' ')) }
export function tokenize(text: string): Tok[] {
  const out: Tok[] = [], re = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\d+(?:st|nd|rd|th|ª|º)?|[:.,;?!–—-]/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const p = m[0]
    if (/^[:.,;?!–—-]$/.test(p)) { const l = out[out.length - 1]; if (l) { if (p === ',') l.comma = true; else if (/[.;?!]/.test(p)) l.stop = true }
      if (p === ':' || /[–—-]/.test(p)) if (/^\d/.test(text.slice(m.index + 1).trimStart()) && l && /^\d+$/.test(l.w)) out.push({ w: p === ':' ? ':' : 'to', s: m.index, e: m.index + 1, comma: false, stop: false })
      continue }
    out.push({ w: fold(p).replace(/’/g, "'"), s: m.index, e: m.index + p.length, comma: false, stop: false })
  }
  return out
}
const single = (sh: Shape, b: number) => sh.chapters(b) === 1

export function parseRefs(text: string, sh: Shape, lang: Lang = 'en', ctx?: Ref | null): Found[] {
  const T = tokenize(text), tok = T.map(t => t.w), W = WORDS[lang], out: Found[] = []
  let cur = ctx ? { ...ctx } : null
  const num = (i: number) => readNumber(tok, i, lang)
  const okV = (b: number, c: number, v: number) => c >= 1 && c <= sh.chapters(b) && v >= 1 && v <= sh.verses(b, c)
  const push = (ref: Ref, i: number, j: number, chapterOnly: boolean, relative: boolean, score: number) => {
    out.push({ ref, from: T[i].s, to: T[j - 1].e, chapterOnly, relative, score, atEnd: j >= tok.length }); cur = { ...ref }
  }
  const range = (b: number, c: number, v: number, j: number): [number | undefined, number] => {
    // "to 18", "through verse 18", "and 17"
    let k = j; const isTo = W.to.has(tok[k]), isAnd = W.and.has(tok[k])
    if (!isTo && !isAnd) return [undefined, j]
    k++; const saidVerse = W.v.has(tok[k]); if (saidVerse) k++
    const n = num(k); if (!n || n.ord || !okV(b, c, n.v) || n.v <= v) return [undefined, j]
    if (isAnd && (n.v !== v + 1)) return [undefined, j]
    if (isTo && lang === 'es' && tok[j] === 'a' && !saidVerse && n.v < v) return [undefined, j]
    return [n.v, k + n.len]
  }
  let i = 0
  while (i < tok.length) {
    // "the third chapter of John, verse 16" / "chapter 3 of John"
    let pre: { c: number; i: number } | null = null, at = i
    const o = num(i)
    if (o?.ord && W.ch.has(tok[i + o.len]) && W.of.has(tok[i + o.len + 1])) { pre = { c: o.v, i }; at = i + o.len + 2 }
    else if (W.ch.has(tok[i])) { const n = num(i + 1); if (n && W.of.has(tok[i + 1 + n.len])) { pre = { c: n.v, i }; at = i + 2 + n.len } }
    if (pre) { while (at < tok.length && /^(the|book|gospel|gospels|letter|epistle|according|to|of|st|saint|el|libro|evangelio|la|le|livre|evangile|das|dem|buch|evangelium|der|den|paul's)$/.test(tok[at]) && !readBook(tok, at, lang)) at++ }
    let hit = readBook(tok, at, lang)
    // "First, John 3:16": a comma after the ordinal means it is not part of the name
    if (hit?.prefixed && T[at].comma) { const h2 = readBook(tok, at + 1, lang); if (h2) { at++; hit = h2 } }
    if (hit && !(hit.bare && !pre)) {
      const b = hit.book; let j = at + hit.len
      if (pre) {
        while (W.filler.has(tok[j]) && !W.v.has(tok[j]) && j < at + hit.len + 3) j++
        let v: number | null = null, k = j
        if (W.v.has(tok[j])) { const n = num(j + 1); if (n) { v = n.v; k = j + 1 + n.len } }
        else { const n = num(j); if (n?.ord && W.v.has(tok[j + n.len])) { v = n.v; k = j + n.len + 1 } }
        if (v && okV(b, pre.c, v)) { const [e, z] = range(b, pre.c, v, k); push({ book: b, chapter: pre.c, verse: v, end: e }, pre.i, z, false, false, 0.98); i = z; continue }
        if (pre.c <= sh.chapters(b)) { push({ book: b, chapter: pre.c, verse: 1 }, pre.i, at + hit.len, true, false, 0.9); i = at + hit.len; continue }
      }
      let saidCh = false, k = j
      for (let g = 0; g < 4 && k < tok.length; g++) { if (W.ch.has(tok[k])) { saidCh = true; k++; break } if (g && num(k)) break; if (/^(the|in|and|book|de|el|le|la|der|das|im|y|et|und|en|au|del)$/.test(tok[k])) k++; else break }
      const stopped = T[at + hit.len - 1].stop
      let a = stopped && !saidCh ? null : num(k)
      if (!a && W.v.has(tok[j]) ) { // "Jude verse 3", or "Romans, verse three" while in Romans
        const n = num(j + 1); const c = single(sh, b) ? 1 : cur?.book === b ? cur.chapter : 0
        if (n && c && okV(b, c, n.v)) { const [e, z] = range(b, c, n.v, j + 1 + n.len); push({ book: b, chapter: c, verse: n.v, end: e }, at, z, false, false, 0.96); i = z; continue }
        if (n) { i = j + 1 + n.len; continue }
      }
      if (a) {
        let c = a.v, e = k + a.len
        if (c === 100 && b !== 18) { i = at + 1; continue }
        // group a psalm said as "one nineteen"
        const n2 = num(e)
        const joinPs = b === 18 && n2 && !n2.ord && a.v === 1 && a.len === 1 && !/^\d/.test(tok[k]) && n2.v < 51 && tok[e] !== ':' && (saidCh || n2.v > 6)
        if (joinPs) { c = 100 + n2!.v; e += n2!.len }
        if (single(sh, b) && !saidCh && !(tok[e] === ':' || W.v.has(tok[e]))) { if (okV(b, 1, c)) { const [en, z] = range(b, 1, c, e); push({ book: b, chapter: 1, verse: c, end: en }, at, z, false, false, 0.94); i = z; continue } }
        if (c >= 1 && c <= sh.chapters(b)) {
          let q = e, said = false
          if (tok[q] === ':') { q++; said = true }
          else for (let g = 0; g < 5 && q < tok.length; g++) { if (W.v.has(tok[q])) { said = true; q++; break } if (/^(and|from|at|the|reading|starting|beginning|in|with|to|y|et|und|le|el|los|les|du|al|der|ab|desde|del|a|partir)$/.test(tok[q]) && !num(q)) q++; else break }
          const v = num(q)
          const adj = q === e || said || (q === e + 1 && W.and.has(tok[e]) && b !== 3)
          if (v && !v.ord && adj && okV(b, c, v.v) && (said || !T[e - 1].stop)) {
            // "eight twenty" may still grow into "eight twenty eight"; the caller waits when atEnd is set
            const [en, z] = range(b, c, v.v, q + v.len); push({ book: b, chapter: c, verse: v.v, end: en }, at, z, false, false, said || saidCh || /^\d/.test(tok[k]) ? 0.99 : 0.95); i = z; continue
          }
          const strong = saidCh || b === 18 || /^\d/.test(tok[k])
          if (strong || (a.len + hit.len > 1 && b !== 3)) { push({ book: b, chapter: c, verse: 1 }, at, e, true, false, strong ? 0.9 : 0.6); if (!strong) { cur = ctx ? { ...ctx } : null } i = e; continue }
        }
      }
      i = at + hit.len; continue
    }
    if (cur) { // relative to the passage being read
      if (W.ch.has(tok[i])) {
        const n = num(i + 1)
        if (n && n.v <= sh.chapters(cur.book)) {
          let q = i + 1 + n.len; const e = q; while (W.filler.has(tok[q]) && !W.v.has(tok[q]) && q < e + 3) q++
          if (W.v.has(tok[q])) { const v = num(q + 1); if (v && okV(cur.book, n.v, v.v)) { const [en, z] = range(cur.book, n.v, v.v, q + 1 + v.len); push({ book: cur.book, chapter: n.v, verse: v.v, end: en }, i, z, false, true, 0.95); i = z; continue } }
          push({ book: cur.book, chapter: n.v, verse: 1 }, i, e, true, true, 0.8); i = e; continue
        }
      }
      if (W.v.has(tok[i])) {
        const n = num(i + 1)
        if (n && !(n.ord) && okV(cur.book, cur.chapter, n.v)) { const [en, z] = range(cur.book, cur.chapter, n.v, i + 1 + n.len); push({ book: cur.book, chapter: cur.chapter, verse: n.v, end: en }, i, z, false, true, 0.93); i = z; continue }
      }
      if (o?.ord && W.v.has(tok[i + o.len]) && tok[i - 1] === 'the' && okV(cur.book, cur.chapter, o.v) && !W.of.has(tok[i + o.len + 1])) { const z = i + o.len + 1; push({ book: cur.book, chapter: cur.chapter, verse: o.v }, i, z, false, true, 0.85); i = z; continue }
    }
    i++
  }
  return out
}

/** Reads a typed reference such as "jn3.16", "ps 23" or "rom 8 28-30". */
export function parseTyped(q: string, sh: Shape, lang: Lang = 'en'): { ref: Ref; chapterOnly: boolean } | null {
  let s = q.trim().replace(/(\p{L})(\d)/gu, '$1 $2').replace(/(\d)\s*[.,]\s*(\d)/g, '$1:$2').replace(/^(\d)\s*(\p{L})/u, '$1 $2')
  s = s.replace(/^((?:\d )?\p{L}[\p{L} ]*?\s*\d+)\s+(\d+)/u, '$1:$2')
  const t = tokenize(s).map(x => x.w)
  for (const l of [lang, 'en'] as Lang[]) {
    let h = readBook(t, 0, l), used = h?.len ?? 0
    if (!h) { // unique beginning of a book name
      const words: string[] = []; for (const w of t) { if (/^\d+$/.test(w) && words.length && !/^\d$/.test(words[words.length - 1])) break; if (w === ':') break; words.push(w) }
      const p = words.join(' '); const m = p.replace(/\d/g, '').trim().length >= 2 ? BOOKS.map((b, i) => [b.toLowerCase(), i] as const).filter(([b]) => b.startsWith(p)) : []
      if (m.length) { h = { book: m[0][1], len: words.length, prefixed: false, bare: false }; used = words.length }
    }
    if (!h) continue
    const rest = t.slice(used).filter(w => !/^(chapter|verse|verses|v|ch|and)$/.test(w)); const n = rest.filter(w => /^\d+$/.test(w)).map(Number)
    let [c, v, e] = n; const b = h.book
    if (c === undefined) return { ref: { book: b, chapter: 1, verse: 1 }, chapterOnly: true }
    if (single(sh, b) && v === undefined) { v = c; c = 1 }
    if (c < 1 || c > sh.chapters(b)) return null
    if (v === undefined) return { ref: { book: b, chapter: c, verse: 1 }, chapterOnly: true }
    const max = sh.verses(b, c); if (v < 1 || v > max) return null
    return { ref: { book: b, chapter: c, verse: v, end: e && e > v ? Math.min(e, max) : undefined }, chapterOnly: false }
  }
  return null
}

const CMD: Record<Lang, [RegExp, Command['type']][]> = {
  en: [[/\b(next|following) verse\b/, 'next'], [/\b(previous verse|last verse again|back (one|a) verse|go back a verse|verse before)\b/, 'prev'], [/\b(next slide)\b/, 'slideNext'], [/\b(previous slide|go back a slide|last slide)\b/, 'slidePrev'], [/\bclear (the )?screen\b/, 'clear']],
  es: [[/\b(siguiente versiculo|versiculo siguiente|proximo versiculo)\b/, 'next'], [/\b(versiculo anterior)\b/, 'prev'], [/\b(siguiente diapositiva)\b/, 'slideNext'], [/\bdiapositiva anterior\b/, 'slidePrev']],
  fr: [[/\b(verset suivant|prochain verset)\b/, 'next'], [/\bverset precedent\b/, 'prev'], [/\bdiapositive suivante\b/, 'slideNext'], [/\bdiapositive precedente\b/, 'slidePrev']],
  de: [[/\bnachster vers\b|\bder nachste vers\b/, 'next'], [/\b(voriger|vorheriger) vers\b/, 'prev'], [/\bnachste folie\b/, 'slideNext'], [/\b(vorige|vorherige) folie\b/, 'slidePrev']]
}
const NAMES: [RegExp, string][] = [[/king james|kjv/, 'KJV'], [/american standard|asv/, 'ASV'], [/berean( standard)?|bsb/, 'BSB'], [/new heart( english)?|nheb/, 'NHEB'], [/youngs? literal|young's literal|ylt/, 'YLT'], [/darby/, 'Darby'], [/webster'?s?( bible)?/, 'Webster'], [/geneva/, 'Geneva1599'], [/niv|new international/, 'NIV'], [/esv|english standard/, 'ESV'], [/nlt|new living/, 'NLT'], [/nkjv|new king james/, 'NKJV'], [/amplified/, 'AMP'], [/nasb|new american standard/, 'NASB'], [/csb|christian standard/, 'CSB']]
export function parseCommands(text: string, lang: Lang = 'en'): { cmd: Command; to: number }[] {
  const t = fold(text), out: { cmd: Command; to: number }[] = []
  for (const [r, type] of CMD[lang]) for (const m of t.matchAll(new RegExp(r, 'g'))) out.push({ cmd: { type } as Command, to: m.index! + m[0].length })
  if (lang === 'en') for (const [r, id] of NAMES) for (const m of t.matchAll(new RegExp(`\\b(?:in|read|from|switch to|change to|give me|show me|let's see|use|try)(?: it| that| this)?(?: in| from| to)?(?: the)? (?:${r.source})\\b(?: (?:version|translation|bible))?`, 'g'))) out.push({ cmd: { type: 'translation', id }, to: m.index! + m[0].length })
  return out.sort((a, b) => a.to - b.to)
}
