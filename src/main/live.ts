// What is staged, what is on screen, the queue, the timer and alerts.
import { EventEmitter } from 'node:events'
import type { Content, OutputCfg, Settings, Theme, TimerState, AlertState, Deck, Song, Ref, VerseContent, Slide, Setlist, Plan, PlanItem, Blank } from '../shared/types'
import type { Bibles } from './bibles'
import { TIMER } from '../shared/themes'
import { deep, uid, sameRef } from '../shared/util'
export interface Item { id: string; content: Content; auto?: boolean; at: number }
export interface Frame { content: Content | null; slide: Slide | null; deck: { w: number; h: number } | null; theme: Theme; blank: Blank; timer: TimerState | null; timerOnly: boolean; alert: AlertState | null; standby: Settings['standby'] | null; key: string; wordSize: number; wordOpacity: number; excerptTransparent: boolean; songSecondSize: number; songSize: number; songSide: boolean; next?: Content | null; nextSlide?: Slide | null; stage?: boolean }
export interface Deps { bibles: Bibles; settings: () => Settings; themes: () => Theme[]; deck: (id: string) => Deck | undefined; song: (id: string) => Song | undefined; setlist: () => Setlist | undefined; plan?: () => Plan | undefined; outputs: () => OutputCfg[] }
export class Live extends EventEmitter {
  preview: Item | null = null; live: Item | null = null; queue: Item[] = []; blank: Blank = 'clear'; /** The last thing shown from the service plan. */ at: { item: string; index: number } | null = null; link = false
  timer: TimerState = deep(TIMER); alert: AlertState = { text: '', on: false, size: 44, color: '#ffffff', background: '#b3261e', position: 'top', speed: 1, repeat: 0, startedAt: 0, outputs: [] }
  shown: { verse: Ref; at: number }[] = []; private clearT?: NodeJS.Timeout; private hold = ''; private holdHand = false; private ours = false; /** How long the screen waits for words from a service. */ patience = 1800
  constructor(private d: Deps) { super() }
  changed() { this.emit('change') }
  pageSize() { return this.d.settings().longVerse === 'pages' ? 330 : undefined }
  verse(ref: Ref, page = 0, id?: string): VerseContent | null { const s = this.d.settings(); return this.d.bibles.content(id ?? s.translation, ref, { second: s.second, pageSize: this.pageSize(), page }) }
  songSlides(song: Song, order?: string[]) {
    const own = this.d.settings().songLines?.[song.id], n = Math.max(1, own || this.d.settings().linesPerSlide), out: { section: string; sectionId: string; lines: string[]; second?: string[]; from: number }[] = []; let from = 0
    const by = new Map(song.sections.map(s => [s.id, s])), start = new Map<string, number>(); for (const s of song.sections) { start.set(s.id, from); from += s.lines.length }
    for (const id of order?.length ? order : song.order?.length ? song.order : song.sections.map(s => s.id)) { const s = by.get(id); if (!s) continue; const cut = !own && s.breaks?.length ? [0, ...s.breaks.filter(b => b > 0 && b < s.lines.length)] : Array.from({ length: Math.ceil(s.lines.length / n) }, (_, i) => i * n); cut.forEach((i, k) => { const e = cut[k + 1] ?? s.lines.length; out.push({ section: s.label, sectionId: s.id, lines: s.lines.slice(i, e), second: s.second?.slice(i, e), from: start.get(id)! + i }) }) }
    return out
  }
  songOrder(id: string, item?: string) { const p = item ? this.planItem(item) : undefined; return p?.kind === 'song' ? p.order : this.d.setlist()?.items.find(x => x.songId === id)?.order }
  songContent(id: string, index: number, item?: string): Content | null {
    const s = this.d.song(id); if (!s) return null; const x = this.songSlides(s, this.songOrder(id, item))[index]; if (!x) return null
    const lic = this.d.settings().ccli, notice = index === 0 ? [s.copyright, s.ccli && 'CCLI Song # ' + s.ccli, lic && !s.hymnal && 'CCLI License # ' + lic].filter(Boolean).join('  ') : ''
    return { kind: 'song', songId: id, title: s.title, section: x.section, lines: x.lines, second: x.second, index, notice: notice || undefined, ...(item ? { item } : {}) }
  }
  // ---- the service plan
  planItem(id: string) { return this.d.plan?.()?.items.find(x => x.id === id) }
  /** Everything one line of the plan shows, slide by slide. */
  planContents(p: PlanItem): Content[] {
    const item = p.id
    if (p.kind === 'song') { const s = this.d.song(p.songId); return s ? this.songSlides(s, p.order).map((_, i) => this.songContent(p.songId, i, item)!) : [] }
    if (p.kind === 'verse') { const c = this.passage(p.ref, 0, p.bible); return !c ? [] : Array.from({ length: c.pages ?? 1 }, (_, i) => ({ ...(i ? this.passage(p.ref, i, p.bible)! : c), item })) }
    if (p.kind === 'deck') return (this.d.deck(p.deckId)?.slides ?? []).map((s, index) => ({ kind: 'slide', deckId: p.deckId, slideId: s.id, index, item }))
    if (p.kind === 'count') return [{ kind: 'count', name: p.name, seconds: p.seconds, item }]
    if (p.kind === 'text') return [{ kind: 'excerpt', text: p.text, title: p.title || undefined, item }]
    return []
  }
  /** A passage of any length, in parts that fit the screen. */
  passage(ref: Ref, page: number, bible?: string) { const s = this.d.settings(), id = bible && this.d.bibles.index.some(b => b.id === bible) ? bible : s.translation; return this.d.bibles.content(id, ref, { second: s.second, pageSize: 330, page, maxVerses: 60 }) }
  private place(c: Content) { return c.kind === 'verse' ? c.page ?? 0 : c.kind === 'song' || c.kind === 'slide' ? c.index : 0 }
  planGo(item: string, index = 0, stage = false) { const p = this.planItem(item), c = p && this.planContents(p)[index]; if (!c) return false; stage ? this.stage(c) : this.go(c); return true }
  private planStep(c: Content, dir: 1 | -1): Content | null | undefined {
    const l = this.d.plan?.()?.items ?? [], i = l.findIndex(x => x.id === c.item); if (i < 0) return undefined
    const n = this.planContents(l[i])[this.place(c) + dir]; if (n) return n
    for (let k = i + dir; k >= 0 && k < l.length; k += dir) { const x = this.planContents(l[k]); if (x.length) return x[dir > 0 ? 0 : x.length - 1] } return null
  }
  planFirst(): Content | null { for (const p of this.d.plan?.()?.items ?? []) { const c = this.planContents(p)[0]; if (c) return c } return null }
  stage(c: Content) { this.preview = { id: uid(), content: c, at: Date.now() }; if (this.link) this.go(); else this.changed() }
  go(c?: Content, auto = false) {
    let x = c ?? this.preview?.content; if (!x) return
    if (auto && this.hold && this.holdHand) return
    if (x.kind === 'verse' && (x.wait || x.want)) {
      const v = x, id = this.idOf(v), n = (): VerseContent & { item?: string } => { const c = v.item ? this.passage(v.ref, v.page ?? 0, id) : this.verse(v.ref, v.page ?? 0, id); return c ? { ...c, ...(v.item ? { item: v.item } : {}) } : v }, now = n()
      if (now.wait) { const k = this.hold = uid(); this.holdHand = !auto; void this.d.bibles.arrive([id, this.d.settings().second], v.ref, this.patience).then(() => { if (this.hold !== k) return; const r = n(); if (r.want) this.emit('standin', r.want, r.wait); this.show(r, !!c, auto) }); return }
      x = now
    }
    this.show(x, !!c, auto)
  }
  private show(x: Content, given: boolean, auto: boolean) {
    this.hold = ''
    if (x.kind === 'word') { const u = this.blank === 'none' ? this.live?.content : undefined; x = { ...x, under: u?.kind === 'verse' ? u : u?.kind === 'word' ? u.under : undefined } }
    const was = this.live?.content; if (x.kind === 'count') { this.timer.index = -1; this.timerDo('start', { name: x.name, seconds: x.seconds }); this.ours = true } else if (was?.kind === 'count' && this.ours) { this.ours = false; this.timer.running = false; this.timer.paused = false; this.timer.left = this.timer.total }
    if (x.item) this.at = { item: x.item, index: this.place(x) }
    this.live = { id: uid(), content: x, auto, at: Date.now() }; this.blank = 'none'; if (given && !auto) this.preview = { ...this.live }
    if (x.kind === 'verse') { this.shown.push({ verse: x.ref, at: Date.now() }); this.shown = this.shown.slice(-60) }
    clearTimeout(this.clearT); const s = this.d.settings().clearAfter; if (s > 0 && x.kind === 'verse') this.clearT = setTimeout(() => this.clear(), s * 1000)
    this.emit('show', x, auto); this.changed()
  }
  clear() { this.hold = ''; this.blank = 'clear'; clearTimeout(this.clearT); this.emit('cleared'); this.changed() }
  black() { this.hold = ''; this.blank = this.blank === 'black' ? (this.live ? 'none' : 'clear') : 'black'; this.changed() }
  /** Takes the words away and leaves the background. */
  words() { this.hold = ''; this.blank = this.blank === 'words' ? 'none' : this.live ? 'words' : 'clear'; clearTimeout(this.clearT); this.changed() }
  /** Shows the resting picture, or the last item again. */
  logo() { this.hold = ''; this.blank = this.blank === 'logo' ? (this.live ? 'none' : 'clear') : 'logo'; clearTimeout(this.clearT); this.changed() }
  restore() { if (this.live) { this.blank = 'none'; this.changed() } }
  /** Next or previous: page of a long verse, verse, lyric slide or slide. */
  step(dir: 1 | -1, auto = false): boolean {
    const c = (this.blank === 'none' ? this.live : this.live ?? this.preview)?.content ?? (dir > 0 ? this.planFirst() : null); if (!c) return false; if (!this.live && !this.preview) { this.go(c, auto); return true }
    const n = this.neighbour(c, dir); if (!n) return false; this.go(n, auto); return true
  }
  neighbour(c: Content, dir: 1 | -1): Content | null {
    if (c.item) { const p = this.planStep(c, dir); if (p !== undefined) return p }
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
  retranslate() { for (const k of ['preview', 'live'] as const) { const x = this[k]; if (x?.content.kind === 'verse') { const ref = x.content.ref, item = x.content.item; if (item && !this.planItem(item)) delete x.content.item; if (item && (this.planItem(item) as any)?.bible) continue; const again = () => { const c = item ? this.passage(ref, 0) : this.verse(ref, 0); return c && { ...c, ...(item ? { item } : {}) } }, c = again(); if (!c) continue
    // The verse on screen stays as it is until the new words have come.
    if (k === 'live' && c.wait) { const id = this.d.settings().translation; this[k] = { ...x, content: { ...x.content, want: id } }; void this.d.bibles.arrive([id, this.d.settings().second], ref, 7000).then(() => { if (this.live?.id !== x.id || this.d.settings().translation !== id) return; const n = again(); if (n) { if (n.want) this.emit('standin', n.want, n.wait); this.live = { ...x, id: uid(), content: n }; this.changed() } }) }
    else this[k] = { ...x, id: uid(), content: c } } } this.changed() }
  /** Words from a service have come: the preview can use them. The screen changes only when something is shown. */
  arrived() { const p = this.preview; if (p?.content.kind === 'verse' && p.content.wait) { const v = p.content, c = v.item ? this.passage(v.ref, v.page ?? 0, this.idOf(v)) : this.verse(v.ref, 0, this.idOf(v)); if (c && !c.wait) { this.preview = { ...p, id: uid(), content: { ...c, ...(v.item ? { item: v.item } : {}) } }; this.changed() } } }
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
  /** A picture of something that is not on screen. */
  still(o: OutputCfg, c: Content): Frame { return this.frame(o, 'preview', { id: 'still', content: c, at: 0 }) }
  /** What the Service page draws: the next item and the view for the speaker. */
  beside(o: OutputCfg) { const c = this.live?.content ?? null, n = c ? this.neighbour(c, 1) : this.planFirst(); return { next: n ? this.still(o, n) : null, stage: { ...this.frame({ ...o, stage: true, mirror: undefined }), standby: null, next: n, nextSlide: n?.kind === 'slide' ? this.d.deck(n.deckId)?.slides[n.index] ?? null : null } } }
  frame(o: OutputCfg, which: 'live' | 'preview' = 'live', given?: Item): Frame {
    const s = this.d.settings(), themes = this.d.themes(), src = o.mirror ? this.d.outputs().find(x => x.id === o.mirror) ?? o : o, item = given ?? (which === 'live' ? this.live : this.preview)
    let c = which === 'live' && this.blank !== 'none' && this.blank !== 'words' ? null : item?.content ?? null
    if (c && which === 'live') { const k = c.kind === 'word' ? 'verse' : c.kind; if ((k !== 'count' && !src.show[k]) || (k === 'excerpt' && s.excerptOutputs.length && !s.excerptOutputs.includes(o.id))) c = null }
    let tid = src.themeId
    if (c?.kind === 'song') { const song = this.d.song(c.songId), sl = this.d.setlist(), it = sl?.items.find(x => x.songId === (c as any).songId); tid = it?.themeId || song?.themeId || (it && sl?.themeId) || src.songThemeId || tid } if (c?.item) tid = this.planItem(c.item)?.themeId || tid
    const theme = themes.find(t => t.id === tid) ?? themes.find(t => t.id === src.themeId) ?? themes[0]; let slide: Slide | null = null, deck: Frame['deck'] = null
    if (c?.kind === 'slide') { const d = this.d.deck(c.deckId); slide = d?.slides.find(x => x.id === (c as any).slideId) ?? null; deck = d ? { w: d.w, h: d.h } : null; if (!slide) c = null }
    const count = c?.kind === 'count' ? c : null; if (count) c = null
    const t = count && !(which === 'live' && this.timer.running) ? { ...this.timer, name: count.name, total: count.seconds, left: count.seconds, running: false, paused: false } : this.timer.running && (o.timer !== 'off' || count) && !given ? { ...this.timer, left: this.left() } : null
    const blank = which === 'live' ? this.blank : 'none', al = this.alert.on && blank !== 'black' && (!this.alert.outputs.length || this.alert.outputs.includes(o.id)) ? this.alert : null
    return { content: o.timer === 'only' && which === 'live' ? null : c, slide, deck, theme, blank, timer: t, timerOnly: o.timer === 'only' || !!count, alert: which === 'live' ? al : null, standby: (o.standby || blank === 'logo') && s.standby.type !== 'none' && which === 'live' && !count ? s.standby : null, key: item?.id ?? '', wordSize: s.wordSize, wordOpacity: s.wordOpacity, excerptTransparent: s.excerptTransparent, songSecondSize: s.songSecondSize, songSize: s.songSize, songSide: s.songSide, ...(o.stage ? this.ahead(item) : {}) }
  }
}
