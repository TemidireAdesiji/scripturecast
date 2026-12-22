// Microphone capture at 16 kHz. If the chosen microphone goes away, it moves to another one and returns when it is back.
import { cast, st, level, say } from './kit'
const CODE = `registerProcessor('cap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1600);this.n=0}process(i){const x=i[0][0];if(x)for(let k=0;k<x.length;k++){this.b[this.n++]=x[k];if(this.n===1600){this.port.postMessage(this.b.buffer,[this.b.buffer]);this.b=new Float32Array(1600);this.n=0}}return true}})`
let ctx: AudioContext | null = null, stream: MediaStream | null = null, gain: GainNode | null = null, want = false, testing = false, last = 0, dead = false, usedId = '', starting = false, state = '', loud = 0, warned = -1e9, mon = false, failed = new Set<string>()
export const mics = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications')
const report = (s: string, label = '') => { if (s === state) return; state = s; void cast.call('mic', { state: s, label }) }
async function open(id: string) {
  const s = await navigator.mediaDevices.getUserMedia({ audio: { ...(id && id !== 'default' ? { deviceId: { exact: id } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })
  stream = s; ctx = new AudioContext({ sampleRate: 16000, latencyHint: 'interactive' }); const u = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u)
  const src = ctx.createMediaStreamSource(s), n = new AudioWorkletNode(ctx, 'cap', { numberOfOutputs: 0 }); gain = ctx.createGain(); gain.gain.value = st.v.settings.gain; src.connect(gain).connect(n); if (mon) gain.connect(ctx.destination)
  n.port.onmessage = e => { last = performance.now(); const f = new Float32Array(e.data); let m = 0; for (let i = 0; i < f.length; i++) m += f[i] * f[i]; const r = Math.sqrt(m / f.length); level.set(r); if (r > .004) loud = last; if (want) cast.pcm(e.data) }
  s.getAudioTracks()[0].onended = () => { dead = true; void check() }; usedId = s.getAudioTracks()[0].getSettings().deviceId ?? id; last = loud = performance.now(); dead = false; return s.getAudioTracks()[0].label
}
function close() { stream?.getTracks().forEach(t => { t.onended = null; t.stop() }); void ctx?.close().catch(() => {}); stream = null; ctx = null; gain = null; level.set(0) }
async function begin(id: string, back = false) { if (starting) return; starting = true; try { close(); const l = await open(id); if (!want && !testing) { close(); return } const pick = st.v.settings.micId; report(back ? 'back' : pick !== 'default' && usedId !== pick ? 'switched' : 'ok', l); failed.clear() } catch { failed.add(id); close(); if (st.v.settings.autoSwitchMic) { for (const d of await mics().catch(() => [])) if (!failed.has(d.deviceId)) try { const l = await open(d.deviceId); report('switched', l); failed.clear(); return } catch { failed.add(d.deviceId); close() } } failed.clear(); report('lost') } finally { starting = false } }
export async function check() {
  if (!want && !testing || starting) return; const now = performance.now(); if (dead || !stream || now - last > 2500) { state = state === 'lost' ? 'lost' : 'gone'; dead = false; await begin(st.v.settings.micId, state === 'lost'); return }
  const p = st.v.settings.micId; if (p !== 'default' && usedId !== p && (await mics()).some(d => d.deviceId === p)) await begin(p, true)
  if (want && now - loud > 15000 && now - warned > 60000) { warned = now; say('warn', 'The microphone is very quiet. Check that it is on, or raise the input level in Settings, Microphone.') }
}
export const mic = {
  listen(on: boolean) { want = on; if (on) void begin(st.v.settings.micId); else if (!testing) { close(); state = '' } }, test(on: boolean, monitor = false) { testing = on; mon = monitor; if (on) { if (!stream) void begin(st.v.settings.micId); else if (gain && ctx) { if (monitor) gain.connect(ctx.destination); else try { gain.disconnect(ctx.destination) } catch {} } } else { if (!want) { close(); state = '' } } },
  gain(v: number) { if (gain) gain.gain.value = v }, change() { if (want || testing) { state = ''; void begin(st.v.settings.micId) } }
}
setInterval(() => void check(), 1000); navigator.mediaDevices?.addEventListener('devicechange', () => void check())
