// Background worker: verse matching by words and by meaning. If it stops, the app restarts it and direct references keep working.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { join } from 'node:path'
import { Detector, type Ctx, type Level } from '../shared/detector'
import { Embedder } from '../shared/embedder'
import { SongFinder } from '../shared/songfollow'
import { outline } from '../shared/outline'
const port = (process as any).parentPort as { on(e: 'message', f: (m: { data: any }) => void): void; postMessage(m: any): void }
let det: Detector | null = null, emb: Embedder | null = null, songs = new SongFinder(), lang = 'en'
const load = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString()).books as string[][][]
const ids = (c: any): Ctx => ({ ref: c.ref, shown: c.shown.map((x: any) => ({ verse: det!.id(x.verse), at: x.at })) })
const cache = new Map<string, Float32Array>()
async function vec(t: string) { if (!emb) return null; let v = cache.get(t); if (!v) { v = (await emb.embed([t]))[0]; cache.set(t, v); if (cache.size > 400) cache.delete(cache.keys().next().value!) } return v }
const H: Record<string, (a: any) => any> = {
  async init(a: { data: string; models: string; wasm: string; bibles: string[]; lang: string }) {
    lang = a.lang; const L = (id: string) => load(id.startsWith('/') || /^[A-Z]:\\/.test(id) ? id : join(a.data, 'bibles', id + '.json.gz'))
    let vecs: { m: Int8Array; w: number }[] = []
    if (lang === 'en') {
      try { const m = new Int8Array(gunzipSync(readFileSync(join(a.data, 'meaning.bin.gz')))); const n = m.length / 2; vecs = [{ m: m.subarray(0, n), w: 0.65 }, { m: m.subarray(n), w: 0.35 }]; emb ??= await Embedder.load(join(a.models, 'meaning'), a.wasm, META.cls) } catch (e) { emb = null; vecs = []; port.postMessage({ note: 'meaning-off', error: String(e) }) }
    } else emb = null
    const [k, ...o] = a.bibles.map(L); det = new Detector(k, o, vecs); if (emb) await vec('warm up')
    return { meaning: !!emb }
  },
  quote: (a: { words: string[]; ctx: any; now: number; level: Level }) => det?.quote(a.words, ids(a.ctx), a.now, a.level) ?? null,
  async meaning(a: { text: string; ctx: any; now: number; level: Level }) { if (!det || !emb) return null; return det.meaning(a.text, await vec(a.text), ids(a.ctx), a.now, a.level) },
  async search(a: { q: string; by: 'keyword' | 'meaning' }) { if (!det) return []; return a.by === 'keyword' ? det.keyword(a.q, 80).map(ref => ({ ref, score: 1 })) : det.search(a.q, await vec(a.q), 40) },
  songs: (a: any) => { songs.load(a.songs); return true },
  songFind: (a: any) => songs.find(a.words),
  songFollow: (a: any) => songs.follow(a.words, a.songId, a.pos),
  outline: (a: { sentences: string[]; max?: number }) => outline(a.sentences, async t => (emb ? (await emb.embed(t)) : t.map(() => null)), a.max),
  async similar(a: { text: string; items: string[] }) { const q = await vec(a.text); if (!q || !emb) return a.items.map(() => 0); const out: number[] = []; for (const t of a.items) { const v = (await vec(t || ' '))!; let s = 0; for (let i = 0; i < 384; i++) s += v[i] * q[i]; out.push(s) } return out },
  ping: () => 'ok', crash: () => { process.exit(9) }
}
export const META = { cls: false }
port.on('message', async ({ data }) => { try { port.postMessage({ id: data.id, r: await H[data.f](data.a) }) } catch (e) { port.postMessage({ id: data.id, e: String((e as Error).stack ?? e) }) } })
