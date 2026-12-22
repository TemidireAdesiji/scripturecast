// Lets a church add a Bible file it already owns: OSIS, Zefania, USFX, OpenSong, JSON or CSV.
import { readBook, BOOKS } from '../shared/books'; import { parseXml, all, kids, at, local, text } from './xml'
const OSIS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ').map(x => x.toLowerCase())
const USFM = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ')
export function bookOf(s: string): number { const q = s.trim(); let i = OSIS.indexOf(q.toLowerCase().replace(/[ .]/g, '')); if (i >= 0) return i; i = USFM.indexOf(q.toUpperCase()); if (i >= 0) return i; i = BOOKS.findIndex(b => b.toLowerCase() === q.toLowerCase()); if (i >= 0) return i; for (const l of ['en', 'es', 'fr', 'de'] as const) { const h = readBook(q.toLowerCase().replace(/^(\d)(?=\p{L})/u, '$1 ').split(/\s+/), 0, l); if (h) return h.book } return -1 }
export function importBible(raw: string, name: string): { name: string; abbr: string; lang: string; license?: string; books: string[][][] } {
  const books: string[][][] = Array.from({ length: 66 }, () => []); const put = (b: number, c: number, v: number, t: string) => { if (b < 0 || b > 65 || !(c > 0 && c < 200) || !(v > 0 && v < 200)) return; const x = t.replace(/\s+/g, ' ').trim(); if (!x) return; const ch = books[b][c - 1] ??= []; ch[v - 1] = ch[v - 1] ? ch[v - 1] + ' ' + x : x }
  let title = name, lang = 'en', license: string | undefined; const s = raw.replace(/^\uFEFF/, '').trim()
  if (s.startsWith('<')) {
    const d = parseXml(s), root = d.documentElement, r = local(root), skip = /^(note|gram|rf|f|x|title)$/
    const T = (n: any): string => { let o = ''; for (let c = n.firstChild; c; c = c.nextSibling) o += c.nodeType === 3 ? c.data : c.nodeType === 1 && !(/^(note|f|x|rf)$/.test(local(c))) ? T(c) : ''; return o }
    title = text(all(d, 'title')[0]).trim() || at(root, 'biblename') || name; license = text(all(d, 'rights')[0]).trim() || undefined; lang = (at(all(d, 'osisText')[0], 'xml:lang') || text(all(d, 'language')[0]) || 'en').slice(0, 2).toLowerCase()
    if (r === 'xmlbible') for (const b of all(d, 'biblebook')) for (const c of kids(b, 'chapter')) for (const v of kids(c, 'vers')) put(+at(b, 'bnumber') - 1, +at(c, 'cnumber'), +at(v, 'vnumber'), T(v))
    else if (r === 'bible') for (const b of all(d, 'b')) for (const c of kids(b, 'c')) for (const v of kids(c, 'v')) put(bookOf(at(b, 'n')), +at(c, 'n'), +at(v, 'n').split('-')[0], T(v))
    else { // OSIS and USFX, with verses as containers or as start and end marks
      let b = -1, c = 0, v = 0; const go = (n: any) => { for (let x = n.firstChild; x; x = x.nextSibling) { if (x.nodeType === 3) { if (v) put(b, c, v, x.data); continue } if (x.nodeType !== 1) continue; const l = local(x); if (skip.test(l)) continue
        if (l === 'book') { b = bookOf(at(x, 'id')); c = v = 0 } else if (l === 'c' && at(x, 'id')) { c = +at(x, 'id'); v = 0 } else if (l === 'v' && at(x, 'id')) v = parseInt(at(x, 'id')) || 0; else if (l === 've') v = 0
        else if (l === 'verse') { const id = (at(x, 'osisID') || at(x, 'sID')).split(' ')[0].split('.'); if (at(x, 'eID')) v = 0; else if (id.length >= 3) { b = bookOf(id[0]); c = +id[1]; v = +id[2]; if (x.firstChild) { go(x); v = 0; continue } } }
        go(x) } }; go(root)
    }
  } else if (/^[[{]/.test(s)) {
    const j = JSON.parse(s); title = j.name ?? j.metadata?.name ?? j.translation ?? name; lang = String(j.lang ?? j.metadata?.lang_short ?? j.language ?? 'en').slice(0, 2).toLowerCase(); const bs = Array.isArray(j) ? j : j.books ?? j.verses
    if (Array.isArray(bs) && bs[0] && 'verse' in bs[0]) for (const x of bs) put(typeof x.book === 'number' ? x.book - 1 : bookOf(x.book_name ?? x.book), +x.chapter, +x.verse, x.text)
    else if (Array.isArray(bs)) bs.forEach((x: any, i: number) => (Array.isArray(x) ? x : x.chapters ?? []).forEach((c: any, ci: number) => (Array.isArray(c) ? c : c.verses ?? []).forEach((v: any, vi: number) => put(Array.isArray(x) ? i : x.name || x.book || x.abbrev ? (k => k < 0 ? i : k)(bookOf(x.name ?? x.book ?? x.abbrev)) : i, +(c.chapter ?? ci + 1), +(v?.verse ?? vi + 1), typeof v === 'string' ? v : v?.text ?? ''))))
    else for (const [bk, cs] of Object.entries(j as Record<string, any>)) { const i = bookOf(bk); if (i >= 0) for (const [c, vs] of Object.entries(cs)) for (const [v, t] of Object.entries(vs as any)) put(i, +c, +v, String(t)) }
  } else for (const l of s.split(/\r?\n/)) { let m = /^"?([^",\t|]+)"?[,\t|]\s*"?(\d+)"?[,\t|]\s*"?(\d+)"?[,\t|]\s*(.+)$/.exec(l) ?? /^(\d?\s?\p{L}[\p{L} .]*?)\s+(\d+):(\d+)\s+(.+)$/u.exec(l); if (m) put(/^\d+$/.test(m[1]) ? +m[1] - 1 : bookOf(m[1]), +m[2], +m[3], m[4].replace(/^"|"$/g, '').replace(/""/g, '"')) }
  for (const b of books) for (let c = 0; c < b.length; c++) { b[c] ??= []; for (let v = 0; v < b[c].length; v++) b[c][v] ??= '' }
  return { name: String(title), abbr: String(title).length <= 6 ? String(title) : String(title).split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 6), lang, license, books }
}
