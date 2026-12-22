// Downloads the careful listening files once, when the operator asks. Nothing about the church or its sound is sent.
import { net } from 'electron'; import { createHash } from 'node:crypto'; import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs'; import { join } from 'node:path'; import { once } from 'node:events'
export const FILES: [string, number, string][] = [
  ['tokens.txt', 9384, 'ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d'], ['joiner.int8.onnx', 1739080, '77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428'],
  ['decoder.int8.onnx', 7257753, '4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41'], ['encoder.int8.onnx', 652282309, '92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b']]
export const FROM = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/84b478d541cdbf0c296a7ab5f1e20a6f8f998114/'
const size = (p: string) => { try { return statSync(p).size } catch { return 0 } }
export const complete = (dir: string, files = FILES) => files.every(([n, s]) => size(join(dir, n)) === s)
const sum = async (p: string) => { const h = createHash('sha256'); for await (const c of createReadStream(p, { highWaterMark: 1 << 20 })) h.update(c); return h.digest('hex') }
/** Goes on from where it stopped. A file gets its real name only after its contents are checked. */
export async function getModel(dir: string, on: (pct: number) => void, stop: AbortSignal, from = FROM, files = FILES) {
  mkdirSync(dir, { recursive: true }); const total = files.reduce((a, f) => a + f[1], 0); let done = 0, shown = -1
  const have = files.reduce((a, [n]) => a + (size(join(dir, n)) || size(join(dir, n + '.part'))), 0); try { const f = statfsSync(dir); if (f.bavail * f.bsize < total - have + 3e8) throw new Error('There is not enough free disk space. About 1 GB is needed.') } catch (e) { if (/disk space/.test(String(e))) throw e }
  for (const [n, len, sha] of files) {
    const p = join(dir, n), t = p + '.part'; if (size(p) === len) { done += len; continue }
    for (let go = 0; ; go++) {
      try {
        let at = size(t); if (at > len) { rmSync(t); at = 0 }
        if (at < len) {
          const quiet = new AbortController(); let timer = setTimeout(() => quiet.abort(), 30000); const r = await net.fetch(from + n, { headers: at ? { range: `bytes=${at}-` } : {}, signal: AbortSignal.any([stop, quiet.signal]), credentials: 'omit' } as any)
          if (!r.ok || !r.body) throw new Error('The download site answered ' + r.status); if (at && r.status !== 206) at = 0
          const w = createWriteStream(t, { flags: at ? 'a' : 'w' }); let bad: unknown; w.on('error', e => { bad = e })
          try { for await (const c of r.body as any as AsyncIterable<Uint8Array>) { clearTimeout(timer); timer = setTimeout(() => quiet.abort(), 30000); if (bad) throw bad; at += c.length; if (at > len) throw new Error('The file is not the expected one'); if (!w.write(c)) await Promise.race([once(w, 'drain'), once(w, 'close')]); const pct = Math.floor((done + at) / total * 100); if (pct !== shown) on(shown = pct) } } finally { clearTimeout(timer); await new Promise<void>(ok => { if (w.closed || w.destroyed) ok(); else { w.once('close', () => ok()); w.end() } }) }
        }
        if (size(t) !== len) throw new Error('The connection was cut'); if (await sum(t) !== sha) { rmSync(t, { force: true }); throw new Error('The downloaded file was damaged') }
        renameSync(t, p); done += len; break
      } catch (e) { if (stop.aborted) throw new Error('stopped'); if (existsSync(t) && /expected/.test(String(e))) rmSync(t, { force: true }); if (go >= 4) throw e; await new Promise(r => setTimeout(r, 1000 * 2 ** go)) }
    }
  }
}
