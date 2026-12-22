// Turns the stream of recognised words into transcript lines, verse detections and voice commands.
import { EventEmitter } from 'node:events'
import type { Detection, Ref, Settings, TranscriptLine, Command, Lang, Source } from '../shared/types'
import { parseRefs, parseCommands, type Shape } from '../shared/refparser'
import { words } from '../shared/lexical'
import type { Hit } from '../shared/detector'
import { uid, refLabel, sameRef } from '../shared/util'
import type { Bibles } from './bibles'
/** New words can take 1.3 s to arrive, so a number that may still grow is given longer than that.
 *  Numbers that are often the start of a longer one: six, sixteen; twenty, twenty eight. */
const GROWS = /\b(one|four|six|seven|eight|nine|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and|chapter|verses?|[1-9]|[2-9]0|100)[,.]?$/i
export interface Mind { call<T = any>(f: string, a?: any, ms?: number): Promise<T>; up: boolean }
export class Listen extends EventEmitter {
  ctx: Ref | null = null; ctxAt = 0; detections: Detection[] = []; lines: TranscriptLine[] = []; partial = ''; shown: { verse: Ref; at: number }[] = []
  private tail: string[] = []; private done = new Map<string, { ref: Ref; id: string }>(); private cmds: string[] = []; private lastText = ''; private stable?: NodeJS.Timeout; private qBusy = false; private qWords = 0; private mWords = 0; private prev = ''; private used = 0
  now: () => number = Date.now
  constructor(private b: Bibles, private mind: Mind, private s: () => Settings, private shape: Shape) { super() }
  reset() { this.tail = []; this.done.clear(); this.partial = ''; this.lastText = ''; this.prev = ''; this.used = 0; this.cmds = []; this.qWords = this.mWords = 0 }
  setCtx(r: Ref | null) { this.ctx = r; this.ctxAt = this.now() }
  private mctx() { const id = (r: Ref) => r; return { ref: this.now() - this.ctxAt < 600000 ? this.ctx : null, shown: this.shown.map(x => ({ verse: id(x.verse), at: x.at })) } }
  feed(text: string, final: boolean) {
    if (text !== this.lastText) { this.lastText = text; this.partial = final ? '' : text; clearTimeout(this.stable); if (!final) this.stable = setTimeout(() => this.refs(this.lastText, true), GROWS.test(text) ? 1800 : 600) }
    this.refs(text, final); this.phrases(text, final)
    if (final) {
      clearTimeout(this.stable); const line: TranscriptLine = { id: uid(), text, at: this.now() }; this.lines.push(line); this.emit('line', line)
      const w = words(text); this.tail = [...this.tail, ...w].slice(-30); this.prev = text.split(/\s+/).slice(-6).join(' '); if (/[.!?]$/.test(text) && !/\b(chapter|verse|\d+|first|second|third)[.!?]$/i.test(text)) { /* a reference may still cross the pause */ }
      this.done.clear(); this.cmds = []; this.lastText = ''; this.partial = ''; this.qWords = this.mWords = 0; this.used = 0
    }
    this.emit('text', this.partial)
  }
  private refs(text: string, settled: boolean) {
    const s = this.s(), lang = s.lang as Lang, lead = this.prev ? this.prev.replace(/[.!?]$/, ',') + ' ' : '', full = lead + text, ctx = this.now() - this.ctxAt < 600000 ? this.ctx : null
    const found = parseRefs(full, this.shape, lang, ctx).filter(f => f.to > lead.length && f.score > 0.7)
    for (const f of found) {
      // wait while a number may still be growing: "John three six..." then "sixteen"
      if (f.atEnd && !settled) continue
      const key = String(Math.max(0, f.from)), old = this.done.get(key) ?? (f.chapterOnly ? undefined : this.moved(f, found.map(x => x.ref))); if ([...this.done.values()].some(x => sameRef(x.ref, f.ref))) continue
      if (f.from < lead.length && this.ctx && this.ctx.book === f.ref.book && f.chapterOnly) continue
      if (f.chapterOnly && old) continue
      const label = f.chapterOnly ? refLabel(f.ref).replace(/:.*/, '') : refLabel(f.ref); const id = old?.id ?? uid()
      this.done.set(key, { ref: f.ref, id }); this.setCtx(f.ref)
      this.add(f.ref, f.chapterOnly ? 0.8 : f.score, 'reference', full.slice(f.from, f.to), !f.chapterOnly && f.score >= 0.85, label, f.chapterOnly, id)
      this.used = words(text.slice(0, Math.max(0, f.to - lead.length))).length
    }
    if (s.voiceCommands) { const seen: string[] = []; for (const c of parseCommands(text, lang)) { const k = JSON.stringify(c.cmd), n = (l: string[]) => l.filter(x => x === k).length; seen.push(k); if (n(seen) <= n(this.cmds)) continue; this.cmds.push(k); this.emit('command', c.cmd as Command); this.used = words(text.slice(0, c.to)).length } }
  }
  /** The words can be corrected while a phrase is spoken, which moves a reference a little. This finds the one it replaces. */
  private moved(f: { from: number; ref: Ref }, now: Ref[]) { for (const [k, d] of this.done) if (Math.abs(+k - f.from) <= 14 && !now.some(r => sameRef(r, d.ref))) { this.done.delete(k); return d } }
  private phrases(text: string, final: boolean) {
    const all = words(text), fresh = all.slice(this.used); const s = this.s()
    if (this.mind.up && !this.qBusy && (all.length >= this.qWords + 2 || (final && all.length > this.qWords)) && fresh.length + this.tail.length > 1) {
      this.qBusy = true; this.qWords = all.length
      // let quotes run on across a pause, but only a little way back
      const ws = (this.used ? fresh : [...this.tail.slice(-Math.max(0, 14 - fresh.length)), ...fresh]).slice(-24)
      const t0 = performance.now(); this.mind.call<Hit | null>('quote', { words: ws, ctx: this.mctx(), now: this.now(), level: s.sensitivity }, 4000).then(h => { if (h) this.hit(h, ws.join(' ')); this.emit('timing', 'quote', performance.now() - t0) }).catch(() => {}).finally(() => { this.qBusy = false })
    }
    if (s.lang === 'en' && this.mind.up && (final ? all.length > this.mWords : all.length >= this.mWords + 7)) {
      this.mWords = all.length
      const parts = text.split(/(?<=[.!?])\s+/); let t = parts[parts.length - 1]; if (words(t).length < 7 && parts.length > 1) t = parts.slice(-2).join(' '); const w = t.split(/\s+/); if (w.length > 34) t = w.slice(-34).join(' ')
      const t0 = performance.now(); this.mind.call<Hit | null>('meaning', { text: t, ctx: this.mctx(), now: this.now(), level: s.sensitivity }, 8000).then(h => { if (h) this.hit(h, t); this.emit('timing', 'meaning', performance.now() - t0) }).catch(() => {})
    }
  }
  private hit(h: Hit, heard: string) {
    const last = this.detections.find(d => sameRef(d.ref, h.ref) && this.now() - d.at < 90000)
    if (last) { if (h.score > last.score + 0.02) { last.score = h.score; if (h.source === 'quote') last.source = 'quote'; if (h.auto && !last.auto) { last.auto = true; this.emit('detect', last) } this.emit('update') } return }
    if (h.source === 'reading' || h.auto) this.setCtx(h.ref)
    this.add(h.ref, h.score, h.source, heard, h.auto, refLabel(h.ref))
  }
  private add(ref: Ref, score: number, source: Source, heard: string, auto: boolean, label: string, chapterOnly = false, id = uid()) {
    const t = this.s().translation, text = Array.from({ length: Math.min(3, (ref.end ?? ref.verse) - ref.verse + 1) }, (_, i) => this.b.verse(t, ref.book, ref.chapter, ref.verse + i)).join(' ')
    const d: Detection = { id, ref, label, text, score, source, heard, at: this.now(), chapterOnly, auto }; const i = this.detections.findIndex(x => x.id === id); if (i >= 0) this.detections.splice(i, 1)
    this.detections.unshift(d); this.detections = this.detections.slice(0, 120); this.emit('detect', d); this.emit('update')
  }
}
