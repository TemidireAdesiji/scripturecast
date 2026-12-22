import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { splitVerses, ESV } from '../src/main/net-bibles'; import { Bibles } from '../src/main/bibles'; import type { NetBible } from '../src/shared/types'
const NIV: NetBible = { id: 'net_x', service: 'apibible', remote: 'x-01', abbr: 'NIV', name: 'New International Version', lang: 'en', notice: 'c' }, J = (chapter: number, verse: number, end?: number) => ({ book: 42, chapter, verse, end })
const setup = async (f: (url: string, key: string) => { code?: number; body?: any; wait?: number }) => {
  const seen: string[] = [], srv = createServer((q, r) => { seen.push(q.url!); const a = f(decodeURIComponent(q.url!), String(q.headers['api-key'] ?? q.headers.authorization)); setTimeout(() => { r.statusCode = a.code ?? 200; r.end(JSON.stringify(a.body ?? {})) }, a.wait ?? 0) }); await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  const b = new Bibles('resources/data/bibles', mkdtempSync(join(tmpdir(), 'net-')), () => 'k1'), u = `http://127.0.0.1:${(srv.address() as any).port}`; b.net.urls = { esv: u, apibible: u }; b.setNet([NIV, ESV]); return { b, seen, end: () => { srv.closeAllConnections(); srv.close() } }
}
const range = (u: string) => { const m = /\/(\w+)\.(\d+)\.(\d+)(?:-\w+\.\d+\.(\d+))?\?/.exec(u)!; return { book: m[1], c: +m[2], a: +m[3], z: +(m[4] ?? m[3]) } }, body = (u: string, skip: number[] = []) => { const r = range(u); let s = 'A heading\n'; for (let v = r.a; v <= r.z; v++) if (!skip.includes(v)) s += `  [${v}] Words of ${r.book} ${r.c}:${v},\n    and more. `; return { body: { data: { content: s } } } }
test('verse numbers split the text', () => {
  const m = splitVerses('A psalm of David.\n [1] The Lord is\n   my shepherd; \n [2-3] He makes ¶ me lie down.'); assert.equal(m.get(1), 'The Lord is my shepherd;'); assert.equal(m.get(2), 'He makes me lie down.'); assert.equal(m.size, 2)
})
test('the stored Bible stands in until the words come', async () => {
  const s = await setup(u => body(u)); try {
    const a = s.b.content('net_x', J(3, 16))!; assert.equal(a.abbr, 'KJV'); assert.ok(a.wait && a.want === 'net_x' && /^For God so loved/.test(a.text)); await s.b.arrive(['net_x'], J(3, 16), 2000)
    const c = s.b.content('net_x', J(3, 16, 17))!; assert.equal(c.abbr, 'NIV'); assert.equal(c.text, 'Words of JHN 3:16, and more. Words of JHN 3:17, and more.'); assert.ok(!c.wait && !c.want && c.net); assert.equal(s.seen.length, 1, 'one request also brings the next verses')
  } finally { s.end() }
})
test('a verse this Bible leaves out comes from the stored Bible', async () => {
  const s = await setup(u => body(u, [4])); try { await s.b.arrive(['net_x'], J(5, 3), 2000); const c = s.b.content('net_x', J(5, 4))!; assert.equal(c.abbr, 'KJV'); assert.ok(!c.wait); assert.equal(s.b.content('net_x', J(5, 3, 5))!.parts.length, 2) } finally { s.end() }
})
test('limits on what is kept', async () => {
  const s = await setup(u => body(u)); try {
    for (const [c, n] of [[1, 51], [3, 36], [4, 54], [5, 47], [6, 71], [7, 53], [8, 59], [9, 41], [10, 42], [11, 57], [12, 50]]) for (let v = 1; v <= n; v++) await s.b.net.want('net_x', J(c, v)); assert.ok(s.b.net.held('net_x', 42) <= 439, String(s.b.net.held('net_x', 42)))
    for (let v = 1; v <= 25; v++) { await s.b.net.want('net_x', { book: 64, chapter: 1, verse: v }); assert.ok(s.b.net.held('net_x', 64) <= 12) } for (let c = 1; c < 20; c++) for (let v = 1; v < 20; v++) await s.b.net.want('net_x', { book: 0, chapter: c, verse: v }); assert.ok(s.b.net.held('net_x') <= 450)
  } finally { s.end() }
})
test('a refused key, a long delay and a different chapter end', async () => {
  let mode = 'no'; const s = await setup(u => mode === 'no' ? { code: 401 } : mode === 'slow' ? { ...body(u), wait: 1500 } : range(u).z > 36 - 1 && range(u).a !== range(u).z ? { code: 404 } : body(u)); try {
    let code = 0; s.b.net.on('fail', (_x, c) => { code = c }); assert.equal(await s.b.net.want('net_x', J(3, 16)), false); assert.equal(code, 401); const n = s.seen.length; await s.b.net.want('net_x', J(3, 16)); assert.equal(s.seen.length, n, 'it does not ask again at once'); await assert.rejects(s.b.net.offer('apibible', 'en'), /did not accept the key/)
    s.b.net.clear('apibible'); mode = 'slow'; const t = Date.now(); await s.b.arrive(['net_x'], J(3, 16), 200); assert.ok(Date.now() - t < 900); assert.equal(s.b.content('net_x', J(3, 16))!.abbr, 'KJV')
    mode = 'end'; assert.equal(await s.b.net.want('net_x', J(3, 35)), true); assert.equal(s.b.content('net_x', J(3, 35))!.abbr, 'NIV')
  } finally { s.end() }
})
test('the ESV request', async () => {
  const s = await setup((u, k) => ({ body: { passages: k === 'Token k1' && /q=43003016-43003027/.test(u) ? ['[16] “For God [17] For'] : [] } })); try { assert.equal(await s.b.net.want('net_esv', J(3, 16)), true); assert.equal(s.b.content('net_esv', J(3, 16))!.text, '“For God') } finally { s.end() }
})
