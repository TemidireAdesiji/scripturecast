import { createRequire } from 'node:module'; import { mkdtempSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
const r = createRequire(import.meta.url); let pw; try { pw = r('playwright') } catch { pw = createRequire('/opt/')('playwright') }
export const SHOTS = process.env.SHOTS || join(tmpdir(), 'sc-shots'); mkdirSync(SHOTS, { recursive: true })
export async function start(o = {}) {
  const data = o.data ?? mkdtempSync(join(tmpdir(), 'sc-')), args = [o.dir ?? '.', '--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(o.wav ? [`--use-file-for-fake-audio-capture=${o.wav}%noloop`] : []), ...(o.args ?? [])]
  const app = await pw._electron.launch({ executablePath: (o.exe ??= process.env.SC_EXE) ?? r('electron'), args: o.exe ? args.slice(1) : args, env: { ...process.env, SCRIPTURECAST_TEST: '1', SCRIPTURECAST_DATA: data, SCRIPTURECAST_CAREFUL: o.careful ?? process.cwd() + '/build-tmp/speech-careful', ...(o.env ?? {}) } })
  const page = await app.firstWindow(), errs = []; page.on('pageerror', e => errs.push('page ' + e)); page.on('console', m => m.type() === 'error' && errs.push('console ' + m.text()))
  await page.waitForSelector('.app'); if (!o.tour) { await page.evaluate(() => cast.call('set', { toursDone: ['first'] })); await page.waitForTimeout(800); const c = page.locator('.tip >> text=Close'); if (await c.count()) await c.click() }
  const main = (f, a) => app.evaluate((_e, [s, a]) => (0, eval)('(' + s + ')')(globalThis.T, a), [f.toString(), a]), until = async (f, ms = 15000, a) => { const t = Date.now(); for (;;) { const v = await main(f, a).catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out: ' + f); await new Promise(r => setTimeout(r, 60)) } }
  const call = (f, ...a) => page.evaluate(([f, a]) => cast.call(f, ...a), [f, a])
  await until(T => T.state().ready.mind && T.state().ready.speech, 40000); return { app, page, data, errs, main, until, call, shot: n => page.screenshot({ path: join(SHOTS, n + '.png') }), stop: () => app.close() }
}
let pass = 0, fail = 0; export const ok = (n, v, d = '') => { if (v) pass++; else { fail++ } console.log((v ? 'ok    ' : 'FAIL  ') + n + (v || !d ? '' : '  ' + (typeof d === 'string' ? d : JSON.stringify(d)))) }
export const test = async (n, f) => { try { await f() } catch (e) { fail++; console.log('FAIL  ' + n + '  ' + String(e.message).split('\n').slice(0, 3).join(' | ')) } }
export const end = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0) }
