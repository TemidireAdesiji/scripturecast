// Turns a sentence into a meaning vector, fully on this computer (WebAssembly, no graphics card needed).
import * as ort from 'onnxruntime-web'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { WordPiece } from './wordpiece'
export class Embedder {
  private constructor(private s: ort.InferenceSession, private tk: WordPiece, private cls: boolean) {}
  static async load(dir: string, wasmDir: string, cls = false) {
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false
    ort.env.wasm.wasmPaths = pathToFileURL(wasmDir).href + '/'
    ort.env.wasm.wasmBinary = readFileSync(join(wasmDir, 'ort-wasm-simd-threaded.wasm'))
    ort.env.logLevel = 'error'
    const s = await ort.InferenceSession.create(new Uint8Array(readFileSync(join(dir, 'model_quantized.onnx'))), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
    return new Embedder(s, new WordPiece(readFileSync(join(dir, 'vocab.txt'), 'utf8')), cls)
  }
  async embed(texts: string[]): Promise<Float32Array[]> {
    const ids = texts.map(t => this.tk.encode(t)), n = Math.max(...ids.map(x => x.length)), B = ids.length
    const a = new BigInt64Array(B * n), m = new BigInt64Array(B * n)
    ids.forEach((x, i) => x.forEach((v, j) => { a[i * n + j] = BigInt(v); m[i * n + j] = 1n }))
    const r = await this.s.run({ input_ids: new ort.Tensor('int64', a, [B, n]), attention_mask: new ort.Tensor('int64', m, [B, n]), token_type_ids: new ort.Tensor('int64', new BigInt64Array(B * n), [B, n]) })
    const o = r[Object.keys(r)[0]], d = o.data as Float32Array, D = o.dims[2] as number
    return ids.map((x, i) => {
      const v = new Float32Array(D), L = this.cls ? 1 : x.length
      for (let j = 0; j < L; j++) for (let k = 0; k < D; k++) v[k] += d[(i * n + j) * D + k]
      let s = 0; for (let k = 0; k < D; k++) s += v[k] * v[k]; s = Math.sqrt(s) || 1
      for (let k = 0; k < D; k++) v[k] /= s
      return v
    })
  }
}
