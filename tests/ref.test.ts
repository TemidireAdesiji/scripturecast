import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { parseRefs, parseTyped, parseCommands } from '../src/shared/refparser'
import { shapeOf } from '../src/shared/shape'
import { bookName } from '../src/shared/books'
import type { Lang, Ref } from '../src/shared/types'
const kjv = JSON.parse(gunzipSync(readFileSync('resources/data/bibles/KJV.json.gz')).toString())
const sh = shapeOf(kjv.books)
const f = (r: Ref) => `${bookName(r.book)} ${r.chapter}:${r.verse}${r.end ? '-' + r.end : ''}`
const all = (s: string, l: Lang = 'en', ctx?: Ref) => parseRefs(s, sh, l, ctx).filter(x => x.score > .7).map(x => f(x.ref) + (x.chapterOnly ? ' ch' : ''))
const J: Ref = { book: 42, chapter: 3, verse: 16 }
const cases: [string, string[], Lang?, Ref?][] = [
  ['Turn to John chapter three verse sixteen', ['John 3:16']], ['John 3:16', ['John 3:16']], ['john three sixteen', ['John 3:16']],
  ['Romans eight twenty eight says', ['Romans 8:28']], ['Let us read Romans 8:28 to 30 together', ['Romans 8:28-30']], ['First John, Chapter four verse eight God is love', ['1 John 4:8']],
  ['First, John 3:16 tells us', ['John 3:16']], ['Second Timothy three sixteen', ['2 Timothy 3:16']], ['2 Corinthians chapter 5, verse 17', ['2 Corinthians 5:17']],
  ['Psalm one nineteen verse one hundred and five', ['Psalms 119:105']], ['Psalm one hundred and nineteen, verse eleven', ['Psalms 119:11']], ['Psalm twenty three', ['Psalms 23:1 ch']], ['Psalm twenty three verse one', ['Psalms 23:1']], ['Psalm one twenty one', ['Psalms 121:1 ch']], ['Psalm one verse one', ['Psalms 1:1']], ['Psalm fifty one ten', ['Psalms 51:10']],
  ['the third chapter of John, verse sixteen', ['John 3:16']], ['in chapter 5 of Matthew', ['Matthew 5:1 ch']], ['chapter twelve of the book of Romans verse two', ['Romans 12:2']], ['the thirteenth chapter of First Corinthians', ['1 Corinthians 13:1 ch']],
  ['Isaiah 45 and 19', ['Isaiah 45:19']], ['we read in Isaiah 45:19 that', ['Isaiah 45:19']], ['Jude verse three', ['Jude 1:3']], ['Jude 24', ['Jude 1:24']], ['Philemon six', ['Philemon 1:6']],
  ['John chapter 3, verses 1 to 2', ['John 3:1-2']], ['John 3 verses sixteen and seventeen', ['John 3:16-17']], ['Song of Solomon two four', ['Song of Solomon 2:4']], ['Revelations 21:4', ['Revelation 21:4']],
  ['verse nine', ['John 3:9'], 'en', J], ['go to verse seventeen please', ['John 3:17'], 'en', J], ['and in chapter four verse two', ['John 4:2'], 'en', J], ['verse nine', []], ['verse ninety nine', [], 'en', J],
  ['Psalm 23. Chapter 13, verse 4', ['Psalms 23:1 ch', 'Psalms 13:4']], ['1 Corinthians 13', ['1 Corinthians 13:1 ch'], 'en', { book: 44, chapter: 8, verse: 1 }], ['Romans, verse three', ['Romans 8:3'], 'en', { book: 44, chapter: 8, verse: 1 }], ['Romans, verse three', [], 'en', { book: 40, chapter: 4, verse: 1 }],
  ['John went to the store with three friends', []], ['Mark my words, there were two of them', []], ['Peter denied him three times', []], ['Acts of kindness number in the thousands', []], ['the job took three days', []], ['He had numbers one and two', []], ['I will judge no one in ten years', []], ['John 99:1', []], ['we sang with Ruth on the first day', []],
  ['James one five. If any of you lack wisdom', ['James 1:5']], ['Matt 5:9 and Rev 21:4', ['Matthew 5:9', 'Revelation 21:4']], ['Hebrews eleven one and Hebrews twelve two', ['Hebrews 11:1', 'Hebrews 12:2']], ['Ecclesiastes three one', ['Ecclesiastes 3:1']], ['Habakkuk two four', ['Habakkuk 2:4']], ['the gospel of Luke, chapter fifteen, and verse eleven', ['Luke 15:11']], ['Galatians chapter 5 beginning at verse 22', ['Galatians 5:22']],
  ['Juan capítulo tres versículo dieciséis', ['John 3:16'], 'es'], ['Primera de Corintios trece cuatro', ['1 Corinthians 13:4'], 'es'], ['Salmo ciento diecinueve versículo ciento cinco', ['Psalms 119:105'], 'es'], ['Romanos 8:28', ['Romans 8:28'], 'es'],
  ['Jean chapitre trois verset seize', ['John 3:16'], 'fr'], ['Romains huit vingt-huit', ['Romans 8:28'], 'fr'], ['Première aux Corinthiens treize, verset quatre', ['1 Corinthians 13:4'], 'fr'], ['Psaume quatre-vingt-onze verset un', ['Psalms 91:1'], 'fr'],
  ['Johannes Kapitel drei Vers sechzehn', ['John 3:16'], 'de'], ['Römer acht achtundzwanzig', ['Romans 8:28'], 'de'], ['Erste Korinther dreizehn Vers vier', ['1 Corinthians 13:4'], 'de'], ['Psalm hunderteinundzwanzig Vers eins', ['Psalms 121:1'], 'de']
]
for (const [s, want, l, c] of cases) test(`${l ?? 'en'}: ${s}${c ? ' (in ' + f(c) + ')' : ''}`, () => assert.deepEqual(all(s, l ?? 'en', c), want))
const typed: [string, string][] = [['jn3.16', 'John 3:16'], ['ps 23', 'Psalms 23:1'], ['rom 8 28-30', 'Romans 8:28-30'], ['1cor13:4', '1 Corinthians 13:4'], ['1 jn 4 8', '1 John 4:8'], ['Romans 8:28', 'Romans 8:28'], ['gene 1 1', 'Genesis 1:1'], ['jude 3', 'Jude 1:3'], ['phil 4:13', 'Philippians 4:13'], ['song 2:4', 'Song of Solomon 2:4'], ['ps 119:105', 'Psalms 119:105']]
for (const [q, w] of typed) test('typed ' + q, () => assert.equal(f(parseTyped(q, sh)!.ref), w))
test('typed nonsense', () => { assert.equal(parseTyped('hello there', sh), null); assert.equal(parseTyped('john 99:1', sh), null) })
test('commands', () => {
  const c = (s: string) => parseCommands(s).map(x => x.cmd.type + ((x.cmd as any).id ?? ''))
  assert.deepEqual(c('and the next verse says'), ['next']); assert.deepEqual(c('read it in the Berean Standard'), ['translationBSB']); assert.deepEqual(c('switch to the King James Version'), ['translationKJV']); assert.deepEqual(c('King James was a man'), []); assert.deepEqual(c('next slide please'), ['slideNext'])
})
