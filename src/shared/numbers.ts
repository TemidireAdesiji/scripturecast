// Spoken numbers 1 to 200 for each sermon language, matched as the longest run of words.
import type { Lang } from './types'
const EN1 = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const EN10 = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const ENO = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth'.split(' ')
const ENO10 = 'twentieth thirtieth fortieth fiftieth sixtieth seventieth eightieth ninetieth'.split(' ')
function en(n: number): string[] {
  if (n < 20) return [EN1[n - 1]]
  if (n < 100) { const t = EN10[Math.floor(n / 10) - 2]; return [n % 10 ? `${t} ${EN1[n % 10 - 1]}` : t] }
  if (n === 200) return ['two hundred']
  const r = n - 100
  return ['one hundred', 'a hundred', 'hundred'].flatMap(h => r ? en(r).flatMap(x => [`${h} ${x}`, `${h} and ${x}`]) : [h])
}
function enOrd(n: number): string[] {
  if (n < 20) return [ENO[n - 1]]
  if (n < 100) return n % 10 ? [`${EN10[Math.floor(n / 10) - 2]} ${ENO[n % 10 - 1]}`] : [ENO10[n / 10 - 2]]
  const r = n - 100
  return r && r < 100 ? enOrd(r).flatMap(x => [`one hundred ${x}`, `one hundred and ${x}`, `hundred and ${x}`]) : ['one hundredth', 'hundredth']
}
const ES1 = 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ')
const ES10 = 'treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ')
function es(n: number): string[] {
  if (n < 30) return [ES1[n - 1]]
  if (n < 100) { const t = ES10[Math.floor(n / 10) - 3]; return [n % 10 ? `${t} y ${ES1[n % 10 - 1]}` : t] }
  if (n === 100) return ['cien']
  return n === 200 ? ['doscientos'] : es(n - 100).map(x => 'ciento ' + x)
}
const FR1 = 'un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(' ')
const FR10: Record<number, string> = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' }
function fr(n: number): string[] {
  if (n < 20) return [FR1[n - 1]]
  if (n < 70) { const t = FR10[Math.floor(n / 10)]; const u = n % 10; return [!u ? t : u === 1 ? `${t} et un` : `${t} ${FR1[u - 1]}`] }
  if (n < 80) return [n === 71 ? 'soixante et onze' : `soixante ${FR1[n - 61]}`]
  if (n < 100) return n === 80 ? ['quatre vingt', 'quatre vingts'] : [`quatre vingt ${FR1[n - 81]}`]
  return n === 100 ? ['cent'] : n === 200 ? ['deux cents'] : fr(n - 100).map(x => 'cent ' + x)
}
const DE1 = 'eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split(' ')
const DE10 = 'zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig'.split(' ')
function de(n: number): string[] {
  if (n < 20) return [DE1[n - 1]]
  if (n < 100) { const t = DE10[Math.floor(n / 10) - 2]; const u = n % 10; return [u ? `${u === 1 ? 'ein' : DE1[u - 1]}und${t}` : t] }
  return n === 100 ? ['hundert', 'einhundert'] : n === 200 ? ['zweihundert'] : de(n - 100).flatMap(x => ['hundert' + x, 'einhundert' + x])
}
const ORD: Record<string, string[]> = {
  es: 'primer,primero,primera segundo,segunda tercer,tercero,tercera cuarto,cuarta quinto,quinta sexto,sexta séptimo,séptima octavo,octava noveno,novena décimo,décima'.split(' '),
  fr: 'premier,première deuxième,second,seconde troisième quatrième cinquième sixième septième huitième neuvième dixième'.split(' '),
  de: 'erste,ersten,erster,erstes zweite,zweiten,zweiter,zweites dritte,dritten,dritter,drittes vierte,vierten fünfte,fünften sechste,sechsten siebte,siebten achte,achten neunte,neunten zehnte,zehnten'.split(' ')
}
interface Node { v?: number; o?: boolean; n: Map<string, Node> }
const trees = new Map<Lang, Node>()
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
function tree(l: Lang): Node {
  let t = trees.get(l); if (t) return t
  t = { n: new Map() }
  const add = (s: string, v: number, o = false) => {
    let c = t!; for (const w of fold(s).split(/[\s-]+/)) { let x = c.n.get(w); if (!x) c.n.set(w, x = { n: new Map() }); c = x }
    if (c.v === undefined) { c.v = v; c.o = o }
  }
  const g = ({ en, es, fr, de } as Record<string, (n: number) => string[]>)[l] ?? en
  for (let n = 1; n <= 200; n++) for (const s of g(n)) add(s, n)
  if (l === 'en') for (let n = 1; n < 200; n++) for (const s of enOrd(n)) add(s, n, true)
  else ORD[l]?.forEach((x, i) => x.split(',').forEach(s => add(s, i + 1, true)))
  trees.set(l, t); return t
}
/** Reads one number that starts at token i. Returns its value and how many tokens it used. */
export function readNumber(tok: string[], i: number, lang: Lang): { v: number; len: number; ord: boolean } | null {
  const d = /^(\d{1,3})(st|nd|rd|th|e|er|º|ª)?$/.exec(tok[i] ?? '')
  if (d) return { v: +d[1], len: 1, ord: !!d[2] }
  let c = tree(lang), best: { v: number; len: number; ord: boolean } | null = null
  for (let k = i; k < tok.length; k++) {
    const x = c.n.get(tok[k]); if (!x) break
    c = x; if (c.v !== undefined) best = { v: c.v, len: k - i + 1, ord: !!c.o }
  }
  return best
}
/** True when the text could still grow into a larger number ("twenty" before "eight"). */
export const mayGrow = (tok: string[], i: number, len: number, lang: Lang) => i + len >= tok.length
