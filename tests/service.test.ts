// Hymn lines, slide breaks, the service plan and related verses, without the app window.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { gunzipSync } from 'node:zlib'; import { readFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { Bibles, Related } from '../src/main/bibles'; import { Live } from '../src/main/live'; import { fromText } from '../src/main/import-songs'; import { SETTINGS, THEMES, output } from '../src/shared/themes'; import type { Plan, Song } from '../src/shared/types'
const D = 'resources/data', hymns: any[] = JSON.parse(gunzipSync(readFileSync(D + '/hymns.json.gz')).toString()), hymn = (t: string) => hymns.find(h => h.title.startsWith(t))
test('hymn lines begin where the poetry begins', () => {
  assert.equal(hymns.length, 298)
  assert.deepEqual(hymn('Amazing Grace').sections[0].lines, ['Amazing grace! How sweet the sound', 'That saved a wretch like me!', 'I once was lost, but now am found;', 'Was blind, but now I see.'])
  assert.deepEqual(hymn('Rock of Ages').sections[0].lines.slice(2, 4), ['Let the water and the blood,', 'From Thy wounded side which flowed,'])
  assert.deepEqual(hymn('Silent Night').sections[0].lines.slice(-2), ['Sleep in heavenly peace,', 'Sleep in heavenly peace.'])
})
test('no hymn line is very long or ends on a small word', () => {
  const l = hymns.flatMap(h => h.sections.flatMap((s: any) => s.lines as string[])); assert.ok(l.every(x => x.length <= 66)); const bad = l.filter(x => /\b(the|of|and|a|my|his|thy)$/i.test(x)); assert.ok(bad.length < l.length * .005, bad.length + ' of ' + l.length)
})
const songs: Song[] = [fromText('[Verse 1]\nOne\nTwo\nThree\nFour\n\n[Chorus]\nFive\nSix', 'A'), fromText('[Verse 1]\nOne\n---\nTwo\nThree\nFour\n---', 'B')], S = structuredClone(SETTINGS), bibles = new Bibles(D + '/bibles', mkdtempSync(join(tmpdir(), 'b-')))
let plan: Plan = { id: 'p', name: 'P', updated: 0, items: [{ id: 'h', kind: 'head', name: 'Worship' }, { id: 's1', kind: 'song', songId: songs[0].id }, { id: 'x', kind: 'song', songId: 'none' }, { id: 'v', kind: 'verse', ref: { book: 18, chapter: 23, verse: 1, end: 6 } }, { id: 'c', kind: 'count', name: 'Soon', seconds: 90 }, { id: 's2', kind: 'song', songId: songs[0].id }] }
const make = () => new Live({ bibles, settings: () => S, themes: () => THEMES, deck: () => undefined, song: id => songs.find(s => s.id === id), setlist: () => undefined, plan: () => plan, outputs: () => [output(1)] }), at = (l: Live) => { const c = l.live!.content as any; return c.item + (c.index ?? c.page ?? 0) }
test('slide breaks and lines for one song', () => {
  const l = make(); assert.deepEqual(l.songSlides(songs[1]).map(x => x.lines.length), [1, 3]); S.songLines = { [songs[1].id]: 2 }; assert.deepEqual(l.songSlides(songs[1]).map(x => x.lines.length), [2, 2]); S.songLines = { [songs[0].id]: 99 }; assert.deepEqual(l.songSlides(songs[0]).map(x => x.lines.length), [4, 2]); S.songLines = {}
})
test('Next goes through the whole plan and back', () => {
  const l = make(), seen: string[] = []; while (l.step(1)) seen.push(at(l)); assert.deepEqual(seen, ['s10', 's11', 's12', 'v0', 'v1', 'c0', 's20', 's21', 's22']); while (l.step(-1)); assert.equal(at(l), 's10')
})
test('the same song twice keeps its place, and a verse from the sermon does not lose it', () => {
  const l = make(); l.planGo('s2', 1); l.step(1); assert.equal(at(l), 's22'); l.go(l.verse({ book: 42, chapter: 3, verse: 16 })!, true); l.step(1); assert.equal((l.live!.content as any).label, 'John 3:17'); assert.deepEqual(l.at, { item: 's2', index: 2 }); l.planGo(l.at!.item, l.at!.index); assert.equal(at(l), 's22')
})
test('a countdown starts, and stops when the next thing is shown', () => {
  const l = make(); l.planGo('c'); const o = output(1); assert.ok(l.timer.running && l.frame(o).timerOnly && l.frame(o).timer!.total === 90); l.step(1); assert.ok(!l.timer.running && !l.frame(o).timer); l.timerDo('start', { seconds: 60 }); l.planGo('v'); assert.ok(l.timer.running, 'a timer someone started goes on')
})
test('Clear words, Logo and Black', () => {
  const l = make(), o = output(1); l.words(); assert.equal(l.blank, 'clear'); l.planGo('s1'); l.words(); assert.ok(l.frame(o).content && l.frame(o).blank === 'words'); S.standby = { type: 'color', color: '#123456', opacity: 1 }; l.logo(); assert.ok(!l.frame(o).content && l.frame({ ...o, standby: false }).standby); l.logo(); assert.equal(l.blank, 'none'); S.standby = { type: 'none' }
})
test('related verses exist and leave out the verse itself', () => {
  const r = new Related(D, () => bibles.get('KJV').books.map(b => b.map(c => c.length))), x = r.of({ book: 42, chapter: 3, verse: 16 }, 6); assert.equal(x.length, 6); assert.deepEqual(x[0], { book: 44, chapter: 5, verse: 8 }); assert.ok(r.of({ book: 18, chapter: 23, verse: 1, end: 6 }, 6).every(y => !(y.book === 18 && y.chapter === 23))); assert.deepEqual(r.of({ book: 65, chapter: 99, verse: 1 }), [])
})
