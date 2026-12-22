// Bibles that a publisher only offers through its own service. The words come straight from that service, are kept only in memory, within the publisher's limits, and are never given to an AI service.
import { EventEmitter } from 'node:events'
import type { NetBible, Ref } from '../shared/types'
const BOOK = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ')
const LANG: Record<string, string> = { en: 'eng', es: 'spa', fr: 'fra', de: 'deu', pt: 'por', ru: 'rus', nl: 'nld' }, DAY = 86400000, KEEP = 450
export const ESV: NetBible = { id: 'net_esv', service: 'esv', remote: 'ESV', abbr: 'ESV', name: 'English Standard Version', lang: 'en', notice: 'Scripture quotations marked "ESV" are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language. Users may not copy or download more than 500 verses of the ESV Bible or more than one half of any book of the ESV Bible.' }
/** Reads "[16] For God so loved ... [17] For God ..." into verses. Words before the first number are headings and are left out. */
export function splitVerses(s: string): Map<number, string> {
  const p = String(s).replace(/¶/g, ' ').split(/\[(\d{1,3})(?:\s*[-–]\s*\d{1,3})?[a-z]?\]/), out = new Map<number, string>()
  for (let i = 1; i < p.length; i += 2) { const n = +p[i], t = p[i + 1].replace(/\s+/g, ' ').trim(); if (t) out.set(n, out.has(n) ? out.get(n) + ' ' + t : t) }
  return out
}
const plain = (h: unknown) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#169;|&copy;/g, '©').replace(/\s+/g, ' ').trim().slice(0, 900)
class Fail extends Error { constructor(public code: number, m: string) { super(m) } }
interface Job { b: number; c: number; from: number; to: number; done: Promise<boolean> }
export class NetBibles extends EventEmitter {
  list: NetBible[] = []; urls = { esv: 'https://api.esv.org/v3', apibible: 'https://rest.api.bible/v1' }
  private text = new Map<string, Map<string, { t: string; at: number }>>(); private jobs = new Map<string, Job[]>(); private rest = new Map<string, number>()
  constructor(private key: (service: string) => string, private counts: () => number[][]) { super() }
  find(id: string) { return this.list.find(x => x.id === id) }
  /** The stored words, '' when this Bible does not have the verse, or null when it has not been fetched. */
  verse(id: string, b: number, c: number, v: number): string | null { const x = this.text.get(id)?.get(`${b}.${c}.${v}`); return x && Date.now() - x.at < DAY ? x.t : null }
  held(id: string, b?: number) { const m = this.text.get(id); return !m ? 0 : b === undefined ? m.size : [...m.keys()].filter(k => k.startsWith(b + '.')).length }
  clear(service?: string) { for (const x of this.list) if (!service || x.service === service) this.text.delete(x.id); if (service) this.rest.delete(service); else this.rest.clear() }
  /** Fetches a verse and a few after it, so that the next ones are ready. Resolves to false if that did not work. */
  want(id: string, ref: Ref): Promise<boolean> {
    const x = this.find(id); if (!x) return Promise.resolve(false); const { book: b, chapter: c } = ref, last = this.counts()[b]?.[c - 1] ?? 0; let v = ref.verse; const end = Math.min(last, Math.max(v, Math.min(ref.end ?? v, v + 2)))
    while (v <= end && this.verse(id, b, c, v) !== null) v++; if (v > end) return Promise.resolve(true)
    const jobs = this.jobs.get(id) ?? []; this.jobs.set(id, jobs); const j = jobs.find(j => j.b === b && j.c === c && j.from <= v && j.to >= end); if (j) return j.done
    if (Date.now() < (this.rest.get(x.service) ?? 0)) return Promise.resolve(false)
    const half = Math.floor(this.counts()[b].reduce((n, k) => n + k, 0) / 2), to = Math.max(end, Math.min(last, v + Math.min(12, half) - 1)), job: Job = { b, c, from: v, to, done: null as any }
    job.done = this.load(x, b, c, v, end, to).then(() => { this.emit('text', id); return true }, e => { const code = e instanceof Fail ? e.code : 0; this.rest.set(x.service, Date.now() + (code === 401 || code === 403 || code === 429 ? 60000 : 8000)); this.emit('fail', x, code, String(e?.message ?? e)); return false }).finally(() => { jobs.splice(jobs.indexOf(job), 1) })
    jobs.push(job); return job.done
  }
  private async load(x: NetBible, b: number, c: number, from: number, end: number, to: number) {
    let got: Map<number, string>
    // A Bible may number the end of a chapter differently, so a refused group is asked for again without the extra verses.
    try { got = await this.passage(x, b, c, from, to) } catch (e) { if (!(e instanceof Fail) || ![400, 404].includes(e.code)) throw e; to = end; try { got = await this.passage(x, b, c, from, end) } catch (f) { if (!(f instanceof Fail) || f.code !== 404) throw f; got = new Map() } }
    if (!got.size && to > from) throw new Fail(0, 'no verses in the answer')
    const m = this.text.get(x.id) ?? new Map(), at = Date.now(); this.text.set(x.id, m)
    for (let v = from; v <= to; v++) { const k = `${b}.${c}.${v}`; m.delete(k); m.set(k, { t: got.get(v) ?? '', at }) }
    const half = Math.floor(this.counts()[b].reduce((n, k) => n + k, 0) / 2), mine = [...m.keys()].filter(k => k.startsWith(b + '.')); for (const k of mine.slice(0, Math.max(0, mine.length - Math.max(half, to - from + 1)))) m.delete(k)
    for (const k of m.keys()) { if (m.size <= KEEP) break; m.delete(k) }
  }
  private async get(service: 'esv' | 'apibible', path: string, key = this.key(service)) {
    if (!key) throw new Fail(401, 'no key'); const r = await fetch(this.urls[service] + path, { headers: service === 'esv' ? { Authorization: 'Token ' + key } : { 'api-key': key }, signal: AbortSignal.timeout(7000), redirect: 'error' })
    if (!r.ok) throw new Fail(r.status, 'answer ' + r.status); return r.json() as Promise<any>
  }
  private async passage(x: NetBible, b: number, c: number, from: number, to: number) {
    if (x.service === 'esv') { const n = (v: number) => String(b + 1).padStart(2, '0') + String(c).padStart(3, '0') + String(v).padStart(3, '0'), j = await this.get('esv', '/passage/text/?' + new URLSearchParams({ q: from === to ? n(from) : `${n(from)}-${n(to)}`, 'include-passage-references': 'false', 'include-footnotes': 'false', 'include-headings': 'false', 'include-short-copyright': 'false', 'indent-poetry': 'false', 'indent-paragraphs': '0' })); return splitVerses((j.passages ?? []).join(' ')) }
    const n = (v: number) => `${BOOK[b]}.${c}.${v}`, j = await this.get('apibible', `/bibles/${encodeURIComponent(x.remote)}/passages/${from === to ? n(from) : `${n(from)}-${n(to)}`}?` + new URLSearchParams({ 'content-type': 'text', 'include-notes': 'false', 'include-titles': 'false', 'include-chapter-numbers': 'false', 'include-verse-numbers': 'true' })); return splitVerses(j.data?.content ?? '')
  }
  /** Checks a key and lists the Bibles it can read. */
  async offer(service: 'esv' | 'apibible', lang: string): Promise<NetBible[]> {
    try {
      if (service === 'esv') { const j = await this.get('esv', '/passage/text/?q=John+11:35'); if (!j.passages?.length) throw new Fail(0, 'no text'); return [ESV] }
      const j = await this.get('apibible', '/bibles?' + new URLSearchParams({ language: LANG[lang] ?? 'eng', 'include-full-details': 'true' }))
      return (j.data ?? []).map((d: any): NetBible => ({ id: 'net_' + String(d.id).replace(/[^\w-]/g, ''), service, remote: String(d.id), abbr: String(d.abbreviationLocal || d.abbreviation || '').slice(0, 12), name: String(d.nameLocal || d.name || '').slice(0, 90), lang, notice: plain(d.copyright) })).filter((d: NetBible) => d.abbr && d.name).sort((a: NetBible, z: NetBible) => a.name.localeCompare(z.name))
    } catch (e) { throw new Error(e instanceof Fail && e.code ? NetBibles.why(e.code) : 'The service did not answer. Check the internet and try again.') }
  }
  static why(code: number) { return code === 401 || code === 403 ? 'The service did not accept the key.' : code === 429 ? 'The free allowance of the service is used up for now.' : code ? `The service has a problem (${code}).` : 'The service could not be reached.' }
}
