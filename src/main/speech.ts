// Background worker: turns microphone sound into words on this computer. No sound leaves the machine.
// A light model writes words at once. A larger model hears the same phrase again and corrects it, which matters most for accents.
import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { cpus, totalmem, setPriority, constants } from 'node:os'
import { join2, wordsAt, Pace, type Heard } from '../shared/polish'
const port = (process as any).parentPort as { on(e: 'message', f: (m: { data: any }) => void): void; postMessage(m: any): void }
// the screen always comes first
try { setPriority(constants.priority.PRIORITY_BELOW_NORMAL) } catch {}
const RATE = 16000, WAIT = 6000
interface Phrase { pcm: Float32Array[]; n: number; fast: Heard; careful: (Heard & { end: number }) | null; ended: number; full: boolean }
const phrase = (): Phrase => ({ pcm: [], n: 0, fast: { text: '', words: [] }, careful: null, ended: 0, full: false })
let so: any, rec: any, st: any, big: any = null, cur = phrase(), closing: Phrase[] = [], busy = false, restUntil = 0, sent = '', busyUntil = 0, gen = 0, flushing = false, pace = new Pace(), hot = '', can = false, home: string | null = null, loading: Promise<void> | null = null
function find(dir: string, re: RegExp) { const f = readdirSync(dir).find(x => re.test(x)); if (!f) throw new Error('Speech files are incomplete: ' + re); return join(dir, f) }
const parts = (dir: string) => ({ encoder: find(dir, /^encoder.*\.onnx$/), decoder: find(dir, /^decoder.*\.onnx$/), joiner: find(dir, /^joiner.*\.onnx$/) })
function start(dir: string, threads: number) {
  so ??= require('sherpa-onnx-node')
  rec = new so.OnlineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: parts(dir), tokens: join(dir, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0 },
    decodingMethod: 'greedy_search', enableEndpoint: 1, rule1MinTrailingSilence: 2.0, rule2MinTrailingSilence: 0.8, rule3MinUtteranceLength: 22 })
  st = rec.createStream(); cur = phrase(); closing = []; sent = ''; gen++
}
/** The larger model can favour chosen words, which needs its word pieces in this form. Without this it still works, only without favourites. */
function pieces(dir: string) { try { const p = join(dir, 'pieces.vocab'); if (!existsSync(p)) writeFileSync(p, readFileSync(join(dir, 'tokens.txt'), 'utf8').trimEnd().split('\n').map(l => { const i = l.lastIndexOf(' '); return [l.slice(0, i), l.slice(i + 1)] }).filter(x => x[0] !== '<blk>').map(x => x[0] + '\t-' + x[1]).join('\n') + '\n'); return p } catch { return '' } }
/** Loads the larger model without holding up the light one. It needs about 2 GB of memory, so small computers go without.
 *  Searching for chosen words costs a little accuracy in ordinary talk, so that way of listening is used only when there are words. */
const careful = (dir: string | null, favour = !!hot) => loading = load(dir, favour)
const suit = async (favour: boolean) => { if (home && !big) await loading; if (home && big && can !== favour) await careful(home, favour) }
async function load(dir: string | null, favour: boolean) {
  const g = ++gen; big = null; home = dir; pace = new Pace()
  if (!dir || !existsSync(dir)) return port.postMessage({ t: 'careful', state: 'off' })
  if (totalmem() < 7e9 || cpus().length < 4) return port.postMessage({ t: 'careful', state: 'small' })
  const v = favour ? pieces(dir) : ''
  try {
    const r = await so.OfflineRecognizer.createAsync({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: parts(dir), modelType: 'nemo_transducer', tokens: join(dir, 'tokens.txt'), numThreads: Math.max(2, Math.min(4, Math.floor(cpus().length / 2))), provider: 'cpu', debug: 0, ...(v ? { modelingUnit: 'bpe', bpeVocab: v } : {}) }, ...(v ? { decodingMethod: 'modified_beam_search', maxActivePaths: 2, hotwordsScore: 1.5 } : { decodingMethod: 'greedy_search' }) })
    if (g !== gen) return; big = r; can = !!v; port.postMessage({ t: 'careful', state: 'on' })
  } catch (e) { port.postMessage({ t: 'careful', state: 'failed', error: String((e as Error).message ?? e) }) }
}
const say = (text: string, final: boolean) => { if (final ? !text : text === sent) return; sent = final ? '' : text; port.postMessage({ t: 'text', text, final }) }
function send() {
  while (closing.length) { const p = closing[0], late = Date.now() - p.ended > WAIT; if (big && pace.level !== 'off' && !p.full && !late) return; closing.shift(); say(join2(p.fast, p.careful, p.full), true) }
  if (cur.fast.text) say(join2(cur.fast, cur.careful), false)
  if (flushing && !closing.length) { flushing = false; port.postMessage({ t: 'flushed' }) }
}
const line = (l: string[]) => l.map(w => w.replace(/\//g, ' ')).join('/'), fresh = (h = hot) => can && h ? big.createStream(h) : big.createStream()
/** Hears one recording by itself, for voice setup. Used only while no sermon is being followed. */
async function hear(a: { pcm: Float32Array; words?: string[] }) {
  const x = new Float32Array(a.pcm), h = a.words ? line(a.words) : hot; await suit(!!h)
  if (big) { const s = fresh(h); s.acceptWaveform({ sampleRate: RATE, samples: x }); const r = await big.decodeAsync(s) ?? big.getResult(s); return String(r.text ?? '').trim() }
  const s = rec.createStream(); s.acceptWaveform({ sampleRate: RATE, samples: x }); s.acceptWaveform({ sampleRate: RATE, samples: new Float32Array(12800) }); while (rec.isReady(s)) rec.decode(s); return rec.getResult(s).text.trim()
}
async function check() {
  if (!big || busy || pace.level === 'off') return
  const p = closing.find(x => !x.full) ?? cur, ending = p !== cur, secs = p.n / RATE
  if (!p.fast.text || (!ending && (pace.level !== 'live' || Date.now() < restUntil || secs - (p.careful?.end ?? 0) < 0.6))) return
  busy = true; const t0 = Date.now(), g = gen, all = new Float32Array(p.n); let o = 0; for (const c of p.pcm) { all.set(c, o); o += c.length }
  try {
    const s = fresh(); s.acceptWaveform({ sampleRate: RATE, samples: all }); const x = await big.decodeAsync(s), r = x ?? big.getResult(s); if (g !== gen) return
    p.careful = { text: String(r.text ?? '').trim(), words: wordsAt(r.tokens, r.timestamps), end: secs }; if (ending) p.full = true
    const took = Date.now() - t0, was = pace.level; pace.note(took, secs, ending && Date.now() - p.ended > WAIT); if (pace.level !== was) port.postMessage({ t: 'pace', level: pace.level, took, secs }); restUntil = Date.now() + took * 0.5; send()
  } catch (e) { big = null; port.postMessage({ t: 'careful', state: 'failed', error: String((e as Error).message ?? e) }); send() } finally { busy = false; if (closing.some(x => !x.full)) void check() }
}
function pump(final = false) {
  while (rec.isReady(st)) rec.decode(st)
  const r = rec.getResult(st), t = r.text.trim(), end = final || rec.isEndpoint(st); if (t !== cur.fast.text) cur.fast = { text: t, words: wordsAt(r.tokens, r.timestamps) }
  if (end) { if (t) { cur.ended = Date.now(); const w = cur.fast.words, l = w.length ? w[w.length - 1][1] : 0; if (cur.careful && cur.careful.end > l + 1) cur.full = true; closing.push(cur) } cur = phrase(); rec.reset(st) }
  send(); void check()
}
port.on('message', ({ data }) => {
  if (data.f === 'hear') { hear(data.a).then(r => port.postMessage({ id: data.id, r }), e => port.postMessage({ id: data.id, e: String((e as Error).message ?? e) })); return }
  try {
    if (data.f === 'init') { hot = line(data.words ?? []); start(data.dir, data.threads ?? 1); port.postMessage({ t: 'ready' }); void careful(data.careful) }
    else if (data.f === 'words') { hot = line(data.words); void suit(!!hot) }
    else if (data.f === 'careful') void careful(data.dir)
    else if (data.f === 'pcm' && rec) {
      const s = new Float32Array(data.pcm.buffer ?? data.pcm); st.acceptWaveform({ sampleRate: RATE, samples: s }); cur.pcm.push(s); cur.n += s.length
      const t0 = Date.now(); pump(); const took = Date.now() - t0; if (took > s.length / 16 * 3 && Date.now() > busyUntil) { busyUntil = Date.now() + 15000; port.postMessage({ t: 'slow', took }) }
    } else if (data.f === 'flush' && rec) { const z = new Float32Array(8000); st.acceptWaveform({ sampleRate: RATE, samples: z }); flushing = true; pump(true); if (closing.length) setTimeout(send, WAIT + 50) }
    else if (data.f === 'crash') process.exit(9)
  } catch (e) { port.postMessage({ t: 'error', error: String((e as Error).message ?? e) }) }
})
