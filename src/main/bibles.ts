// Every verse the app shows is read from these stored files, or word for word from the publisher's own service (net-bibles.ts), and from nowhere else.
import { gunzipSync, gzipSync } from 'node:zlib'
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Ref, VerseContent } from '../shared/types'
import { refLabel, paginate } from '../shared/util'
import { shapeOf } from '../shared/shape'
import { NetBibles } from './net-bibles'
export interface BibleInfo { id: string; abbr: string; name: string; lang: string; license: string; verses: number; added?: boolean; net?: boolean; service?: string }
export interface Bible extends Omit<BibleInfo, 'verses'> { books: string[][][] }
export class Bibles {
  private open = new Map<string, Bible>(); index: BibleInfo[]; net: NetBibles
  constructor(private dir: string, private own: string, key: (service: string) => string = () => '') {
    let n: number[][] | undefined; this.net = new NetBibles(key, () => n ??= this.get('KJV').books.map(b => b.map(c => c.length)))
    this.index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); mkdirSync(own, { recursive: true })
    for (const f of readdirSync(own)) if (f.endsWith('.info.json')) try { this.index.push({ ...JSON.parse(readFileSync(join(own, f), 'utf8')), added: true }) } catch {}
  }
  get(id: string): Bible {
    let b = this.open.get(id); if (b) return b
    const info = this.index.find(x => x.id === id && !x.net) ?? this.index.find(x => x.id === this.base(id))!
    try { const p = join(info.added ? this.own : this.dir, info.id + '.json.gz'); b = { ...JSON.parse(gunzipSync(readFileSync(p)).toString()), ...info } as Bible }
    catch (e) { if (info.id === 'KJV') throw e; return this.get('KJV') }
    this.open.set(id, b); return b
  }
  /** The stored Bible that stands in for one from a service. */
  base(id: string) { const x = this.index.find(b => b.id === id); return !x ? 'KJV' : !x.net ? id : x.lang === 'en' ? 'KJV' : this.index.find(b => !b.net && b.lang === x.lang)?.id ?? 'KJV' }
  setNet(l: NetBibles['list']) { this.net.list = l; this.index = [...this.index.filter(b => !b.net), ...l.map(b => ({ id: b.id, abbr: b.abbr, name: b.name, lang: b.lang, license: b.notice, verses: 0, net: true, service: b.service }))] }
  /** Waits for the words of a verse that is still being fetched. */
  arrive(ids: string[], ref: Ref, ms: number) { return Promise.race([Promise.all(ids.filter(i => this.net.find(i)).map(i => this.net.want(i, ref))), new Promise(r => setTimeout(r, ms))]) }
  shape = () => shapeOf(this.get('KJV').books)
  verse(id: string, b: number, c: number, v: number) { return this.get(id).books[b]?.[c - 1]?.[v - 1] ?? '' }
  chapter(id: string, b: number, c: number) { return this.get(id).books[b]?.[c - 1] ?? [] }
  /** Builds what goes on screen. Text is copied from the stored Bible without change. */
  content(id: string, ref: Ref, opt: { second?: string; maxVerses?: number; pageSize?: number; page?: number } = {}): VerseContent | null {
    const net = this.net.find(id)
    if (net) {
      const at = (v: number) => this.net.verse(id, ref.book, ref.chapter, v), n = this.shape().verses(ref.book, ref.chapter), l = Math.min(n, ref.end ?? ref.verse, ref.verse + (opt.maxVerses ?? 3) - 1); let miss = false, any = false; for (let v = ref.verse; v <= l; v++) { const t = at(v); if (t === null) miss = true; else if (t) any = true }
      if (miss) void this.net.want(id, { ...ref, end: l }); if (miss || !any) { const c = this.content(this.base(id), ref, { ...opt, page: 0 }); return c && { ...c, want: id, wait: miss || c.wait } }
    }
    const b = net ? { name: net.name, abbr: net.abbr, lang: net.lang, books: null } : this.get(id), word = (v: number) => b.books ? b.books[ref.book]?.[ref.chapter - 1]?.[v - 1] : this.net.verse(id, ref.book, ref.chapter, v), last = Math.min(ref.end ?? ref.verse, ref.verse + (opt.maxVerses ?? 3) - 1); const parts: { n: number; t: string }[] = []
    for (let v = ref.verse; v <= last; v++) { const t = word(v); if (t) parts.push({ n: v, t }) }
    if (!parts.length) return null
    const r: Ref = { ...ref, end: parts.length > 1 ? parts[parts.length - 1].n : undefined }, text = parts.map(p => p.t).join(' ')
    const c: VerseContent = { kind: 'verse', ref: r, label: refLabel(r, b.lang), text, parts, translation: b.name, abbr: b.abbr, ...(net ? { net: true } : {}) }
    const two = opt.second && opt.second !== id ? this.net.find(opt.second) : undefined
    if (two) { const l = parts.map(p => this.net.verse(two.id, r.book, r.chapter, p.n)); if (l.includes(null)) { void this.net.want(two.id, r); c.wait = true } else if (l.some(Boolean)) { c.second = { text: l.filter(Boolean).join(' '), abbr: two.abbr }; c.net = true } }
    else if (opt.second && opt.second !== id) { const s = this.get(opt.second); const t = parts.map(p => s.books[r.book]?.[r.chapter - 1]?.[p.n - 1] ?? '').join(' ').trim(); if (t) c.second = { text: t, abbr: s.abbr } }
    if (opt.pageSize) {
      const pages = paginate(text, opt.pageSize)
      if (pages.length > 1) {
        const i = Math.min(opt.page ?? 0, pages.length - 1); c.page = i; c.pages = pages.length
        const from = pages.slice(0, i).reduce((n, p) => n + p.length + 1, 0), to = from + pages[i].length; let at = 0; const np: typeof parts = []
        for (const p of parts) { const s = Math.max(from, at), e = Math.min(to, at + p.t.length); if (e > s) np.push({ n: s === at ? p.n : 0, t: p.t.slice(s - at, e - at).trim() }); at += p.t.length + 1 }
        c.parts = np; c.text = pages[i]; if (c.second) c.second.text = paginate(c.second.text, Math.ceil(c.second.text.length / pages.length) + 40)[i] ?? ''
      }
    }
    return c
  }
  add(b: { name: string; abbr: string; lang: string; license?: string; books: string[][][] }): BibleInfo {
    const id = 'my_' + b.abbr.replace(/\W+/g, '').slice(0, 12) + '_' + Date.now().toString(36); let n = 0; b.books.forEach(x => x.forEach(c => n += c.filter(Boolean).length))
    if (n < 100) throw new Error('This file does not look like a Bible: fewer than 100 verses were found.')
    const info = { id, abbr: b.abbr, name: b.name, lang: b.lang, license: b.license ?? 'Added by you', verses: n }
    writeFileSync(join(this.own, id + '.json.gz'), gzipSync(JSON.stringify({ ...info, books: b.books }))); writeFileSync(join(this.own, id + '.info.json'), JSON.stringify(info))
    const i = { ...info, added: true }; this.index.push(i); return i
  }
  removeAdded(id: string) { const i = this.index.findIndex(x => x.id === id && x.added); if (i < 0) return; for (const s of ['.json.gz', '.info.json']) rmSync(join(this.own, id + s), { force: true }); this.index.splice(i, 1); this.open.delete(id) }
}
/** Verses that readers of openbible.info linked to each other. */
export class Related {
  private d?: Buffer; private first?: number[][]; private all: Ref[] = []
  constructor(private dir: string, private counts: () => number[][]) {}
  private load() { if (this.d) return; this.d = gunzipSync(readFileSync(join(this.dir, 'related.bin.gz'))); this.first = this.counts().map((b, book) => b.map((n, c) => { const at = this.all.length; for (let v = 1; v <= n; v++) this.all.push({ book, chapter: c + 1, verse: v }); return at })) }
  of(r: Ref, limit = 3): Ref[] {
    try { this.load() } catch { return [] } const out: Ref[] = [], a = this.first![r.book]?.[r.chapter - 1]; if (a === undefined) return []
    const inside = (x: Ref) => x.book === r.book && x.chapter === r.chapter && x.verse <= (r.end ?? r.verse) && (x.end ?? x.verse) >= r.verse, seen = (x: Ref) => out.some(o => o.book === x.book && o.chapter === x.chapter && o.verse <= (x.end ?? x.verse) && (o.end ?? o.verse) >= x.verse)
    for (let i = 0; i < 6; i++) for (let v = r.verse; v <= Math.min(r.end ?? r.verse, r.verse + 9); v++) { const p = (a + v - 1) * 18 + i * 3; if (p + 3 > this.d!.length) continue; const t = this.d!.readUInt16LE(p); if (t === 65535) continue; const f = this.all[t], n = this.d![p + 2], x: Ref = n ? { ...f, end: f.verse + n } : { ...f }; if (!inside(x) && !seen(x)) out.push(x); if (out.length >= limit) return out }
    return out
  }
}
/** Lazy Greek and Hebrew data. */
export class Original {
  private words?: Record<string, [string, string, string, string][]>[]; private lex?: Record<string, any>
  constructor(private dir: string) {}
  private load() { if (!this.words) { const g = (f: string) => JSON.parse(gunzipSync(readFileSync(join(this.dir, f))).toString()); this.words = g('original.json.gz'); this.lex = g('lexicon.json.gz') } }
  verse(b: number, c: number, v: number) { this.load(); return { lang: b < 39 ? 'Hebrew' : 'Greek', words: (this.words![b][`${c}:${v}`] ?? []).map(([w, t, g, s]) => ({ w, t, g, s })) } }
  entry(s: string) { this.load(); const e = this.lex![s]; return e ? { id: s, word: e.w, translit: e.t, pron: e.p, gloss: e.g ?? '', def: e.d, kjv: e.k, origin: e.o, long: e.l ?? '' } : null }
  uses(s: string, limit = 200) { this.load(); const out: Ref[] = []; this.words!.forEach((bk, book) => { for (const k in bk) if (bk[k].some(w => w[3] === s)) { const [chapter, verse] = k.split(':').map(Number); out.push({ book, chapter, verse }) } }); return { total: out.length, refs: out.slice(0, limit) } }
}
export const hasData = (dir: string) => existsSync(join(dir, 'bibles', 'KJV.json.gz'))
