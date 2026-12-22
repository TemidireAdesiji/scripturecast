// Small JSON files, written safely: a crash or power cut never leaves a half written file.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, copyFileSync, readdirSync, unlinkSync, openSync, fsyncSync, closeSync, writeSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
export class Store {
  constructor(readonly root: string) { mkdirSync(root, { recursive: true }) }
  path(p: string) { return join(this.root, p) }
  read<T>(name: string, fallback: T): T {
    for (const p of [this.path(name), this.path(name + '.bak')]) { try { return JSON.parse(readFileSync(p, 'utf8')) } catch {} }
    // newest healthy daily backup
    const dir = this.path('backups')
    if (existsSync(dir)) for (const d of readdirSync(dir).sort().reverse()) { try { return JSON.parse(readFileSync(join(dir, d, name.replace(/[\\/]/g, '_')), 'utf8')) } catch {} }
    return fallback
  }
  write(name: string, data: unknown) {
    const p = this.path(name); mkdirSync(dirname(p), { recursive: true })
    const s = JSON.stringify(data), t = p + '.tmp', fd = openSync(t, 'w')
    try { writeSync(fd, s); fsyncSync(fd) } finally { closeSync(fd) }
    if (existsSync(p)) { try { JSON.parse(readFileSync(p, 'utf8')); copyFileSync(p, p + '.bak') } catch {} }
    renameSync(t, p)
  }
  remove(name: string) { for (const x of ['', '.bak']) rmSync(this.path(name + x), { force: true }) }
  list(dir: string) { try { return readdirSync(this.path(dir)).filter(f => f.endsWith('.json')) } catch { return [] } }
  /** One copy a day of each main file, kept for 14 days. */
  backup(names: string[]) {
    const day = new Date().toISOString().slice(0, 10), dir = this.path(join('backups', day))
    if (existsSync(dir)) return
    mkdirSync(dir, { recursive: true })
    for (const n of names) try { const s = readFileSync(this.path(n), 'utf8'); JSON.parse(s); writeFileSync(join(dir, n.replace(/[\\/]/g, '_')), s) } catch {}
    const all = readdirSync(this.path('backups')).sort(); for (const d of all.slice(0, -14)) { for (const f of readdirSync(this.path(join('backups', d)))) unlinkSync(this.path(join('backups', d, f))); rmSync(this.path(join('backups', d)), { recursive: true, force: true }) }
  }
}
