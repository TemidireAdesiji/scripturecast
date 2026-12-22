// Audience screens. Each follows its own projector by identity, waits if it is unplugged and returns when it is back.
import { BrowserWindow, screen, type Display } from 'electron'
import type { OutputCfg } from '../shared/types'
import type { Worker } from './worker'
export interface Disp { id: number; label: string; bounds: { x: number; y: number; width: number; height: number }; primary: boolean; key: string }
export const describe = (d: Display, primary: number): Disp => ({ id: d.id, label: d.label || `Display ${d.size.width} x ${d.size.height}`, bounds: d.bounds, primary: d.id === primary, key: `${d.label || 'display'}|${Math.round(d.size.width * d.scaleFactor)}x${Math.round(d.size.height * d.scaleFactor)}` })
/** Which display should an output use right now? Never the operator's own screen. */
export function place(o: OutputCfg, list: Disp[], taken: number[] = []): Disp | null {
  const ext = list.filter(d => !d.primary && !taken.includes(d.id))
  return ext.find(d => d.id === o.displayId) ?? ext.find(d => d.key === o.displayKey) ?? (o.displayId === undefined && !o.displayKey ? ext[0] ?? null : null)
}
/** Without displays that only repeat the operator's own screen: an audience screen there would cover the operator's window. */
export const apart = (l: Disp[]) => { const m = l.find(d => d.primary); return l.filter(d => d.primary || !m || d.bounds.x !== m.bounds.x || d.bounds.y !== m.bounds.y) }
export type Status = 'off' | 'live' | 'waiting' | 'error'
export class Outputs {
  private wins = new Map<number, BrowserWindow>(); status = new Map<number, { state: Status; note: string; receivers?: number }>(); cfg: OutputCfg[] = []; fake: Disp[] | null = null; private busy = new Set<number>()
  constructor(private page: string, private preload: string, private ndi: Worker, private app: string, private say: (kind: 'info' | 'warn', m: string) => void, private changed: () => void) {
    ndi.on('msg', m => {
      if (m.t === 'started') this.set(m.id, 'live', `Sending as "${m.name}"`)
      if (m.t === 'status') { for (const x of m.list) { const s = this.status.get(x.id); if (s && s.receivers !== x.receivers) { s.receivers = x.receivers; this.changed() } } }
      if (m.t === 'error' && m.id) { const t = m.error === 'NDI_MISSING' ? 'NDI Runtime is not installed on this computer. Install it free from ndi.video/tools, then turn this output on again.' : m.error === 'NDI_START' ? 'NDI could not start. On Windows, allow the app through the firewall and try again.' : m.error === 'NDI_CPU' ? 'This computer is too old for NDI.' : 'NDI stopped: ' + m.error; if (this.status.get(m.id)?.note !== t) this.say('warn', t); this.set(m.id, 'error', t); this.close(m.id) }
    })
    ndi.on('down', () => { for (const o of this.cfg) if (o.enabled && o.type === 'ndi') this.set(o.id, 'waiting', 'NDI is restarting') })
    setInterval(() => { if (this.cfg.some(o => o.enabled && o.type === 'ndi')) ndi.post({ f: 'status' }) }, 3000).unref()
  }
  displays(): Disp[] { if (this.fake) return apart(this.fake); const p = screen.getPrimaryDisplay().id; return apart(screen.getAllDisplays().map(d => describe(d, p))) }
  watch() { screen.on('display-added', () => this.apply(this.cfg)); screen.on('display-removed', () => this.apply(this.cfg)); screen.on('display-metrics-changed', () => this.apply(this.cfg)) }
  private set(id: number, state: Status, note = '') { const s = this.status.get(id); if (s?.state === state && s.note === note) return; this.status.set(id, { state, note, receivers: s?.receivers }); this.changed() }
  window(id: number) { return this.wins.get(id) }
  private close(id: number) { const w = this.wins.get(id); this.wins.delete(id); if (w && !w.isDestroyed()) w.destroy() }
  private make(o: OutputCfg, off: boolean) {
    const w = new BrowserWindow({ show: false, frame: false, skipTaskbar: !off, focusable: o.type === 'window', backgroundColor: off || o.type === 'ndi' ? '#00000000' : '#000000', transparent: off, title: `${this.app} ${o.name}`, fullscreenable: true, hasShadow: false, enableLargerThanScreen: true, resizable: o.type === 'window', width: off ? o.ndi.w : 960, height: off ? o.ndi.h : 540, useContentSize: true,
      webPreferences: { preload: this.preload, offscreen: off, backgroundThrottling: false, contextIsolation: true, sandbox: true } })
    w.webContents.on('render-process-gone', () => { if (this.wins.get(o.id) === w) { this.close(o.id); this.set(o.id, 'waiting', 'Restarting'); setTimeout(() => this.apply(this.cfg), 250) } })
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault())
    w.on('closed', () => { if (this.wins.get(o.id) === w) { this.wins.delete(o.id); if (o.type === 'window') { const c = this.cfg.find(x => x.id === o.id); if (c) c.enabled = false; this.set(o.id, 'off') } } })
    void w.loadURL(this.page + '?output=' + o.id); this.wins.set(o.id, w); return w
  }
  private sig = new Map<number, string>()
  apply(cfg: OutputCfg[]) {
    this.cfg = cfg; const list = this.displays(), taken: number[] = []
    for (const id of [...this.wins.keys()]) if (!cfg.some(o => o.id === id)) { this.close(id); this.ndi.post({ f: 'stop', id }) }
    for (const o of cfg) {
      const sig = o.type + (o.type === 'ndi' ? JSON.stringify(o.ndi) + o.name : ''), changed = this.sig.get(o.id) !== sig
      if (!o.enabled || changed) { if (this.wins.has(o.id)) this.close(o.id); this.ndi.post({ f: 'stop', id: o.id }) }
      this.sig.set(o.id, sig)
      if (!o.enabled) { this.set(o.id, 'off'); continue }
      if (o.type === 'screen') {
        const d = place(o, list, taken), was = this.status.get(o.id)?.state
        if (!d) { this.close(o.id); if (was === 'live') this.say('warn', `${o.name}: the display was disconnected. It will come back by itself when it is plugged in again.`); this.set(o.id, 'waiting', list.length < 2 ? 'No second display is connected' : 'Waiting for its display'); continue }
        taken.push(d.id); o.displayId = d.id; o.displayKey = d.key
        const w = this.wins.get(o.id) ?? this.make(o, false); w.setBounds(d.bounds); w.setAlwaysOnTop(true, 'screen-saver'); if (process.platform === 'darwin') { w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }) } 
        const show = () => { if (w.isDestroyed()) return; w.showInactive(); w.setBounds(d.bounds); if (process.platform === 'win32') w.setFullScreen(true) }
        if (w.webContents.isLoading()) w.webContents.once('did-finish-load', show); else show()
        if (was === 'waiting') this.say('info', `${o.name} is back on ${d.label}.`)
        this.set(o.id, 'live', d.label)
      } else if (o.type === 'window') { if (!this.wins.has(o.id)) { const w = this.make(o, false); w.once('ready-to-show', () => w.show()) } this.set(o.id, 'live', 'In a window') }
      else if (!this.wins.has(o.id)) {
        const w = this.make(o, true); w.webContents.setFrameRate(o.ndi.fps)
        this.ndi.post({ f: 'start', id: o.id, name: `${this.app} ${o.name}`, fps: o.ndi.fps, alpha: o.ndi.alpha }); this.set(o.id, 'waiting', 'Starting NDI')
        w.webContents.on('paint', (_e, _r, img) => { const s = img.getSize(); if (!s.width) return; let i = img; if (s.width !== o.ndi.w || s.height !== o.ndi.h) i = img.resize({ width: o.ndi.w, height: o.ndi.h, quality: 'good' }); const b = i.toBitmap(); this.ndi.post({ f: 'frame', id: o.id, w: o.ndi.w, h: o.ndi.h, buf: b }) })
      }
    }
    this.changed()
  }
  restartNdi() { for (const o of this.cfg) if (o.enabled && o.type === 'ndi') { this.close(o.id); this.sig.delete(o.id) } this.apply(this.cfg) }
  send(id: number, ch: string, d: any) { const w = this.wins.get(id); if (w && !w.isDestroyed() && !w.webContents.isDestroyed()) w.webContents.send(ch, d) }
  identify() { for (const d of this.displays()) { const w = new BrowserWindow({ x: d.bounds.x + 40, y: d.bounds.y + 40, width: 420, height: 200, frame: false, alwaysOnTop: true, focusable: false, skipTaskbar: true, backgroundColor: '#14191e' }); void w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="margin:0;font:600 34px system-ui;color:#fff;display:grid;place-items:center;height:100vh;text-align:center">${d.label.replace(/[<&]/g, '')}<br><small style="font-weight:400;font-size:18px">${d.primary ? 'Operator screen' : 'Audience screen'}</small></body>`)); setTimeout(() => { if (!w.isDestroyed()) w.destroy() }, 3500) } }
  closeAll() { for (const id of [...this.wins.keys()]) this.close(id) }
}
