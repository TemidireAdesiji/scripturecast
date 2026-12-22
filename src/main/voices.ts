// Speaker profiles: who is speaking, the words to favour, corrections, and the reading that teaches the app a voice.
// Sound from a reading stays in memory while the app learns and is then dropped. It is never written to disk or sent anywhere.
import { readFileSync } from 'node:fs'
import type { Bibles } from './bibles'; import type { Store } from './store'
import { uid, deep } from '../shared/util'; import { fold } from '../shared/numbers'
import { CARDS, forTest, correct, favour, learn, mend, mistakes, norm, noVoices, type Know, type Voices } from '../shared/learn'
interface Hearer { up: boolean; post(m: any): void; call<T>(f: string, a?: any, ms?: number): Promise<T> }
interface Done { pcm: Float32Array | null; heard: string; wrong: number; words: number; busy: boolean; error: boolean }
interface Session { voice: string; at: number; on: boolean; pcm: Float32Array[]; n: number; done: (Done | null)[]; finishing: boolean }
const MAX = 40 * 16000
export class VoiceBook {
  data: Voices; session: Session | null = null; readonly cards: string[]; private know?: Know; private text = ''
  constructor(private store: Store, private vocab: string, private bibles: Bibles, private speech: () => Hearer, private save: () => void, private push: () => void) {
    const d = store.read<Partial<Voices>>('voices.json', {}), z = noVoices(); this.data = { active: String(d.active ?? ''), words: Array.isArray(d.words) ? d.words : z.words, fixes: Array.isArray(d.fixes) ? d.fixes : z.fixes, list: Array.isArray(d.list) ? d.list : z.list }
    this.cards = CARDS.map(c => typeof c === 'string' ? c : bibles.verse('KJV', c[0], c[1], c[2]))
  }
  /** Ordinary words come from the word list of the matching model, which is ordered by how often words are used. Names come from the stored KJV. */
  knows(): Know {
    if (this.know) return this.know
    let common = new Set<string>(); try { common = new Set(readFileSync(this.vocab, 'utf8').split('\n').filter(w => /^[a-z]+$/.test(w)).slice(0, 9000)) } catch {}
    const up = new Map<string, number>(), low = new Set<string>(); for (const b of this.bibles.get('KJV').books) for (const c of b) for (const v of c) for (const w of v.match(/[A-Za-z]+/g) ?? []) if (/^[A-Z][a-z]{3,}$/.test(w)) up.set(w, (up.get(w) ?? 0) + 1); else { low.add(w); common.add(w.toLowerCase()) }
    const set = new Set([...up].filter(([w, n]) => n > 1 && !low.has(w.toLowerCase())).map(x => x[0].toLowerCase()))
    return this.know = { common: w => w.includes(' ') ? this.said(w) : common.has(fold(w)), name: w => /^\p{Lu}/u.test(w) && set.has(fold(w)) }
  }
  private said(k: string) { this.text ||= ' ' + this.bibles.get('KJV').books.flat(2).join(' ').toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, ' ') + ' '; return this.text.includes(' ' + k + ' ') }
  get active() { return this.data.list.find(v => v.id === this.data.active) }
  words(extra: string[] = []) { const know = this.knows(), v = this.active, made = [...(v?.fixes ?? []), ...this.data.fixes].filter(f => f.by === 'hand' && f.n > 0).map(f => f.to).filter(t => t.split(' ').some(w => /^\p{Lu}/u.test(w) || !know.common(w))); return favour([...extra, ...(v?.words ?? []), ...made, ...this.data.words]).slice(0, 500) }
  fixes() { return [...(this.active?.fixes ?? []), ...this.data.fixes] }
  mend(t: string) { return mend(t, this.fixes()) }
  changed() { this.save(); this.speech().post({ f: 'words', words: this.words() }); this.push() }
  view() { const s = this.session; return { ...this.data, session: s && { voice: s.voice, at: s.at, on: s.on, finishing: s.finishing, waiting: s.done.filter(d => d?.busy).length, done: s.done.map(d => d && { heard: d.heard, wrong: d.wrong, words: d.words, busy: d.busy, error: d.error }) } } }
  add(name: string) { const n = name.trim().slice(0, 60); if (!n) throw new Error('Write a name first.'); if (this.data.list.some(v => v.name.toLowerCase() === n.toLowerCase())) throw new Error('There is already a speaker with this name.'); const v = { id: uid(), name: n, made: Date.now(), words: [], fixes: [] }; this.data.list.push(v); this.data.active = v.id; this.changed(); return v.id }
  use(id: string) { this.data.active = this.data.list.some(v => v.id === id) ? id : ''; this.changed() }
  private get(id: string) { const v = this.data.list.find(x => x.id === id); if (!v) throw new Error('This speaker was removed.'); return v }
  rename(id: string, name: string) { if (name.trim()) this.get(id).name = name.trim().slice(0, 60); this.changed() }
  reset(id: string) { if (this.session?.voice === id) this.stop(); const v = this.get(id); v.words = []; v.fixes = []; delete v.reading; this.changed() }
  drop(id: string) { if (this.session?.voice === id) this.stop(); this.data.list = this.data.list.filter(v => v.id !== id); if (this.data.active === id) this.data.active = ''; this.changed() }
  church(l: string[]) { this.data.words = [...new Set(l.map(w => String(w).trim().slice(0, 60)).filter(Boolean))].slice(0, 300); this.changed() }
  private side(id: string) { return id ? this.get(id) : this.data }
  fixOn(id: string, i: number, on: boolean) { const f = this.side(id).fixes[i]; if (f) f.on = on; this.changed() }
  fixDrop(id: string, i: number) { this.side(id).fixes.splice(i, 1); this.changed() }
  wordDrop(id: string, w: string) { const v = this.get(id); v.words = v.words.filter(x => x !== w); this.changed() }
  /** A volunteer corrected words in the transcript. It counts for the speaker who is chosen, or for everyone if none is. */
  correct(from: string, to: string) { const s = this.active ?? this.data, r = correct(s.fixes, from, to, this.knows().common); s.fixes = r.fixes; this.changed(); return { n: r.fix.n, on: r.fix.on, now: r.now } }

  // ---- voice setup
  begin(id: string) { this.get(id); this.session = { voice: id, at: 0, on: false, pcm: [], n: 0, done: this.cards.map(() => null), finishing: false }; this.push() }
  record(i: number) { const s = this.session; if (!s || s.finishing) return; s.at = Math.max(0, Math.min(this.cards.length - 1, i)); s.pcm = []; s.n = 0; s.on = true; this.push() }
  pcm(f: Float32Array) { const s = this.session; if (!s?.on || s.n > MAX) return; s.pcm.push(f); s.n += f.length }
  /** Ends the card that is being read and listens to it. The speaker can go on to the next one meanwhile. */
  async next(more: boolean) {
    const s = this.session; if (!s?.on) return; const i = s.at, a = new Float32Array(s.n); let o = 0; for (const c of s.pcm) { a.set(c, o); o += c.length }
    s.on = false; s.pcm = []; s.n = 0; let m = 0; for (const x of a) m = Math.max(m, Math.abs(x)); const words = norm(this.cards[i]).length
    if (a.length < words * 1600 || m < 0.01) { s.done[i] = { pcm: null, heard: '', wrong: words, words, busy: false, error: true }; this.push(); return }
    const d: Done = s.done[i] = { pcm: a, heard: '', wrong: 0, words, busy: true, error: false }; if (more && i + 1 < this.cards.length) this.record(i + 1); this.push()
    try { d.heard = await this.speech().call<string>('hear', { pcm: a, words: this.words() }, 60000); d.wrong = mistakes(d.heard, this.cards[i]); d.error = d.wrong > words * .6 } catch { d.error = true } finally { d.busy = false; this.push() }
  }
  stop() { this.session = null; this.push() }
  async finish() {
    const s = this.session; if (!s || s.finishing) return null; const v = this.get(s.voice); s.on = false; s.finishing = true; this.push()
    try {
      for (let k = 0; k < 600 && s.done.some(d => d?.busy); k++) await new Promise(r => setTimeout(r, 200))
      const l = s.done.map((d, i) => ({ d, i })).filter(x => x.d?.pcm && !x.d.error && !x.d.busy); const got = l.map(x => ({ text: this.cards[x.i], heard: x.d!.heard, test: forTest(x.i) }))
      if (got.filter(c => c.test).length < 4 || got.filter(c => !c.test).length < 8) throw new Error('Too few passages were read clearly. Please read some more.')
      // corrections made by hand stay; what an earlier reading taught is learned again
      const hand = v.fixes.filter(f => f.by === 'hand'), was = deep(v), other = this.data.active; this.data.active = v.id
      try {
        v.words = []; v.fixes = hand; for (const [j, x] of l.entries()) if (was.words.length) got[j].heard = await this.speech().call<string>('hear', { pcm: x.d!.pcm, words: this.words() }, 60000)
        const r = await learn(got, this.fixes(), this.knows(), (i, w) => this.speech().call<string>('hear', { pcm: l[i].d!.pcm, words: this.words(w) }, 60000)); if (this.session !== s) throw new Error('Voice setup was stopped.')
        v.words = r.words; v.fixes = [...hand, ...r.fixes]; v.reading = r.reading
      } catch (e) { Object.assign(v, was); this.data.active = other; throw e }
      this.session = null; this.changed(); return v.reading!
    } finally { if (this.session === s) s.finishing = false; this.push() }
  }
}
