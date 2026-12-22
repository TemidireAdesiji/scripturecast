// Reads song files from other programs. Everything becomes a draft that the operator checks before saving.
import JSZip from 'jszip'
import { readFileSync, existsSync, readdirSync, statSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { basename, extname, join } from 'node:path'; import { homedir, tmpdir } from 'node:os'
import type { Song, SongSection } from '../shared/types'
import { uid } from '../shared/util'
import { parseXml, all, one, kids, at, text, local } from './xml'
const NAMES: [RegExp, string][] = [[/^(v|verse|vers|strophe|couplet|estrofa)$/i, 'Verse'], [/^(c|chorus|refrain|coro|ref)$/i, 'Chorus'], [/^(p|pre-?chorus|pre)$/i, 'Pre-Chorus'], [/^(b|bridge|puente|pont)$/i, 'Bridge'], [/^(t|tag)$/i, 'Tag'], [/^(e|ending|outro|end)$/i, 'Ending'], [/^(i|intro)$/i, 'Intro'], [/^(o|other|misc)$/i, 'Other'], [/^(interlude|instrumental)$/i, 'Interlude']]
export function labelOf(s: string): string | null {
  const m = /^[[({]?\s*([\p{L}-]+(?:\s\p{L}+)?)\s*(\d+)?\s*(?:\(?([a-z])\)?|[x×]\s*\d+)?\s*[\])}]?\s*:?\s*$/iu.exec(s.trim()); if (!m) return null
  const w = m[1].replace(/\s+/g, '-'); for (const [r, n] of NAMES) if (r.test(w)) return m[2] ? `${n} ${m[2]}` : n
  return null
}
export const make = (title: string, sections: { label: string; lines: string[]; second?: string[] }[], o: Partial<Song> = {}): Song => {
  const used = new Map<string, number>(); let v = 0
  const secs: SongSection[] = sections.map(s => { const lines: string[] = [], breaks: number[] = []; for (const x of s.lines) { const l = x.replace(/\s+/g, ' ').trim(); if (/^(-{3}|\[---\])$/.test(l)) { if (lines.length && breaks.at(-1) !== lines.length) breaks.push(lines.length) } else if (l) lines.push(l) } const b = breaks.filter(n => n < lines.length); return { ...s, lines, breaks: b.length ? b : undefined } }).filter(s => s.lines.length).map(s => { let label = s.label || `Verse ${++v}`; const n = (used.get(label) ?? 0) + 1; used.set(label, n); if (n > 1) label += ` (${n})`; return { id: uid(), label, lines: s.lines, second: s.second, ...(s.breaks ? { breaks: s.breaks } : {}) } })
  return { id: uid(), title: title.trim() || secs[0]?.lines[0] || 'Untitled song', author: '', updated: Date.now(), ...o, sections: secs }
}
/** Lyrics as plain text, with or without section headings. */
export function fromText(t: string, name = ''): Song {
  t = t.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, ''); const lines = t.split('\n'), secs: { label: string; lines: string[] }[] = []; let cur: { label: string; lines: string[] } | null = null, title = '', author = '', ccli = '', copyright = ''
  const firstLabel = lines.findIndex(l => labelOf(l)); let start = 0
  if (firstLabel > 0 && firstLabel < 5) { const h = lines.slice(0, firstLabel).filter(x => x.trim()); title = h[0]?.trim() ?? ''; author = h[1]?.replace(/^by /i, '').trim() ?? ''; start = firstLabel }
  else { const f = lines.findIndex(x => x.trim()); if (f >= 0 && lines[f + 1]?.trim() === '' && lines.slice(f + 2).some(x => x.trim())) { title = lines[f].trim(); start = f + 1 } }
  for (const l of lines.slice(start)) {
    const s = l.trim(); let m
    if ((m = /^CCLI\s*(?:Song)?\s*(?:#|No\.?|Number)?\s*:?\s*(\d+)/i.exec(s))) { ccli ||= m[1]; cur = null; continue }
    if (/^CCLI Licen[cs]e/i.test(s)) { cur = null; continue }
    if (/^(©|\(c\)|copyright)/i.test(s)) { copyright = s; cur = null; continue }
    if (!s) { cur = null; continue }
    const lab = labelOf(s); if (lab) { cur = { label: lab, lines: [] }; secs.push(cur); continue }
    if (ccli && !author && secs.length) { author = s; continue }
    if (!cur) { cur = { label: '', lines: [] }; secs.push(cur) } cur.lines.push(s)
  }
  return make(title || name, secs, { author, ccli: ccli || undefined, copyright: copyright || undefined })
}
export function fromChordPro(t: string, name = ''): Song {
  let title = name, author = '', ccli = '', copyright = '', cur: { label: string; lines: string[] } | null = null; const secs: { label: string; lines: string[] }[] = []
  for (const raw of t.replace(/\r\n?/g, '\n').split('\n')) {
    const l = raw.trim(), d = /^\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}$/.exec(l)
    if (d) { const k = d[1].toLowerCase(), v = d[2] ?? ''; if (k === 'title' || k === 't') title = v; else if (/^(artist|composer|lyricist|subtitle|st)$/.test(k)) author ||= v; else if (k === 'copyright') copyright = v; else if (k === 'ccli') ccli = v; else if (/^(soc|start_of_chorus)$/.test(k)) secs.push(cur = { label: v || 'Chorus', lines: [] }); else if (/^(sov|start_of_verse)$/.test(k)) secs.push(cur = { label: v || '', lines: [] }); else if (/^(sob|start_of_bridge)$/.test(k)) secs.push(cur = { label: v || 'Bridge', lines: [] }); else if (/^(eo.|end_of_.*)$/.test(k)) cur = null; else if (/^(c|comment)$/.test(k) && labelOf(v)) secs.push(cur = { label: labelOf(v)!, lines: [] }); continue }
    if (l.startsWith('#')) continue; if (!l) { if (cur?.lines.length) cur = null; continue }
    const lab = labelOf(l); if (lab) { secs.push(cur = { label: lab, lines: [] }); continue }
    const s = l.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim(); if (!s) continue
    if (!cur) secs.push(cur = { label: '', lines: [] }); cur.lines.push(s)
  }
  return make(title, secs, { author, ccli: ccli || undefined, copyright: copyright || undefined })
}
export function rtf(s: string): string {
  s = s.replace(/\{\\\*[^{}]*\}/g, ''); for (let i = 0; i < 4; i++) s = s.replace(/\{\\(fonttbl|colortbl|stylesheet|info)(?:[^{}]|\{[^{}]*\})*\}/g, '')
  let uc = 1, out = '', i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '\\') { let m; const r = s.slice(i)
      if ((m = /^\\'([0-9a-f]{2})/i.exec(r))) { out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(m[1], 16)])); i += 4 }
      else if ((m = /^\\u(-?\d+) ?/.exec(r))) { let n = +m[1]; if (n < 0) n += 65536; out += String.fromCharCode(n); i += m[0].length; for (let k = 0; k < uc && i < s.length; k++) { const h = /^\\'[0-9a-f]{2}/i.exec(s.slice(i)); i += h ? 4 : /[\\{}]/.test(s[i]) ? 0 : 1 } }
      else if ((m = /^\\([a-z]+)(-?\d+)? ?/i.exec(r))) { if (/^(par|line|sbkpage|page)$/.test(m[1])) out += '\n'; else if (m[1] === 'tab') out += ' '; else if (m[1] === 'uc') uc = +(m[2] ?? 1); i += m[0].length }
      else { if (/[\\{}]/.test(s[i + 1] ?? '')) out += s[i + 1]; else if (s[i + 1] === '\n') out += '\n'; i += 2 }
    } else { if (c !== '{' && c !== '}' && c !== '\n' && c !== '\r') out += c; i++ }
  }
  return out.replace(/[ \t]+\n/g, '\n').trim()
}
const vlabel = (n: string) => { const m = /^([a-z]+)\s*(\d*)([a-z]?)$/i.exec(n.trim()); if (!m) return n; const x = NAMES.find(([r]) => r.test(m[1])); return x ? `${x[1]}${m[2] ? ' ' + m[2] : ''}${m[3] ? ' ' + m[3] : ''}` : n }
function xmlLines(n: any): string[] { let s = ''; const go = (x: any) => { for (let c = x.firstChild; c; c = c.nextSibling) { if (c.nodeType === 3 || c.nodeType === 4) s += c.nodeValue.replace(/\s+/g, ' '); else if (c.nodeType === 1) { const l = local(c); if (l === 'br') s += '\n'; else if (l !== 'chord' && l !== 'comment') go(c); else if (l === 'chord') go(c) } } }; go(n); return s.split('\n') }
export function fromXml(t: string, name = ''): Song | null {
  const d = parseXml(t), r = d.documentElement; if (!r) return null
  if (at(r, 'xmlns').includes('openlyrics') || (local(r) === 'song' && all(r, 'titles').length)) {
    const p = one(r, 'properties'), langs = [...new Set(all(r, 'verse').map(v => at(v, 'lang')).filter(Boolean))]; const main = langs[0] ?? ''
    const vs = all(r, 'verse').filter(v => !at(v, 'lang') || at(v, 'lang') === main), order = text(one(p, 'verseOrder')).trim().split(/\s+/).filter(Boolean)
    const secs = vs.map(v => { const o = langs[1] && all(r, 'verse').find(x => at(x, 'name') === at(v, 'name') && at(x, 'lang') === langs[1]); return { label: vlabel(at(v, 'name')), lines: kids(v, 'lines').flatMap(xmlLines), second: o ? kids(o, 'lines').flatMap(xmlLines).map(x => x.trim()).filter(Boolean) : undefined, key: at(v, 'name') } })
    const s = make(text(all(p, 'title')[0]) || name, secs, { author: all(p, 'author').map(text).join(', '), copyright: text(one(p, 'copyright')) || undefined, ccli: text(one(p, 'ccliNo')) || undefined, lang: main || undefined, secondLang: langs[1] })
    if (order.length) { const ks = secs.filter(x => x.lines.some(l => l.trim())); s.order = order.map(k => s.sections[ks.findIndex(x => x.key === k)]?.id).filter(Boolean) as string[] } return s
  }
  if (local(r) === 'song' && one(r, 'lyrics')) { // OpenSong
    const secs: { label: string; lines: string[]; key: string }[] = []; let cur: (typeof secs)[0] | null = null
    for (const l of text(one(r, 'lyrics')).split(/\r?\n/)) { const m = /^\[([^\]]+)\]/.exec(l); if (m) { secs.push(cur = { label: vlabel(m[1]), lines: [], key: m[1].toLowerCase() }); continue } if (/^[.;]/.test(l) || /^\s*(---|\|\|)/.test(l) || !l.trim()) continue; if (!cur) secs.push(cur = { label: '', lines: [], key: '' }); const n = /^(\d)(.*)/.exec(l); if (n && /^v$/i.test(cur.key)) { const k = 'v' + n[1]; let x = secs.find(z => z.key === k); if (!x) secs.push(x = { label: 'Verse ' + n[1], lines: [], key: k }); x.lines.push(n[2].replace(/[_|]/g, ' ')) } else cur.lines.push(l.replace(/[_|]/g, ' ').replace(/\s-\s/g, '')) }
    const s = make(text(one(r, 'title')) || name, secs, { author: text(one(r, 'author')), copyright: text(one(r, 'copyright')) || undefined, ccli: text(one(r, 'ccli')) || undefined }); const o = text(one(r, 'presentation')).trim().toLowerCase().split(/\s+/).filter(Boolean); const ks = secs.filter(x => x.lines.some(l => l.trim())); if (o.length) s.order = o.map(k => s.sections[ks.findIndex(x => x.key === k)]?.id).filter(Boolean) as string[]; return s
  }
  if (/rvpresentationdocument/i.test(local(r))) { // ProPresenter 5 and 6
    const secs = all(r, 'RVSlideGrouping').map(g => ({ label: labelOf(at(g, 'name')) ?? at(g, 'name'), lines: all(g, 'RVDisplaySlide').flatMap(sl => all(sl, 'NSString').filter(x => at(x, 'rvXMLIvarName') === 'RTFData').map(x => rtf(Buffer.from(text(x), 'base64').toString('latin1'))).concat(all(sl, 'RVTextElement').map(x => at(x, 'RTFData')).filter(Boolean).map(x => rtf(Buffer.from(x, 'base64').toString('latin1')))).flatMap(x => x.split('\n'))) }))
    return make(at(r, 'CCLISongTitle') || name, secs, { author: at(r, 'CCLIAuthor') || at(r, 'CCLIArtistCredits'), ccli: at(r, 'CCLISongNumber') || at(r, 'CCLILicenseNumber') || undefined, copyright: [at(r, 'CCLICopyrightInfo') || at(r, 'CCLICopyrightYear'), at(r, 'CCLIPublisher')].filter(Boolean).join(' ') || undefined })
  }
  return null
}
/** ProPresenter 7 files hold styled text blocks; the words are read in the order they are stored. */
export function fromPro7(b: Buffer, name: string): Song {
  const s = b.toString('latin1'), blocks: { at: number; t: string }[] = []; let i = 0
  while ((i = s.indexOf('{\\rtf', i)) >= 0) { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '\\') { j++; continue } if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break } const t = rtf(s.slice(i, j + 1)); if (t) blocks.push({ at: i, t }); i = j + 1 }
  return make(name, blocks.map(x => ({ label: '', lines: x.t.split('\n') })))
}
export function fromFreeShow(t: string, name: string): Song {
  let o = JSON.parse(t); if (Array.isArray(o)) o = o[1]; const sl = o.slides ?? {}, lay = o.layouts?.[o.settings?.activeLayout] ?? Object.values(o.layouts ?? {})[0] as any
  const seen = new Set<string>(), secs: { label: string; lines: string[] }[] = []; const ids: string[] = (lay?.slides ?? []).map((x: any) => x.id).filter((x: string) => sl[x]); const order: number[] = []
  const L = (x: any): string[] => (x.items ?? []).flatMap((it: any) => (it.lines ?? []).map((l: any) => (l.text ?? []).map((z: any) => z.value).join('')))
  const G: Record<string, string> = { verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', pre_chorus: 'Pre-Chorus', tag: 'Tag', intro: 'Intro', outro: 'Ending' }; const ix = new Map<string, number>()
  for (const id of ids.length ? ids : Object.keys(sl)) { if (!seen.has(id)) { seen.add(id); const x = sl[id]; if (x.group === null) continue; ix.set(id, secs.length); secs.push({ label: labelOf(x.group ?? '') ?? G[x.globalGroup] ?? x.group ?? '', lines: [...L(x), ...(x.children ?? []).flatMap((c: string) => L(sl[c] ?? {}))] }) } order.push(ix.get(id)!) }
  const s = make(o.meta?.title || o.name || name, secs, { author: o.meta?.author ?? '', copyright: o.meta?.copyright || undefined, ccli: o.meta?.CCLI || undefined }); if (order.length > secs.length && s.sections.length === secs.length) s.order = order.filter(x => x !== undefined).map(n => s.sections[n].id); return s
}
export function fromSongBeamer(b: Buffer, name: string): Song {
  let t = b.toString('utf8'); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(b); t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const h: Record<string, string> = {}; const body = t.split('\n').filter(l => { const m = /^#(\w+)=(.*)$/.exec(l); if (m) { h[m[1].toLowerCase()] = m[2]; return false } return true }).join('\n'), n = Math.max(1, +(h.langcount ?? 1))
  const secs = body.split(/^-{2,3}\s*$/m).map(p => p.split('\n').map(x => x.trim()).filter(Boolean)).filter(p => p.length).map(p => { const lab = labelOf(p[0]); const ls = (lab ? p.slice(1) : p).map(x => x.replace(/^#{1,2}\d?\s*/, '')); return { label: lab ?? '', lines: n > 1 ? ls.filter((_, i) => i % n === 0) : ls, second: n > 1 ? ls.filter((_, i) => i % n === 1) : undefined } })
  return make(h.title ?? name, secs, { author: h.author ?? '', copyright: h['(c)'] ?? h.rights, ccli: h.ccli })
}
export function fromUsr(t: string, name: string): Song { // SongSelect .usr
  const g = (k: string) => new RegExp('^' + k + '=(.*)$', 'mi').exec(t)?.[1]?.trim() ?? '', f = g('Fields').split('/t'), w = g('Words').split('/t')
  return make(g('Title') || name, w.map((x, i) => ({ label: labelOf(f[i] ?? '') ?? f[i] ?? '', lines: x.split('/n') })), { author: g('Author').replace(/\|/g, ', '), copyright: g('Copyright').replace(/\|/g, ', ') || undefined, ccli: /\[S A(\d+)\]/.exec(t)?.[1] })
}
export async function docxText(b: Buffer): Promise<string> { const z = await JSZip.loadAsync(b), x = await z.file('word/document.xml')?.async('string'); if (!x) throw new Error('This Word file could not be read.'); return all(parseXml(x), 'p').map(p => { let s = ''; const go = (n: any) => { for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { const l = local(c); if (l === 't') s += text(c); else if (l === 'br' || l === 'cr') s += '\n'; else if (l === 'tab') s += ' '; else if (l !== 'p') go(c) } }; go(p); return s }).join('\n') }
export async function pptxText(b: Buffer): Promise<string[]> { const z = await JSZip.loadAsync(b); const fs = Object.keys(z.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, c) => +a.match(/\d+/)![0] - +c.match(/\d+/)![0]); const out: string[] = []; for (const f of fs) out.push(all(parseXml(await z.file(f)!.async('string')), 'p').map(p => all(p, 't').map(text).join('')).join('\n')); return out }
/** Old Word files: pulls the readable text runs out of the file. */
export function docText(b: Buffer): string { const u = b.toString('utf16le'), a = b.toString('latin1'); const pick = (s: string) => (s.match(/[\p{L}\p{N}\p{P}\p{Zs}\r\n\t\u000b]{24,}/gu) ?? []).filter(x => (x.match(/[a-z ]/gi)?.length ?? 0) > x.length * .75).join('\n'); const x = pick(a), y = pick(u); return (x.length >= y.length ? x : y).replace(/\r|\u000b/g, '\n') }
type Sql = (p: string, q: string) => any[]
export const sqlite: Sql = (p, q) => { const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(p, { readOnly: true }); try { return db.prepare(q).all() } finally { db.close() } }
export function fromEasyWorship(dir: string): Song[] { // folder that holds Songs.db and SongWords.db
  const tmp = mkdtempSync(join(tmpdir(), 'ew-')); try {
    for (const f of ['Songs.db', 'SongWords.db']) copyFileSync(join(dir, f), join(tmp, f))
    const w = new Map(sqlite(join(tmp, 'SongWords.db'), 'select song_id, words from word').map(r => [String(r.song_id), r.words])); return sqlite(join(tmp, 'Songs.db'), 'select rowid as id, title, author, copyright, reference_number from song').map(r => { const s = fromText('\n\n' + rtf(String(w.get(String(r.id)) ?? '')), r.title); return { ...s, title: r.title ?? s.title, author: r.author ?? '', copyright: r.copyright || undefined, ccli: r.reference_number || undefined } }).filter(s => s.sections.length)
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}
export function fromOpenLpDb(p: string): Song[] {
  const tmp = mkdtempSync(join(tmpdir(), 'olp-')); try { copyFileSync(p, join(tmp, 's.db')); const db = join(tmp, 's.db'); const au = new Map<number, string[]>(); try { for (const r of sqlite(db, 'select s.song_id i, a.display_name n from authors_songs s join authors a on a.id = s.author_id')) au.set(r.i, [...au.get(r.i) ?? [], r.n]) } catch {}
    return sqlite(db, 'select * from songs').map(r => { const d = parseXml(r.lyrics ?? '<song/>'); const secs = all(d, 'verse').map(v => ({ label: vlabel(at(v, 'type') + at(v, 'label')), lines: text(v).replace(/\{\/?[\w#]+\}/g, '').replace(/\[---\]/g, '\n---\n').split('\n') })); return make(r.title, secs, { author: (au.get(r.id) ?? []).join(', '), copyright: r.copyright || undefined, ccli: r.ccli_number || undefined }) }).filter(s => s.sections.length)
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}
export async function importSong(path: string): Promise<Song[]> {
  const b = readFileSync(path), e = extname(path).toLowerCase(), n = basename(path, extname(path)), t = () => b.toString('utf8'); let s: Song | null = null
  if (e === '.docx') s = fromText(await docxText(b), n); else if (e === '.doc') s = fromText(docText(b), n)
  else if (e === '.pptx') { const p = await pptxText(b); s = make(n, p.map(x => ({ label: '', lines: x.split('\n') }))) }
  else if (/^\.(cho|chordpro|chopro|crd|pro)$/.test(e)) s = e === '.pro' && b.includes('{\\rtf') ? fromPro7(b, n) : fromChordPro(t(), n)
  else if (e === '.show') s = fromFreeShow(t(), n); else if (e === '.sng') s = b.subarray(0, 400).toString('latin1').includes('<?xml') ? fromXml(t(), n) : fromSongBeamer(b, n)
  else if (e === '.usr') s = fromUsr(t(), n); else if (e === '.db') return /songwords\.db|songs\.db/i.test(basename(path)) && existsSync(join(path, '..', 'SongWords.db')) ? fromEasyWorship(join(path, '..')) : fromOpenLpDb(path); else if (e === '.sqlite') return fromOpenLpDb(path)
  else if (e === '.osz' || e === '.ewsx' || e === '.zip') return fromBundle(b, e)
  else if (e === '.xml' || e === '.pro6' || e === '.pro5' || /^\s*(\uFEFF)?<\?xml/.test(t())) s = fromXml(t(), n); else s = fromText(t(), n)
  if (!s || !s.sections.length) throw new Error('No lyrics were found in ' + basename(path)); return [s]
}
async function fromBundle(b: Buffer, e: string): Promise<Song[]> {
  const z = await JSZip.loadAsync(b), out: Song[] = []
  if (e === '.ewsx') { const f = z.file(/main\.db$/i)[0]; if (!f) throw new Error('This schedule has no songs.'); const tmp = mkdtempSync(join(tmpdir(), 'ews-')); try { const p = join(tmp, 'm.db'); (await import('node:fs')).writeFileSync(p, await f.async('nodebuffer')); for (const r of sqlite(p, "select p.title title, t.rtf words from presentation p join slide s on s.presentation_id=p.rowid join element el on el.slide_id=s.rowid join resource_text t on t.resource_id=el.foreground_resource_id order by p.rowid, s.order_index")) { const o = out.find(x => x.title === r.title); const lines = rtf(String(r.words)).split('\n').filter(x => x.trim()); if (o) o.sections.push({ id: uid(), label: 'Slide ' + (o.sections.length + 1), lines }); else out.push(make(r.title, [{ label: 'Slide 1', lines }])) } } finally { rmSync(tmp, { recursive: true, force: true }) } return out }
  for (const f of Object.values(z.files)) { if (f.dir) continue
    if (/\.osj$/i.test(f.name)) { const go = (x: any) => { if (x?.serviceitem) { const h = x.serviceitem.header, d = x.serviceitem.data; if (h?.name === 'songs') { if (h.xml_version) { const s = fromXml(h.xml_version, h.title); if (s) return void out.push(s) } out.push(make(h.title, (d ?? []).map((v: any) => ({ label: vlabel(v.verseTag ?? ''), lines: String(v.raw_slide ?? '').replace(/\{\/?[\w#]+\}/g, '').split('\n') })))) } } else if (x && typeof x === 'object') Object.values(x).forEach(go) }; go(JSON.parse(await f.async('string'))) }
    else if (/\.(xml|txt|cho|show|sng|usr)$/i.test(f.name)) { const t = await f.async('string'), n = basename(f.name).replace(/\.\w+$/, ''); try { const s = /\.xml$/i.test(f.name) ? fromXml(t, n) : /\.show$/i.test(f.name) ? fromFreeShow(t, n) : /\.usr$/i.test(f.name) ? fromUsr(t, n) : /\.cho$/i.test(f.name) ? fromChordPro(t, n) : fromText(t, n); if (s?.sections.length) out.push(s) } catch {} } }
  return out
}
/** Looks in the usual folders for song libraries from other programs. Nothing is uploaded. */
export function findLibraries(home = homedir()): { app: string; path: string; count: number; files?: string[] }[] {
  const out: { app: string; path: string; count: number; files?: string[] }[] = [], ls = (d: string) => { try { return readdirSync(d) } catch { return [] } }
  const pub = process.env.PUBLIC ?? 'C:\\Users\\Public', docs = join(home, 'Documents')
  for (const root of [join(pub, 'Documents', 'Softouch', 'EasyWorship'), join(docs, 'Softouch', 'EasyWorship')]) for (const prof of ls(root)) for (const sub of [join(root, prof, 'Databases', 'Data'), join(root, prof, 'v6.1', 'Databases', 'Data'), join(root, prof, 'Databases')]) if (existsSync(join(sub, 'SongWords.db'))) try { out.push({ app: 'EasyWorship', path: join(sub, 'Songs.db'), count: sqlite(join(sub, 'Songs.db'), 'select count(*) c from song')[0].c }) } catch {}
  for (const p of [join(home, 'AppData', 'Roaming', 'openlp', 'data', 'songs', 'songs.sqlite'), join(home, 'Library', 'Application Support', 'openlp', 'Data', 'songs', 'songs.sqlite'), join(home, '.local', 'share', 'openlp', 'songs', 'songs.sqlite')]) if (existsSync(p)) try { out.push({ app: 'OpenLP', path: p, count: sqlite(p, 'select count(*) c from songs')[0].c }) } catch {}
  const scan = (app: string, dir: string, re: RegExp) => { const f: string[] = []; const go = (d: string, n: number) => { for (const x of ls(d)) { const p = join(d, x); try { if (statSync(p).isDirectory()) { if (n < 3) go(p, n + 1) } else if (re.test(x)) f.push(p) } catch {} } }; go(dir, 0); if (f.length) out.push({ app, path: dir, count: f.length, files: f }) }
  scan('ProPresenter', join(docs, 'ProPresenter', 'Libraries'), /\.pro$/i); scan('ProPresenter 6', join(docs, 'ProPresenter6'), /\.pro6$/i); scan('FreeShow', join(docs, 'FreeShow', 'Shows'), /\.show$/i)
  return out
}
/** Spelling tolerant search over title, lyrics, author, CCLI number and hymn number. */
export function searchSongs(list: Song[], q: string): Song[] {
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim(), k = n(q); if (!k) return list
  const tri = (s: string) => { const o = new Set<string>(); const p = ` ${s} `; for (let i = 0; i < p.length - 2; i++) o.add(p.slice(i, i + 3)); return o }, kt = tri(k)
  return list.map(s => { const t = n(s.title), ly = n(s.sections.map(x => x.lines.join(' ')).join(' ')); let r = 0; if (/^\d+$/.test(k) && (s.ccli === k || String(s.number) === k)) r = 100; else if (t === k) r = 90; else if (t.startsWith(k)) r = 80; else if (t.includes(k)) r = 70; else if (n(s.author).includes(k)) r = 55; else if (ly.includes(k)) r = 60; else if (k.length > 3) { const tt = tri(t); let h = 0; kt.forEach(x => { if (tt.has(x)) h++ }); const a = h / kt.size; if (a > .5) r = 45 * a; else if (k.split(' ').length > 1 && k.split(' ').every(w => ly.includes(w.slice(0, Math.max(3, w.length - 2))))) r = 30 } return [s, r] as const }).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0].title.localeCompare(b[0].title)).map(x => x[0])
}
