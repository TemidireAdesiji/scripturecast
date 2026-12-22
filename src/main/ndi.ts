// Background worker: sends pictures to the network with the NDI Runtime installed on this computer.
// Function and structure layouts follow the MIT licensed NDI headers. The runtime itself is not bundled.
import { existsSync } from 'node:fs'; import { join } from 'node:path'
const port = (process as any).parentPort as { on(e: 'message', f: (m: { data: any }) => void): void; postMessage(m: any): void }
let koffi: any, api: any = null, Frame: any
export function candidates(): string[] {
  const e = process.env, d = [e.NDI_RUNTIME_DIR_V6, e.NDI_RUNTIME_DIR_V5, e.NDILIB_REDIST_FOLDER].filter(Boolean) as string[]
  if (process.platform === 'win32') return [...d, 'C:\\Program Files\\NDI\\NDI 6 Runtime\\v6', 'C:\\Program Files\\NDI\\NDI 5 Runtime\\v5'].map(x => join(x, 'Processing.NDI.Lib.x64.dll'))
  if (process.platform === 'darwin') return [...d, '/usr/local/lib', '/Library/NDI SDK for Apple/lib/macOS', '/opt/homebrew/lib'].flatMap(x => [join(x, 'libndi.dylib'), join(x, 'libndi.6.dylib'), join(x, 'libndi.5.dylib')])
  return [...d, '/usr/lib', '/usr/local/lib', '/usr/lib/x86_64-linux-gnu'].flatMap(x => ['libndi.so.6', 'libndi.so.5', 'libndi.so'].map(f => join(x, f)))
}
function load() {
  if (api) return; const p = candidates().find(existsSync); if (!p) throw new Error('NDI_MISSING')
  koffi = require('koffi'); const lib = koffi.load(p)
  const Create = koffi.struct('NDIlib_send_create_t', { p_ndi_name: 'const char *', p_groups: 'const char *', clock_video: 'bool', clock_audio: 'bool' })
  Frame = koffi.struct('NDIlib_video_frame_v2_t', { xres: 'int', yres: 'int', FourCC: 'int', frame_rate_N: 'int', frame_rate_D: 'int', picture_aspect_ratio: 'float', frame_format_type: 'int', timecode: 'int64', p_data: 'void *', line_stride_in_bytes: 'int', p_metadata: 'const char *', timestamp: 'int64' })
  api = { init: lib.func('bool NDIlib_initialize()'), create: lib.func('NDIlib_send_create', 'void *', [koffi.pointer(Create)]), destroy: lib.func('void NDIlib_send_destroy(void *)'), send: lib.func('NDIlib_send_send_video_v2', 'void', ['void *', koffi.pointer(Frame)]), count: lib.func('int NDIlib_send_get_no_connections(void *, uint32_t)'), path: p }
  if (!api.init()) { api = null; throw new Error('NDI_CPU') }
}
const four = (s: string) => s.charCodeAt(0) | (s.charCodeAt(1) << 8) | (s.charCodeAt(2) << 16) | (s.charCodeAt(3) << 24)
const senders = new Map<number, { h: any; frame: Buffer | null; w: number; ht: number; fps: number; alpha: boolean; timer: NodeJS.Timeout; sent: number; watch: number }>()
const TC = 9223372036854775807n
function push(id: number) {
  const s = senders.get(id); if (!s?.frame) return
  api.send(s.h, { xres: s.w, yres: s.ht, FourCC: four(s.alpha ? 'BGRA' : 'BGRX'), frame_rate_N: s.fps * 1000, frame_rate_D: 1000, picture_aspect_ratio: 0, frame_format_type: 1, timecode: TC, p_data: s.frame, line_stride_in_bytes: s.w * 4, p_metadata: null, timestamp: 0 }); s.sent++
}
function stop(id: number) { const s = senders.get(id); if (!s) return; clearInterval(s.timer); senders.delete(id); api.destroy(s.h) }
port.on('message', ({ data }) => {
  try {
    if (data.f === 'start') { load(); stop(data.id); const h = api.create({ p_ndi_name: data.name, p_groups: null, clock_video: false, clock_audio: false }); if (!h) throw new Error('NDI_START')
      senders.set(data.id, { h, frame: null, w: 0, ht: 0, fps: data.fps, alpha: data.alpha, sent: 0, watch: 0, timer: setInterval(() => push(data.id), 1000 / data.fps) }); port.postMessage({ t: 'started', id: data.id, name: data.name }) }
    else if (data.f === 'frame') { const s = senders.get(data.id); if (s) { s.frame = Buffer.from(data.buf.buffer, data.buf.byteOffset, data.buf.byteLength); s.w = data.w; s.ht = data.h } }
    else if (data.f === 'stop') { stop(data.id); port.postMessage({ t: 'stopped', id: data.id }) }
    else if (data.f === 'status') port.postMessage({ t: 'status', list: [...senders].map(([id, s]) => ({ id, sent: s.sent, receivers: api.count(s.h, 0) })) })
    else if (data.f === 'probe') { load(); port.postMessage({ t: 'probe', ok: true, path: api.path }) }
    else if (data.f === 'crash') process.exit(9)
  } catch (e) { port.postMessage({ t: 'error', id: data.id, error: String((e as Error).message ?? e) }) }
})
