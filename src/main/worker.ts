// Runs helpers in their own process and restarts them if they stop, so one failure never closes the app.
import { utilityProcess, type UtilityProcess } from 'electron'
import { EventEmitter } from 'node:events'
export class Worker extends EventEmitter {
  private p: UtilityProcess | null = null; private n = 0; private wait = new Map<number, [(v: any) => void, (e: any) => void, NodeJS.Timeout]>(); private fails: number[] = []; private closing = false; up = false
  constructor(private file: string, readonly name: string, private onStart: (w: Worker) => void) { super() }
  start() {
    this.closing = false
    const p = this.p = utilityProcess.fork(this.file, [], { serviceName: this.name, stdio: 'pipe', env: { ...process.env, NODE_OPTIONS: '' } })
    p.stderr?.on('data', d => { const s = String(d); if (!/dbus|gpu/i.test(s)) this.emit('log', s.slice(0, 400)) })
    p.on('spawn', () => { this.up = true; this.onStart(this) })
    p.on('message', m => { if (m?.id !== undefined && this.wait.has(m.id)) { const [ok, no, t] = this.wait.get(m.id)!; clearTimeout(t); this.wait.delete(m.id); m.e ? no(new Error(m.e)) : ok(m.r) } else this.emit('msg', m) })
    p.on('exit', code => {
      this.up = false; this.p = null; for (const [, no, t] of this.wait.values()) { clearTimeout(t); no(new Error(this.name + ' stopped')) } this.wait.clear()
      if (this.closing) return
      const now = Date.now(); this.fails = this.fails.filter(t => now - t < 60000); this.fails.push(now); const again = this.fails.length < 6
      this.emit('down', { code, again }); setTimeout(() => { if (!this.closing && !this.p) this.start() }, again ? 300 * this.fails.length : 30000)
    })
  }
  post(m: any) { try { this.p?.postMessage(m) } catch {} }
  call<T = any>(f: string, a?: any, ms = 20000): Promise<T> {
    return new Promise((ok, no) => { if (!this.p) return no(new Error(this.name + ' is not running')); const id = ++this.n; this.wait.set(id, [ok, no, setTimeout(() => { this.wait.delete(id); no(new Error(this.name + ' took too long')) }, ms)]); this.post({ id, f, a }) })
  }
  stop() { this.closing = true; this.p?.kill(); this.p = null; this.up = false }
}
