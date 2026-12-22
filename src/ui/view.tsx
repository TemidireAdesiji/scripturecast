// Draws what the audience sees. The operator monitors, thumbnails, screens, NDI and PDF export all use this one renderer.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Element, Fill, TextStyle, Theme, Content, VerseContent, Slide, TimerState, AlertState } from '../shared/types'
import type { Frame } from '../main/live'
import { clock } from '../shared/util'
export const rgba = (c: string, o = 1) => { if (o >= 1) return c; const h = c.replace('#', ''); const n = (i: number) => parseInt(h.slice(i, i + 2), 16) || 0; const a = h.length === 8 ? n(6) / 255 : 1; return `rgba(${n(0)},${n(2)},${n(4)},${a * o})` }
export function fillCss(f?: Fill): CSSProperties {
  if (!f || f.type === 'none') return {}; if (f.type === 'color') return { background: rgba(f.color, f.opacity) }
  if (f.type === 'gradient') { const s = [...f.stops].sort((a, b) => a.at - b.at).map(x => `${rgba(x.color, x.opacity)} ${x.at}%`).join(','); return { background: f.shape === 'radial' ? `radial-gradient(circle at 50% 50%,${s})` : f.shape === 'conic' ? `conic-gradient(from ${f.angle}deg,${s})` : `linear-gradient(${f.angle}deg,${s})` } }
  return {}
}
/** Moving backgrounds, drawn in code. */
function Motion({ f, still }: { f: Extract<Fill, { type: 'motion' }>; still?: boolean }) {
  const r = useRef<HTMLCanvasElement>(null), sig = JSON.stringify(f)
  useEffect(() => {
    const c = r.current!, g = c.getContext('2d')!, W = c.width = 480, H = c.height = 270, col = f.colors, sd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }; let id = 0, last = 0
    const draw = (t: number) => {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1
      if (f.style === 'dawn') { const y = H * (1.02 + .05 * Math.sin(t * .12)), q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, col[0]); q.addColorStop(.75, col[1]); q.addColorStop(1, col[2]); g.fillStyle = q; g.fillRect(0, 0, W, H); const s = g.createRadialGradient(W / 2 + 30 * Math.sin(t * .08), y, 0, W / 2, y, W * .62); s.addColorStop(0, col[2]); s.addColorStop(1, col[2] + '00'); g.globalAlpha = .75 + .15 * Math.sin(t * .3); g.fillStyle = s; g.fillRect(0, 0, W, H) }
      else if (f.style === 'ripple') { g.fillStyle = col[0]; g.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { g.globalAlpha = .28; g.fillStyle = col[1 + (i % (col.length - 1))]; g.beginPath(); const b = H * (.32 + i * .13); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, b + 16 * Math.sin(x * .012 + t * (.18 + i * .035) + i * 1.7) + 9 * Math.sin(x * .027 - t * .13 + i)); g.lineTo(W, H); g.fill() } }
      else if (f.style === 'embers') { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, col[0]); q.addColorStop(1, col[1]); g.fillStyle = q; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 46; i++) { const sp = 5 + sd(i) * 11, y = H + 10 - ((t * sp + sd(i + 50) * (H + 40)) % (H + 40)), x = sd(i + 99) * W + 14 * Math.sin(t * .35 + i), z = .5 + sd(i + 7) * 1.7; g.globalAlpha = Math.max(0, Math.min(.85, y / H)) * (.4 + .4 * Math.sin(t * 1.3 + i)); g.fillStyle = col[2]; g.beginPath(); g.arc(x, y, z, 0, 7); g.fill() } }
      else { g.fillStyle = col[0]; g.fillRect(0, 0, W, H); for (let i = 0; i < 5; i++) { const x = W * (.5 + .45 * Math.sin(t * .05 * (1 + i * .3) + i * 2.1)), y = H * (.5 + .4 * Math.cos(t * .06 * (1 + i * .2) + i)), z = 120 + 45 * Math.sin(i * 3 + t * .1), q = g.createRadialGradient(x, y, 0, x, y, z), k = col[1 + (i % (col.length - 1))]; q.addColorStop(0, k); q.addColorStop(1, k + '00'); g.globalAlpha = .6; g.fillStyle = q; g.fillRect(0, 0, W, H) } }
    }
    draw(12); if (still) return; const loop = (n: number) => { id = requestAnimationFrame(loop); if (n - last < 32) return; last = n; draw(12 + n / 1000 * f.speed) }; id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id)
  }, [sig, still])
  return <canvas ref={r} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}
export function Fill_({ f, still }: { f?: Fill; still?: boolean }) {
  const [bad, setBad] = useState(''); if (!f || f.type === 'none') return null
  if (f.type === 'motion') return <Motion f={f} still={still} />
  if (f.type === 'image' || f.type === 'video') {
    const s: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: f.fit, objectPosition: `${f.x}% ${f.y}%`, transform: f.scale !== 100 || f.blur ? `scale(${f.scale / 100 + (f.blur ? .04 : 0)})` : undefined, transformOrigin: `${f.x}% ${f.y}%`, filter: f.blur ? `blur(${f.blur}px)` : undefined, opacity: f.opacity }
    return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{f.src && bad !== f.src && (f.type === 'image' ? <img src={f.src} style={s} onError={() => setBad(f.src)} /> : <video src={f.src} style={s} autoPlay={!still} loop muted playsInline preload="auto" onError={() => setBad(f.src)} />)}<div style={{ position: 'absolute', inset: 0, background: f.overlay, opacity: f.overlayOpacity }} /></div>
  }
  return <div style={{ position: 'absolute', inset: 0, ...fillCss(f) }} />
}
export const textCss = (s: TextStyle): CSSProperties => ({ fontFamily: `"${s.font}", "Inter", system-ui, sans-serif`, fontWeight: s.weight, fontStyle: s.italic ? 'italic' : 'normal', lineHeight: s.line, letterSpacing: s.spacing, color: rgba(s.color, s.opacity), textAlign: s.align, textTransform: s.transform, textDecoration: s.decoration, textShadow: s.shadows.length ? s.shadows.map(x => `${x.x}px ${x.y}px ${x.blur}px ${x.color}`).join(',') : undefined, WebkitTextStroke: s.stroke ? `${s.stroke}px ${s.strokeColor}` : undefined, paintOrder: 'stroke fill' } as CSSProperties)
/** Largest size up to the chosen one at which the text fits its box. */
export function FitText({ s, w, h, children, k }: { s: TextStyle; w: number; h: number; children: React.ReactNode; k: string }) {
  const r = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const e = r.current; if (!e) return; let dead = false
    const fit = () => { if (dead) return; e.style.fontSize = s.size + 'px'; if (!s.fit) return; const ok = () => e.scrollHeight <= h + 2 && e.scrollWidth <= w + 2; if (ok()) return; let a = Math.min(10, s.size), b = s.size; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; e.style.fontSize = m + 'px'; ok() ? a = m : b = m } e.style.fontSize = Math.floor(a * 10) / 10 + 'px' }
    fit(); const f = `${s.italic ? 'italic ' : ''}${s.weight} 40px "${s.font}"`; if (!document.fonts.check(f)) void document.fonts.load(f).then(fit, () => {}); return () => { dead = true }
  }, [k, w, h, JSON.stringify(s)])
  return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: s.valign === 'top' ? 'flex-start' : s.valign === 'bottom' ? 'flex-end' : 'center' }}><div ref={r} className="fit" style={{ ...textCss(s), width: '100%', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' }}>{children}</div></div>
}
const qrs = new Map<string, Promise<any>>()
function Qr({ e }: { e: Element }) {
  const [q, set] = useState<{ n: number; d: number[] } | null>(null), t = e.qr || ' '; useEffect(() => { let on = true; const key = t + !!e.qrLogo; if (!qrs.has(key)) qrs.set(key, (window as any).cast.call('qr', t, '#000', !!e.qrLogo)); void qrs.get(key)!.then(x => on && set(x)).catch(() => {}); return () => { on = false } }, [t, !!e.qrLogo]); if (!q) return null
  const c = e.qrColor ?? '#000000', out: React.ReactNode[] = [], eye = (x: number, y: number) => (x < 7 && y < 7) || (x >= q.n - 7 && y < 7) || (x < 7 && y >= q.n - 7), mid = q.n / 2, lg = q.n * .13
  for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.d[y * q.n + x] && !(e.qrLogo && Math.abs(x + .5 - mid) < lg && Math.abs(y + .5 - mid) < lg)) out.push(e.qrStyle === 'dots' && !eye(x, y) ? <circle key={y * q.n + x} cx={x + .5} cy={y + .5} r={.44} /> : <rect key={y * q.n + x} x={x} y={y} width={1.02} height={1.02} />)
  return <svg viewBox={`-2 -2 ${q.n + 4} ${q.n + 4}`} style={{ width: '100%', height: '100%', background: '#fff', borderRadius: 8 }} shapeRendering={e.qrStyle === 'dots' ? 'auto' : 'crispEdges'}><g fill={c}>{out}</g>{e.qrLogo && <image href={e.qrLogo} x={mid - lg * .85} y={mid - lg * .85} width={lg * 1.7} height={lg * 1.7} />}</svg>
}
export function ElementView({ e, still, children, k }: { e: Element; still?: boolean; children?: React.ReactNode; k?: string }) {
  const fade = e.fade, mask = fade ? [fade.l || fade.r ? `linear-gradient(90deg,transparent,#000 ${fade.l}%,#000 ${100 - fade.r}%,transparent)` : '', fade.t || fade.b ? `linear-gradient(180deg,transparent,#000 ${fade.t}%,#000 ${100 - fade.b}%,transparent)` : ''].filter(Boolean).join(',') : ''
  const box: CSSProperties = { position: 'absolute', left: e.x, top: e.y, width: e.w, height: e.h, opacity: e.opacity, transform: e.rotate ? `rotate(${e.rotate}deg)` : undefined, borderRadius: e.radius?.map(r => r + 'px').join(' '), boxShadow: e.shadow ? `${e.shadow.x}px ${e.shadow.y}px ${e.shadow.blur}px ${e.shadow.color}` : undefined, maskImage: mask || undefined, maskComposite: mask ? 'intersect' : undefined, outline: undefined }
  if (e.kind === 'shape') return <div style={{ ...box, overflow: 'hidden', border: e.border ? `${e.border}px solid ${e.borderColor ?? '#000'}` : undefined }}><Fill_ f={e.fill} still={still} /></div>
  if (e.kind === 'image') return <div style={{ ...box, overflow: 'hidden' }}>{e.src && <img src={e.src} style={{ width: '100%', height: '100%', objectFit: e.fit ?? 'contain' }} />}</div>
  if (e.kind === 'qr') return <div style={box}><Qr e={e} /></div>
  const s = e.style!; return <div style={box} data-role={e.role}>{e.fill && <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 'inherit' }}><Fill_ f={e.fill} still={still} /></div>}<FitText s={s} w={e.w} h={e.h} k={k ?? (e.text ?? '') + !!e.bullets}>{children ?? (e.bullets ? <ul style={{ margin: 0, paddingLeft: '1.05em' }}>{(e.text ?? '').split('\n').map((x, i) => <li key={i} style={{ marginBottom: '.28em' }}>{x}</li>)}</ul> : e.text)}</FitText></div>
}
const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')
function Words({ t, hl, color, anim }: { t: string; hl?: Set<string>; color: string; anim?: boolean }) { let was = false; return <>{t.split(/(\s+)/).map((w, i) => /^\s*$/.test(w) ? w : (was = !!hl && (hl.has(norm(w)) || (was && norm(w).length < 3))) ? <span key={i} className="hl" style={{ color, ...(anim ? { animationDelay: i * 22 + 'ms' } : {}) }}>{w}</span> : anim ? <span key={i} className="wd" style={{ animationDelay: Math.min(i * 22, 1400) + 'ms' }}>{w}</span> : w)}</> }
const accent = (t: Theme) => t.elements.find(e => e.role === 'reference')?.style?.color ?? '#d9a441'
function contentOf(e: Element, c: Content, t: Theme, f: Frame): { node: React.ReactNode; k: string; style?: Partial<TextStyle> } | null {
  const r = e.role
  if (c.kind === 'verse') {
    if (r === 'reference') return { node: c.label + (c.net && !t.elements.some(x => x.role === 'translation') ? ` (${c.abbr}${c.second ? ' / ' + c.second.abbr : ''})` : '') + (c.pages ? `  ${(c.page ?? 0) + 1}/${c.pages}` : ''), k: c.label + c.abbr }; if (r === 'translation') return { node: c.abbr + (c.second ? ' / ' + c.second.abbr : ''), k: c.abbr }
    if (r === 'second') return c.second ? { node: c.second.text, k: c.second.text } : null
    const hl = c.highlight?.length ? new Set(c.highlight.map(norm)) : undefined, own = t.elements.some(x => x.role === 'second'), w = t.transition === 'words'
    return { k: c.text + (c.second?.text ?? '') + t.verseNumbers, node: <>{c.parts.map((p, i) => <React.Fragment key={i}>{t.verseNumbers && p.n > 0 && <sup style={{ fontSize: t.numberSize + '%', opacity: .75, marginRight: '.18em', lineHeight: 0 }}>{p.n}</sup>}<Words t={p.t} hl={hl} color={accent(t)} anim={w} />{i < c.parts.length - 1 ? ' ' : ''}</React.Fragment>)}{c.second && !own && <div style={{ fontSize: '.72em', opacity: .85, marginTop: '.6em' }}>{c.second.text}</div>}</> }
  }
  if (c.kind === 'song') {
    if (r === 'reference') return null; if (r === 'translation') return c.notice ? { node: c.notice, k: c.notice } : null; if (r === 'second') return c.second?.length ? { node: c.second.join('\n'), k: c.second.join() } : null
    const own = t.elements.some(x => x.role === 'second'), L = (l: string[], z = 1) => <div style={{ fontSize: z + 'em', flex: 1 }}>{l.map((x, i) => <div key={i}>{x || '\u00a0'}</div>)}</div>, two = !!c.second?.some(Boolean) && !own
    return { k: c.lines.join() + (c.second ?? []).join() + f.songSide + f.songSecondSize, style: { size: e.style!.size * f.songSize }, node: two ? <div style={{ display: f.songSide ? 'flex' : 'block', gap: '1em' }}>{L(c.lines)}<div style={{ height: '.35em' }} />{L(c.second!, f.songSecondSize)}</div> : L(c.lines) }
  }
  if (c.kind === 'excerpt') { if (r === 'reference') return c.title && !c.items ? { node: c.title, k: c.title } : null; if (r !== 'verse') return null; return { k: JSON.stringify([c.text, c.items, c.shown]), node: c.items ? <>{c.title && <div style={{ fontWeight: 700, marginBottom: '.5em', color: accent(t) }}>{c.title}</div>}{c.items.map((x, i) => <div key={i} style={{ marginBottom: '.32em', visibility: i < (c.shown ?? 99) ? 'visible' : 'hidden' }}>{i + 1}. {x}</div>)}</> : c.text } }
  if (c.kind === 'word') { if (c.under) return contentOf(e, c.under, t, f); if (r === 'reference') return { node: `${c.ref}   ${c.strongs}`, k: c.ref }; if (r !== 'verse') return null; return { k: c.word + c.def, node: <WordBody c={c} size={f.wordSize} color={accent(t)} /> } }
  return null
}
const WordBody = ({ c, size, color }: { c: any; size: number; color: string }) => <div style={{ fontSize: `${size / 64}em` }}><div style={{ fontSize: '1.7em', lineHeight: 1.15, fontFamily: '"Source Serif 4", "SBL Hebrew", "Times New Roman", serif' }}>{c.word}</div><div style={{ fontStyle: 'italic', opacity: .8, fontSize: '.6em' }}>{c.translit}</div><div style={{ color, marginTop: '.25em', fontWeight: 700 }}>{c.gloss}</div><div style={{ fontSize: '.46em', lineHeight: 1.4, marginTop: '.5em', fontWeight: 400 }}>{c.def.length > 260 ? c.def.slice(0, 250).replace(/\s\S*$/, '') + ' ...' : c.def}</div></div>
function Foreground({ f, still, cls, dur }: { f: Frame; still?: boolean; cls: string; dur: number }) {
  const c = f.content!, t = f.theme, st = { position: 'absolute', inset: 0, ['--d' as any]: dur + 'ms' } as CSSProperties
  if (c.kind === 'slide') return <div className={cls} style={st}>{f.slide?.elements.map(e => <ElementView key={e.id} e={e} still={still} />)}</div>
  const first = t.elements.findIndex(e => e.role), ls = t.elements.filter((e, i) => e.role || (first >= 0 && i > first))
  return <div className={cls} style={st}>{ls.map(e => { if (!e.role) return <ElementView key={e.id} e={e} still={still} />; const x = contentOf(e, c, t, f); return x && <ElementView key={e.id} e={x.style ? { ...e, style: { ...e.style!, ...x.style } } : e} still={still} k={x.k}>{x.node}</ElementView> })}
    {c.kind === 'word' && c.under && <div className="in-rise" style={{ position: 'absolute', left: t.w * .07, right: t.w * .07, bottom: t.h * .05, background: `rgba(17,22,27,${Math.max(.97, f.wordOpacity)})`, color: '#fff', borderRadius: 18, padding: '26px 40px', display: 'flex', gap: 44, alignItems: 'center', fontFamily: 'Inter', boxShadow: '0 12px 50px #0008' }}><div style={{ textAlign: 'center' }}><div style={{ fontSize: f.wordSize * 1.35, fontFamily: '"Source Serif 4","Times New Roman",serif', lineHeight: 1.2 }}>{c.word}</div><div style={{ fontStyle: 'italic', opacity: .75, fontSize: f.wordSize * .45 }}>{c.translit}</div></div><div><div style={{ fontSize: f.wordSize * .7, fontWeight: 700, color: accent(t) }}>{c.gloss}</div><div style={{ fontSize: f.wordSize * .42, lineHeight: 1.4, marginTop: 6 }}>{c.def.length > 200 ? c.def.slice(0, 190).replace(/\s\S*$/, '') + ' ...' : c.def}</div></div><div style={{ marginLeft: 'auto', whiteSpace: 'nowrap', opacity: .7, fontSize: f.wordSize * .42 }}>{c.ref}</div></div>}
  </div>
}
function Backdrop({ f, still }: { f: Frame; still?: boolean }) {
  const c = f.content!, t = f.theme; if (c.kind === 'slide') return f.slide ? <Fill_ f={f.slide.background} still={still} /> : null
  if (c.kind === 'excerpt' && c.transparent) return null; const first = t.elements.findIndex(e => e.role)
  return <><Fill_ f={t.background} still={still} />{t.elements.filter((e, i) => !e.role && (first < 0 || i < first)).map(e => <ElementView key={e.id} e={e} still={still} />)}</>
}
interface Layer { id: number; f: Frame; out: boolean; key: string }
function useLayers(f: Frame, key: string | null, dur: number, still?: boolean) {
  const n = useRef(0), [ls, set] = useState<Layer[]>([])
  const now = useMemo(() => f, [f])
  useLayoutEffect(() => { set(old => { const top = old.find(l => !l.out); if (top && top.key === key) return old.map(l => l === top ? { ...l, f: now } : l); const gone = still ? [] : old.map(l => ({ ...l, out: true })).slice(-2); return key === null ? gone : [...gone, { id: ++n.current, f: now, out: false, key }] }) }, [now, key, still])
  const outs = ls.filter(l => l.out).length; useEffect(() => { if (!outs) return; const t = setTimeout(() => set(o => o.filter(l => !l.out)), dur + 60); return () => clearTimeout(t) }, [outs, key, dur]); return ls
}
export const Timer_ = ({ t, big, w, h }: { t: TimerState; big?: boolean; w: number; h: number }) => {
  const [left, set] = useState(t.left), base = useRef({ at: performance.now(), l: t.left }); useEffect(() => { base.current = { at: performance.now(), l: t.left }; const go = () => set(t.running && !t.paused ? base.current.l - (performance.now() - base.current.at) / 1000 : base.current.l); go(); const i = setInterval(go, 200); return () => clearInterval(i) }, [t.left, t.paused, t.running])
  const over = left <= 0, warn = !over && left <= t.warnAt, col = over ? '#ff5c4d' : warn ? '#ffb52e' : t.color, txt = over && t.atZero === 'message' ? t.message : clock(over ? Math.min(left, -0.01) - .999 : left + .999)
  if (big) return <div data-timer style={{ position: 'absolute', inset: 0, background: t.transparent ? undefined : t.background, color: col, display: 'grid', placeContent: 'center', textAlign: 'center', fontFamily: `"${t.font}",Inter` }}><div style={{ fontSize: h * .05, opacity: .8, color: t.color }}>{t.name}{t.paused ? ' (paused)' : ''}</div><div style={{ fontSize: txt.length > 8 ? h * .2 : h * .38, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>{txt}</div></div>
  return <div data-timer style={{ position: 'absolute', [t.corner[0] === 't' ? 'top' : 'bottom']: h * .035, [t.corner[1] === 'l' ? 'left' : 'right']: w * .02, background: t.transparent ? undefined : t.background + 'd9', color: col, borderRadius: 12, padding: '10px 26px', fontFamily: `"${t.font}",Inter`, fontWeight: 700, fontSize: h * .055, fontVariantNumeric: 'tabular-nums', textShadow: t.transparent ? '0 2px 10px #000c' : undefined }}>{txt}</div>
}
function Banner({ a, w }: { a: AlertState; w: number }) {
  const r = useRef<HTMLSpanElement>(null), [n, setN] = useState(0), [len, setLen] = useState(600); useLayoutEffect(() => { setLen(r.current?.offsetWidth ?? 600); setN(0) }, [a.text, a.size, a.startedAt]); if (a.repeat > 0 && n >= a.repeat) return null
  const d = (w + len) / (170 * a.speed); return <div data-alert style={{ position: 'absolute', left: 0, right: 0, [a.position]: 0, height: a.size * 1.9, background: a.background, color: a.color, overflow: 'hidden', fontFamily: 'Inter', fontWeight: 600, fontSize: a.size, lineHeight: a.size * 1.9 + 'px' }}><span key={a.startedAt + a.text} ref={r} onAnimationIteration={() => setN(x => x + 1)} onAnimationEnd={() => setN(a.repeat)} style={{ position: 'absolute', whiteSpace: 'nowrap', left: 0, ['--from' as any]: w + 'px', ['--to' as any]: -len + 'px', animation: `run ${d}s linear ${a.repeat || 'infinite'}` }}>{a.text}</span></div>
}
/** Everything one screen shows, drawn at full size. */
export function Stage({ f, still, black, caption }: { f: Frame; still?: boolean; black?: boolean; caption?: string }) {
  const c = f.content, dur = still ? 0 : f.theme.transition === 'none' ? 0 : f.theme.duration, W = f.deck && c?.kind === 'slide' ? f.deck.w : f.theme.w, H = f.deck && c?.kind === 'slide' ? f.deck.h : f.theme.h
  const fk = c && f.blank !== 'words' ? f.key + (c.kind === 'slide' ? '' : f.theme.id) : null, bk = c ? (c.kind === 'slide' ? 's' + c.slideId : 't' + f.theme.id + (c.kind === 'excerpt' && c.transparent)) : null, d = c ? dur : Math.min(dur, 120), bg = useLayers(f, bk, d, still), fg = useLayers(f, fk, d, still), tr = f.theme.transition
  if (f.stage) return <Presenter f={f} />
  return <div style={{ position: 'absolute', inset: 0, background: black && !c && !f.standby ? '#000' : undefined, overflow: 'hidden' }} data-key={fk ?? ''}>
    {f.standby && <Fill_ f={f.standby} still={still} />}
    {bg.map(l => <div key={l.id} className={still ? '' : l.out ? 'out-hold' : 'in-fade'} style={{ position: 'absolute', inset: 0, ['--d' as any]: d + 'ms' }}><Backdrop f={l.f} still={still} /></div>)}
    {fg.map(l => <Foreground key={l.id} f={l.f} still={still} cls={still ? '' : l.out ? 'out-' + (tr === 'slide' ? 'slide' : 'fade') : tr === 'words' ? 'in-words' : 'in-' + tr} dur={d} />)}
    {caption && <div data-caption style={{ position: 'absolute', left: W * .1, right: W * .1, bottom: H * .03, textAlign: 'center', fontFamily: 'Inter', fontWeight: 600, fontSize: H * .034, lineHeight: 1.35, color: '#fff' }}><span style={{ background: '#000c', padding: '4px 16px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' } as CSSProperties}>{caption.split(' ').slice(-18).join(' ')}</span></div>}
    {f.timer && f.blank !== 'black' && <Timer_ t={f.timer} big={f.timerOnly || !c} w={W} h={H} />}
    {f.alert && f.alert.text && <Banner a={f.alert} w={W} />}
    {f.blank === 'black' && <div data-black style={{ position: 'absolute', inset: 0, background: '#000' }} />}
  </div>
}
const plain = (c: Content | null | undefined, s?: Slide | null): string => !c ? '' : c.kind === 'verse' ? `${c.label}\n${c.text}` : c.kind === 'song' ? c.lines.join('\n') : c.kind === 'slide' ? (s?.elements ?? []).filter(e => e.kind === 'text').map(e => e.text).join('\n') : c.kind === 'excerpt' ? c.text : c.kind === 'count' ? c.name || 'Countdown' : `${c.word}  ${c.gloss}`
function Presenter({ f }: { f: Frame }) {
  const [now, set] = useState(new Date()); useEffect(() => { const i = setInterval(() => set(new Date()), 1000); return () => clearInterval(i) }, []); const s = (size: number, o: Partial<TextStyle> = {}): TextStyle => ({ font: 'Inter', weight: 600, italic: false, size, line: 1.3, spacing: 0, color: '#fff', opacity: 1, align: 'left', valign: 'top', transform: 'none', decoration: 'none', shadows: [], stroke: 0, strokeColor: '#000', fit: true, ...o })
  const B = ({ x, y, w, h, t, z, o }: any) => <div style={{ position: 'absolute', left: x, top: y, width: w, height: h }}><FitText s={s(z, o)} w={w} h={h} k={t}>{t}</FitText></div>, notes = f.slide?.notes ?? ''
  return <div data-stage style={{ position: 'absolute', inset: 0, background: '#0b0e11' }}><B x={60} y={50} w={1100} h={40} z={28} t={f.blank === 'words' ? 'The words are hidden' : f.blank !== 'none' ? 'Screen is off' : 'On screen'} o={{ color: f.blank !== 'none' ? '#ffb52e' : '#ff6a5c' }} /><B x={60} y={100} w={1120} h={notes ? 520 : 880} z={74} t={plain(f.content, f.slide)} />{notes && <><div style={{ position: 'absolute', left: 60, top: 650, width: 1120, height: 2, background: '#333' }} /><B x={60} y={680} w={1120} h={340} z={44} t={notes} o={{ weight: 400, color: '#ffe3a8' }} /></>}<div style={{ position: 'absolute', left: 1230, top: 0, bottom: 0, width: 690, background: '#13181d' }} /><B x={1280} y={50} w={590} h={90} z={64} t={now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} />{f.timer && <div style={{ position: 'absolute', left: 1280, top: 150, width: 590, height: 240 }}><Timer_ t={{ ...f.timer, transparent: true }} big w={590} h={420} /></div>}<B x={1280} y={430} w={590} h={40} z={28} t="Next" o={{ color: '#66c2b5' }} /><B x={1280} y={480} w={590} h={540} z={46} t={plain(f.next, f.nextSlide) || 'Nothing after this'} o={{ weight: 500, color: '#c5ccd3' }} /></div>
}
/** Scales a full size drawing into whatever space is available. */
export function Scaled({ w, h, children, style, className, onClick }: { w: number; h: number; children: React.ReactNode; style?: CSSProperties; className?: string; onClick?: (e: React.MouseEvent) => void }) {
  const r = useRef<HTMLDivElement>(null), [k, set] = useState(0); useLayoutEffect(() => { const e = r.current!; const f = () => set(Math.min(e.clientWidth / w, e.clientHeight / h)); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect() }, [w, h])
  return <div ref={r} className={className} onClick={onClick} style={{ position: 'relative', overflow: 'hidden', ...style }}><div style={{ position: 'absolute', left: '50%', top: '50%', width: w, height: h, transform: `translate(-50%,-50%) scale(${k})`, visibility: k ? 'visible' : 'hidden' }}>{children}</div></div>
}
export const SAMPLE: VerseContent = { kind: 'verse', ref: { book: 18, chapter: 23, verse: 1 }, label: 'Psalm 23:1-2', text: 'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.', parts: [{ n: 1, t: 'The LORD is my shepherd; I shall not want.' }, { n: 2, t: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' }], translation: 'King James Version', abbr: 'KJV' }
export const frameFor = (t: Theme, c: Content | null = SAMPLE): Frame => ({ content: c, slide: null, deck: null, theme: t, blank: 'none', timer: null, timerOnly: false, alert: null, standby: null, key: 'x', wordSize: 64, wordOpacity: .9, excerptTransparent: false, songSecondSize: .7, songSize: 1, songSide: false })
export const ThemeThumb = React.memo(({ t, live }: { t: Theme; live?: boolean }) => <Scaled w={t.w} h={t.h} className="thumb" style={{ aspectRatio: `${t.w}/${t.h}` }}><Stage f={frameFor(t)} still={!live} /></Scaled>)
export const SlideThumb = React.memo(({ s, w, h, live }: { s: Slide; w: number; h: number; live?: boolean }) => <Scaled w={w} h={h} className="thumb" style={{ aspectRatio: `${w}/${h}` }}><Fill_ f={s.background} still={!live} />{s.elements.map(e => <ElementView key={e.id} e={e} still={!live} />)}</Scaled>)
