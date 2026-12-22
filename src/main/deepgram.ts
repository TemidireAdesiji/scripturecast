// Optional online speech service. Used only after the operator adds a key and agrees that sound will leave this computer.
import { EventEmitter } from 'node:events'
export class Deepgram extends EventEmitter {
  private ws: WebSocket | null = null; private hold: Buffer[] = []; private done = ''; private alive?: NodeJS.Timeout; url = 'wss://api.deepgram.com/v1/listen'
  get open() { return this.ws?.readyState === 1 }
  start(key: string, lang: string) {
    this.stop(); this.done = ''; const q = new URLSearchParams({ model: 'nova-3', language: lang, encoding: 'linear16', sample_rate: '16000', interim_results: 'true', smart_format: 'false', punctuate: 'true', endpointing: '500', mip_opt_out: 'true' })
    const ws = this.ws = new WebSocket(`${this.url}?${q}`, ['token', key]); let was = false; const t = setTimeout(() => { if (!was) ws.close() }, 6000)
    ws.onopen = () => { was = true; clearTimeout(t); this.emit('open'); for (const b of this.hold) ws.send(b as any); this.hold = [] }
    ws.onmessage = e => { try { const j = JSON.parse(String(e.data)); const x = j.channel?.alternatives?.[0]; if (j.type !== 'Results' || !x) return; if (j.is_final) { this.done = (this.done + ' ' + x.transcript).trim(); if (j.speech_final || this.done.split(' ').length > 40) { if (this.done) this.emit('text', this.done, true); this.done = '' } else if (this.done) this.emit('text', this.done, false) } else if (x.transcript) this.emit('text', (this.done + ' ' + x.transcript).trim(), false) } catch {} }
    ws.onclose = () => { clearTimeout(t); clearInterval(this.alive); if (this.ws === ws) { this.ws = null; if (this.done) this.emit('text', this.done, true); this.done = ''; this.emit('down', was) } }; ws.onerror = () => {}
    this.alive = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"KeepAlive"}') }, 5000)
  }
  pcm(f: Float32Array) { const b = Buffer.alloc(f.length * 2); for (let i = 0; i < f.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767))), i * 2); if (this.open) this.ws!.send(b as any); else if (this.ws && this.hold.length < 80) this.hold.push(b) }
  stop() { const w = this.ws; this.ws = null; clearInterval(this.alive); this.hold = []; if (w) { if (this.done) this.emit('text', this.done, true); try { if (w.readyState === 1) w.send('{"type":"CloseStream"}'); w.close() } catch {} } }
}
