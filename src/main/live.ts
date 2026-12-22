// What is staged, what is on screen, the queue, the timer and alerts.
import { EventEmitter } from 'node:events'
import type { Content, OutputCfg, Settings, Theme, TimerState, AlertState, Deck, Song, Ref, VerseContent, Slide, Setlist } from '../shared/types'
import type { Bibles } from './bibles'
import { TIMER } from '../shared/themes'
import { deep, uid, sameRef } from '../shared/util'
export interface Item { id: string; content: Content; auto?: boolean; at: number }
export interface Frame { content: Content | null; slide: Slide | null; deck: { w: number; h: number } | null; theme: Theme; blank: 'none' | 'clear' | 'black'; timer: TimerState | null; timerOnly: boolean; alert: AlertState | null; standby: Settings['standby'] | null; key: string; wordSize: number; wordOpacity: number; excerptTransparent: boolean; songSecondSize: number; songSize: number; songSide: boolean; next?: Content | null; nextSlide?: Slide | null; stage?: boolean }
export interface Deps { bibles: Bibles; settings: () => Settings; themes: () => Theme[]; deck: (id: string) => Deck | undefined; song: (id: string) => Song | undefined; setlist: () => Setlist | undefined; outputs: () => OutputCfg[] }
export class Live extends EventEmitter {
  preview: Item | null = null; live: Item | null = null; queue: Item[] = []; blank: 'none' | 'clear' | 'black' = 'clear'; link = false
  timer: TimerState = deep(TIMER); alert: AlertState = { text: '', on: false, size: 44, color: '#ffffff', background: '#b3261e', position: 'top', speed: 1, repeat: 0, startedAt: 0, outputs: [] }
  shown: { verse: Ref; at: number }[] = []; private clearT?: NodeJS.Timeout; private hold = ''; private holdHand = false; /** How long the screen waits for words from a service. */ patience = 1800
  constructor(private d: Deps) { super() }
  changed() { this.emit('change') }
  pageSize() { return this.d.settings().longVerse === 'pages' ? 330 : undefined }
  verse(ref: Ref, page = 0, id?: string): VerseContent | null { const s = this.d.settings(); return this.d.bibles.content(id ?? s.translation, ref, { second: s.second, pageSize: this.pageSize(), page }) }
  songSlides(song: Song, order?: string[]) {
    const n = Math.max(1, this.d.settings().linesPerSlide), out: { section: string; sectionId: string; lines: string[]; second?: string[]; from: number }[] = []; let from = 0
    const by = new Map(song.sections.map(s => [s.id, s])), start = new Map<string, number>(); for (const s of song.sections) { start.set(s.id, from); from += s.lines.length }
    for (const id of order?.length ? order : song.order?.length ? song.order : song.sections.map(s => s.id)) { const s = by.get(id); if (!s) continue; for (let i = 0; i < s.lines.length; i += n) out.push({ section: s.label, sectionId: s.id, lines: s.lines.slice(i, i + n), second: s.second?.slice(i, i + n), from: start.get(id)! + i }) }
    return out
  }
  songContent(id: string, index: number): Content | null {
    const s = this.d.song(id); if (!s) return null; const it = this.d.setlist()?.items.find(x => x.songId === id), sl = this.songSlides(s, it?.order), x = sl[index]; if (!x) return null
    const lic = this.d.settings().ccli, notice = index === 0 ? [s.copyright, s.ccli && 'CCLI Song # ' + s.ccli, lic && !s.hymnal && 'CCLI License # ' + lic].filter(Boolean).join('  ') : ''
    return { kind: 'song', songId: id, title: s.title, section: x.section, lines: x.lines, second: x.second, index, notice: notice || undefined }
  }
  stage(c: Content) { this.preview = { id: uid(), content: c, at: Date.now() }; if (this.link) this.go(); else this.changed() }
  go(c?: Content, auto = false) {
    let x = c ?? this.preview?.content; if (!x) return
    if (auto && this.hold && this.holdHand) return
    if (x.kind === 'verse' && (x.wait || x.want)) {
      const v = x, id = this.idOf(v), n = () => this.verse(v.ref, v.page ?? 0, id) ?? v, now = n()
      if (now.wait) { const k = this.hold = uid(); this.holdHand = !auto; void this.d.bibles.arrive([id, this.d.settings().second], v.ref, this.patience).then(() => { if (this.hold !== k) return; const r = n(); if (r.want) this.emit('standin', r.want, r.wait); this.show(r, !!c, auto) }); return }
      x = now
    }
    this.show(x, !!c, auto)
  }
  private show(x: Content, given: boolean, auto: boolean) {
    this.hold = ''
    if (x.kind === 'word') { const u = this.blank === 'none' ? this.live?.content : undefined; x = { ...x, under: u?.kind === 'verse' ? u : u?.kind === 'word' ? u.under : undefined } }
    this.live = { id: uid(), content: x, auto, at: Date.now() }; this.blank = 'none'; if (given && !auto) this.preview = { ...this.live }
    if (x.kind === 'verse') { this.shown.push({ verse: x.ref, at: Date.now() }); this.shown = this.shown.slice(-60) }
    clearTimeout(this.clearT); const s = this.d.settings().clearAfter; if (s > 0 && x.kind === 'verse') this.clearT = setTimeout(() => this.clear(), s * 1000)
    this.emit('show', x, auto); this.changed()
  }
  clear() { this.hold = ''; this.blank = 'clear'; clearTimeout(this.clearT); this.emit('cleared'); this.changed() }
  black() { this.hold = ''; this.blank = this.blank === 'black' ? (this.live ? 'none' : 'clear') : 'black'; this.changed() }
  restore() { if (this.live) { this.blank = 'none'; this.changed() } }
  /** Next or previous: page of a long verse, verse, lyric slide or slide. */
  step(dir: 1 | -1, auto = false): boolean {
    const c = (this.blank === 'none' ? this.live : this.live ?? this.preview)?.content; if (!c) return false
    const n = this.neighbour(c, dir); if (!n) return false; this.go(n, auto); return true
  }
  neighbour(c: Content, dir: 1 | -1): Content | null {
    if (c.kind === 'verse') {
      const t = this.idOf(c); if (c.pages && c.page !== undefined && c.page + dir >= 0 && c.page + dir < c.pages) return this.verse(c.ref, c.page + dir, t)
      const sh = this.d.bibles.shape(); let { book, chapter } = c.ref, v = dir > 0 ? (c.ref.end ?? c.ref.verse) + 1 : c.ref.verse - 1
      if (v < 1) { chapter--; if (chapter < 1) { book--; if (book < 0) return null; chapter = sh.chapters(book) } v = sh.verses(book, chapter) } else if (v > sh.verses(book, chapter)) { chapter++; v = 1; if (chapter > sh.chapters(book)) { book++; chapter = 1; if (book > 65) return null } }
      return this.verse({ book, chapter, verse: v }, 0, t) ?? this.neighbour({ ...c, ref: { book, chapter, verse: v }, pages: undefined }, dir)
    }
    if (c.kind === 'song') { const n = this.songContent(c.songId, c.index + dir); if (n) return n; if (dir > 0) { const sl = this.d.setlist(); const i = sl?.items.findIndex(x => x.songId === c.songId) ?? -1; const nx = i >= 0 ? sl!.items[i + 1] : undefined; if (nx) return this.songContent(nx.songId, 0) } return null }
    if (c.kind === 'word') return c.under ? (dir < 0 ? c.under : this.neighbour(c.under, 1)) : null
    if (c.kind === 'excerpt') { const n = (c.shown ?? c.items?.length ?? 0) + dir; return c.items && n >= 1 && n <= c.items.length ? { ...c, shown: n } : null }
    if (c.kind === 'slide') { const d = this.d.deck(c.deckId), s = d?.slides[c.index + dir]; return s ? { kind: 'slide', deckId: c.deckId, slideId: s.id, index: c.index + dir } : null }
    return null
  }
  idOf(c: VerseContent) { return c.want ?? this.d.bibles.index.find(b => b.abbr === c.abbr && b.name === c.translation)?.id ?? this.d.settings().translation }
  retranslate() { for (const k of ['preview', 'live'] as const) { const x = this[k]; if (x?.content.kind === 'verse') { const ref = x.content.ref, c = this.verse(ref, 0); if (!c) continue
    // The verse on screen stays as it is until the new words have come.
    if (k === 'live' && c.wait) { const id = this.d.settings().translation; this[k] = { ...x, content: { ...x.content, want: id } }; void this.d.bibles.arrive([id, this.d.settings().second], ref, 7000).then(() => { if (this.live?.id !== x.id || this.d.settings().translation !== id) return; const n = this.verse(ref, 0); if (n) { if (n.want) this.emit('standin', n.want, n.wait); this.live = { ...x, id: uid(), content: n }; this.changed() } }) }
    else this[k] = { ...x, id: uid(), content: c } } } this.changed() }
  /** Words from a service have come: the preview can use them. The screen changes only when something is shown. */
  arrived() { const p = this.preview; if (p?.content.kind === 'verse' && p.content.wait) { const c = this.verse(p.content.ref, 0, this.idOf(p.content)); if (c && !c.wait) { this.preview = { ...p, id: uid(), content: c }; this.changed() } } }
  highlight(ws: string[]) { if (this.live?.content.kind === 'verse') { this.live.content = { ...this.live.content, highlight: ws }; this.changed() } }
  enqueue(c: Content) { if (c.kind === 'verse' && this.queue.some(q => q.content.kind === 'verse' && sameRef(q.content.ref, c.ref))) return; this.queue.push({ id: uid(), content: c, at: Date.now() }); this.changed() }
  // ---- timer
  left() { const t = this.timer; return t.running && !t.paused ? (t.endsAt - Date.now()) / 1000 : t.left }
  timerDo(a: string, v?: any): void {
    const t = this.timer, now = Date.now()
    if (a === 'start') { if (v?.name) t.name = v.name; if (v?.seconds) t.total = v.seconds; t.index = v?.index ?? -1; t.running = true; t.paused = false; t.left = t.total; t.endsAt = now + t.total * 1000 }
    else if (a === 'pause' && t.running) { if (t.paused) { t.endsAt = now + t.left * 1000; t.paused = false } else { t.left = this.left(); t.paused = true } }
    else if (a === 'add') { t.left = this.left() + v; t.total = Math.max(1, t.total + v); t.endsAt = now + t.left * 1000 }
    else if (a === 'stop') { t.running = false; t.paused = false; t.left = t.total }
    else if (a === 'next') { const p = t.parts[t.index + 1]; if (p) return this.timerDo('start', { ...p, index: t.index + 1 }) ; return this.timerDo('stop') }
    else if (a === 'set') Object.assign(t, v)
    else if (a === 'say') { this.timerSay(String(v)); return }
    this.changed()
  }
  /** Reads "add 5 minutes", "take off 2 minutes", "wrap up by 12:30", "20 minutes". */
  timerSay(s: string): boolean {
    const q = s.toLowerCase().trim(); let m
    if ((m = /(add|plus|\+|more|extend|give)\D*(\d+)\s*(s(?:ec|econds?)?\b)?/.exec(q))) this.timerDo('add', +m[2] * (m[3] ? 1 : 60))
    else if ((m = /(take|remove|minus|less|cut|-)\D*(\d+)\s*(s(?:ec|econds?)?\b)?/.exec(q))) this.timerDo('add', -m[2] * (m[3] ? 1 : 60))
    else if ((m = /(?:by|until|at|end)\s*(\d{1,2})[:.](\d{2})\s*(am|pm)?/.exec(q))) { const d = new Date(); let h = +m[1]; if (m[3] === 'pm' && h < 12) h += 12; d.setHours(h, +m[2], 0, 0); if (d.getTime() < Date.now() && !m[3] && h < 12) d.setHours(h + 12); if (d.getTime() < Date.now()) return false; const sec = Math.round((d.getTime() - Date.now()) / 1000); if (this.timer.running) { this.timer.left = sec; this.timer.total = Math.max(this.timer.total, sec); this.timer.endsAt = d.getTime(); this.timer.paused = false; this.changed() } else this.timerDo('start', { seconds: sec }) }
    else if (/pause|resume|hold/.test(q)) this.timerDo('pause'); else if (/next/.test(q)) this.timerDo('next'); else if (/stop|end/.test(q)) this.timerDo('stop')
    else if ((m = /^(?:start\s+)?(\d+)(?::(\d\d))?\s*(m|min|mins|minutes?)?$/.exec(q))) this.timerDo('start', { seconds: +m[1] * 60 + +(m[2] ?? 0) })
    else return false
    return true
  }
  private ahead(item: Item | null) { const n = item ? this.neighbour(item.content, 1) : null; return { stage: true, next: n, nextSlide: n?.kind === 'slide' ? this.d.deck(n.deckId)?.slides[n.index] ?? null : null } }
  // ---- what each screen draws
  frame(o: OutputCfg, which: 'live' | 'preview' = 'live'): Frame {
    const s = this.d.settings(), themes = this.d.themes(), src = o.mirror ? this.d.outputs().find(x => x.id === o.mirror) ?? o : o, item = which === 'live' ? this.live : this.preview
    let c = which === 'live' && this.blank !== 'none' ? null : item?.content ?? null
    if (c && which === 'live') { const k = c.kind === 'word' ? 'verse' : c.kind; if (!src.show[k] || (k === 'excerpt' && s.excerptOutputs.length && !s.excerptOutputs.includes(o.id))) c = null }
    let tid = src.themeId
    if (c?.kind === 'song') { const song = this.d.song(c.songId), sl = this.d.setlist(), it = sl?.items.find(x => x.songId === (c as any).songId); tid = it?.themeId || song?.themeId || (it && sl?.themeId) || src.songThemeId || tid }
    const theme = themes.find(t => t.id === tid) ?? themes.find(t => t.id === src.themeId) ?? themes[0]; let slide: Slide | null = null, deck: Frame['deck'] = null
    if (c?.kind === 'slide') { const d = this.d.deck(c.deckId); slide = d?.slides.find(x => x.id === (c as any).slideId) ?? null; deck = d ? { w: d.w, h: d.h } : null; if (!slide) c = null }
    const t = this.timer.running && o.timer !== 'off' ? { ...this.timer, left: this.left() } : null
    const blank = which === 'live' ? this.blank : 'none', al = this.alert.on && blank !== 'black' && (!this.alert.outputs.length || this.alert.outputs.includes(o.id)) ? this.alert : null
    return { content: o.timer === 'only' && which === 'live' ? null : c, slide, deck, theme, blank, timer: t, timerOnly: o.timer === 'only', alert: which === 'live' ? al : null, standby: o.standby && s.standby.type !== 'none' && which === 'live' ? s.standby : null, key: item?.id ?? '', wordSize: s.wordSize, wordOpacity: s.wordOpacity, excerptTransparent: s.excerptTransparent, songSecondSize: s.songSecondSize, songSize: s.songSize, songSide: s.songSide, ...(o.stage ? this.ahead(item) : {}) }
  }
}
