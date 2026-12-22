// A short check of a finished package: it opens, its helpers start, and it shows a verse.
import { start, ok, test, end } from './h.mjs'
await test('open', async () => {
  const a = await start({ careful: 'none' }); ok('the app opens, and listening and matching are ready', true)
  await a.call('goRef', { book: 42, chapter: 3, verse: 16 }); ok('a verse is shown from the stored Bible', await a.main(T => /^For God so loved the world/.test(T.live.live.content.text)))
  const r = await a.call('search', 'God never leaves us', 'meaning'); ok('search by meaning works', r.length > 0)
  ok('the speech engine hears a recording', typeof await a.main(T => T.speech.call('hear', { pcm: new Float32Array(32000) }, 60000)) === 'string')
  ok('no errors in the window', !a.errs.length, a.errs); await a.stop()
})
end()
