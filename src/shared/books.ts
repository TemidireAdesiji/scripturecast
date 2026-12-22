import type { Lang } from './types'
import { fold } from './numbers'
export const BOOKS = ['Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth','1 Samuel','2 Samuel','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Ezra','Nehemiah','Esther','Job','Psalms','Proverbs','Ecclesiastes','Song of Solomon','Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos','Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah','Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians','2 Corinthians','Galatians','Ephesians','Philippians','Colossians','1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon','Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation']
const L: Record<string, string[]> = {
  es: ['Génesis','Éxodo','Levítico','Números','Deuteronomio','Josué','Jueces','Rut','1 Samuel','2 Samuel','1 Reyes','2 Reyes','1 Crónicas','2 Crónicas','Esdras','Nehemías','Ester','Job','Salmos','Proverbios','Eclesiastés','Cantares','Isaías','Jeremías','Lamentaciones','Ezequiel','Daniel','Oseas','Joel','Amós','Abdías','Jonás','Miqueas','Nahúm','Habacuc','Sofonías','Hageo','Zacarías','Malaquías','Mateo','Marcos','Lucas','Juan','Hechos','Romanos','1 Corintios','2 Corintios','Gálatas','Efesios','Filipenses','Colosenses','1 Tesalonicenses','2 Tesalonicenses','1 Timoteo','2 Timoteo','Tito','Filemón','Hebreos','Santiago','1 Pedro','2 Pedro','1 Juan','2 Juan','3 Juan','Judas','Apocalipsis'],
  fr: ['Genèse','Exode','Lévitique','Nombres','Deutéronome','Josué','Juges','Ruth','1 Samuel','2 Samuel','1 Rois','2 Rois','1 Chroniques','2 Chroniques','Esdras','Néhémie','Esther','Job','Psaumes','Proverbes','Ecclésiaste','Cantique des Cantiques','Ésaïe','Jérémie','Lamentations','Ézéchiel','Daniel','Osée','Joël','Amos','Abdias','Jonas','Michée','Nahum','Habacuc','Sophonie','Aggée','Zacharie','Malachie','Matthieu','Marc','Luc','Jean','Actes','Romains','1 Corinthiens','2 Corinthiens','Galates','Éphésiens','Philippiens','Colossiens','1 Thessaloniciens','2 Thessaloniciens','1 Timothée','2 Timothée','Tite','Philémon','Hébreux','Jacques','1 Pierre','2 Pierre','1 Jean','2 Jean','3 Jean','Jude','Apocalypse'],
  de: ['1 Mose','2 Mose','3 Mose','4 Mose','5 Mose','Josua','Richter','Rut','1 Samuel','2 Samuel','1 Könige','2 Könige','1 Chronik','2 Chronik','Esra','Nehemia','Esther','Hiob','Psalmen','Sprüche','Prediger','Hoheslied','Jesaja','Jeremia','Klagelieder','Hesekiel','Daniel','Hosea','Joel','Amos','Obadja','Jona','Micha','Nahum','Habakuk','Zefanja','Haggai','Sacharja','Maleachi','Matthäus','Markus','Lukas','Johannes','Apostelgeschichte','Römer','1 Korinther','2 Korinther','Galater','Epheser','Philipper','Kolosser','1 Thessalonicher','2 Thessalonicher','1 Timotheus','2 Timotheus','Titus','Philemon','Hebräer','Jakobus','1 Petrus','2 Petrus','1 Johannes','2 Johannes','3 Johannes','Judas','Offenbarung'],
  pt: ['Gênesis','Êxodo','Levítico','Números','Deuteronômio','Josué','Juízes','Rute','1 Samuel','2 Samuel','1 Reis','2 Reis','1 Crônicas','2 Crônicas','Esdras','Neemias','Ester','Jó','Salmos','Provérbios','Eclesiastes','Cânticos','Isaías','Jeremias','Lamentações','Ezequiel','Daniel','Oseias','Joel','Amós','Obadias','Jonas','Miqueias','Naum','Habacuque','Sofonias','Ageu','Zacarias','Malaquias','Mateus','Marcos','Lucas','João','Atos','Romanos','1 Coríntios','2 Coríntios','Gálatas','Efésios','Filipenses','Colossenses','1 Tessalonicenses','2 Tessalonicenses','1 Timóteo','2 Timóteo','Tito','Filemom','Hebreus','Tiago','1 Pedro','2 Pedro','1 João','2 João','3 João','Judas','Apocalipse'],
  ru: ['Бытие','Исход','Левит','Числа','Второзаконие','Иисус Навин','Судьи','Руфь','1 Царств','2 Царств','3 Царств','4 Царств','1 Паралипоменон','2 Паралипоменон','Ездра','Неемия','Есфирь','Иов','Псалтирь','Притчи','Екклесиаст','Песнь Песней','Исаия','Иеремия','Плач Иеремии','Иезекииль','Даниил','Осия','Иоиль','Амос','Авдий','Иона','Михей','Наум','Аввакум','Софония','Аггей','Захария','Малахия','Матфея','Марка','Луки','Иоанна','Деяния','Римлянам','1 Коринфянам','2 Коринфянам','Галатам','Ефесянам','Филиппийцам','Колоссянам','1 Фессалоникийцам','2 Фессалоникийцам','1 Тимофею','2 Тимофею','Титу','Филимону','Евреям','Иакова','1 Петра','2 Петра','1 Иоанна','2 Иоанна','3 Иоанна','Иуды','Откровение'],
  nl: ['Genesis','Exodus','Leviticus','Numeri','Deuteronomium','Jozua','Richteren','Ruth','1 Samuël','2 Samuël','1 Koningen','2 Koningen','1 Kronieken','2 Kronieken','Ezra','Nehemia','Esther','Job','Psalmen','Spreuken','Prediker','Hooglied','Jesaja','Jeremia','Klaagliederen','Ezechiël','Daniël','Hosea','Joël','Amos','Obadja','Jona','Micha','Nahum','Habakuk','Zefanja','Haggai','Zacharia','Maleachi','Mattheüs','Markus','Lukas','Johannes','Handelingen','Romeinen','1 Korinthe','2 Korinthe','Galaten','Efeze','Filippenzen','Kolossenzen','1 Thessalonicenzen','2 Thessalonicenzen','1 Timotheüs','2 Timotheüs','Titus','Filemon','Hebreeën','Jakobus','1 Petrus','2 Petrus','1 Johannes','2 Johannes','3 Johannes','Judas','Openbaring']
}
export const bookName = (b: number, lang: string = 'en') => (L[lang] ?? BOOKS)[b]
// Short forms, plus ways speech recognition commonly writes book names.
const ALIAS: Record<string, [number, string][]> = {
  en: ([[0,'gen'],[1,'ex,exod'],[2,'lev,levitical'],[3,'num,number'],[4,'deut,dt'],[5,'josh'],[6,'judg'],[14,'esra'],[15,'neh,nehemia'],[16,'esth,ester'],[17,'jobe'],[18,'psalm,ps,psa,pss,palms,salms,salm,sams'],[19,'prov,proverb,pr'],[20,'eccl,ecclesiastic,ecclesiasties'],[21,'song of songs,songs of solomon,song,canticles,songs of songs'],[22,'isa,isiah,esaias'],[23,'jer,jeremia'],[24,'lam,lamentation'],[25,'ezek,ezekial'],[26,'dan'],[27,'hos,josea'],[28,'jl'],[30,'obad,obadia'],[31,'jon'],[32,'mic,mica'],[33,'nah'],[34,'hab,habakuk,habacuc,habbakuk,habakkuk,habakuck'],[35,'zeph,zephania'],[36,'hag,haggi,hagai'],[37,'zech,zachariah,zecharia'],[38,'mal,malachy'],[39,'matt,mt,mathew,matthews'],[40,'mk,mrk'],[41,'lk,look'],[42,'jn,jhn'],[43,'act,acts of the apostles'],[44,'rom,roman'],[47,'gal,galatian'],[48,'eph,ephesian,efesians'],[49,'phil,philippian,philipians,phillipians,filipians'],[50,'col,colossian,collosians,colosians,collossians'],[55,'tit'],[56,'phlm,philemen,filemon'],[57,'heb,hebrew'],[58,'jas'],[64,'jud'],[65,'rev,revelations,revelation of john,apocalypse']] as [number, string][]),
  es: [[18,'salmo'],[19,'proverbio'],[21,'cantar de los cantares'],[39,'san mateo'],[40,'san marcos'],[41,'san lucas'],[42,'san juan'],[43,'hechos de los apostoles'],[58,'jacobo']],
  fr: [[18,'psaume'],[19,'proverbe'],[22,'isaie'],[39,'mathieu'],[43,'actes des apotres']],
  de: [[0,'genesis'],[1,'exodus'],[2,'levitikus'],[3,'numeri'],[4,'deuteronomium'],[18,'psalm'],[19,'spruch,spruche'],[25,'ezechiel'],[42,'johannesevangelium'],[44,'romerbrief'],[47,'galaterbrief'],[48,'epheserbrief'],[49,'philipperbrief'],[57,'hebraerbrief']]
}
const NUMBERED: Record<string, [string, number, number][]> = { // stem, first book index, how many
  en: [['samuel',8,2],['kings',10,2],['king',10,2],['chronicles',12,2],['chronicle',12,2],['corinthians',45,2],['corinthian',45,2],['thessalonians',51,2],['thessalonian',51,2],['timothy',53,2],['peter',59,2],['john',61,3],['sam',8,2],['kgs',10,2],['chr',12,2],['chron',12,2],['cor',45,2],['thess',51,2],['tim',53,2],['pet',59,2],['jn',61,3],['cointhians',45,2],['corinthins',45,2],['thessalonions',51,2]],
}
const P: Record<string, string[][]> = {
  en: [['1','first','1st','i','one'],['2','second','2nd','ii','two'],['3','third','3rd','iii','three']],
  es: [['1','primera','primero','primer','1ª','1a'],['2','segunda','segundo','2ª','2a'],['3','tercera','tercero','tercer','3ª','3a'],['4'],['5']],
  fr: [['1','premier','premiere','1er','1re'],['2','deuxieme','second','seconde','2e'],['3','troisieme','3e'],['4'],['5']],
  de: [['1','erste','ersten','erster','erstes'],['2','zweite','zweiten','zweiter','zweites'],['3','dritte','dritten','dritter','drittes'],['4','vierte','vierten','viertes'],['5','funfte','funften','funftes']]
}
export interface BookHit { book: number; len: number; prefixed: boolean; bare: boolean }
const maps = new Map<string, Map<string, { book: number; prefixed: boolean; bare: boolean }>>()
function map(lang: string) {
  let m = maps.get(lang); if (m) return m
  m = new Map(); const pre = P[lang] ?? P.en
  const put = (k: string, book: number, prefixed = false, bare = false) => { k = fold(k); if (!m!.has(k)) m!.set(k, { book, prefixed, bare }) }
  ;(L[lang] ?? BOOKS).forEach((n, i) => {
    const x = /^(\d) (.+)$/.exec(n)
    if (!x) return put(n, i)
    for (const p of pre[+x[1] - 1] ?? [x[1]]) { put(`${p} ${x[2]}`, i, true); if (/^\d$/.test(p)) put(p + x[2], i, true); for (const mid of lang === 'es' ? [' de ',' a los ',' a '] : lang === 'fr' ? [' de ',' aux ',' a '] : lang === 'de' ? [' buch ',' brief an die '] : []) put(p + mid + x[2], i, true) }
  })
  for (const [i, s] of ALIAS[lang] ?? []) for (const a of s.split(',')) put(a, i)
  for (const [stem, at, n] of NUMBERED[lang] ?? []) for (let k = 0; k < n; k++) for (const p of pre[k]) for (const mid of [' ', ' book of ', ' letter to the ', ' epistle of ', ' letter of ', ' epistle to the ']) put(p + mid + stem, at + k, true)
  if (lang === 'en') for (const [stem, at] of NUMBERED.en) if (stem !== 'john' && stem !== 'jn') put(stem, at, false, true)
  maps.set(lang, m); return m
}
/** Finds the longest book name that starts at token i. */
export function readBook(tok: string[], i: number, lang: Lang): BookHit | null {
  const m = map(lang)
  for (let n = Math.min(6, tok.length - i); n > 0; n--) { const h = m.get(tok.slice(i, i + n).join(' ')); if (h) return { ...h, len: n } }
  return null
}
export function suggestBooks(q: string, lang = 'en'): number[] {
  const f = fold(q).trim(), out = new Set<number>()
  if (!f) return []
  const e = map(lang).get(f); if (e) out.add(e.book)
  ;(L[lang] ?? BOOKS).forEach((n, i) => { if (fold(n).startsWith(f) || fold(n).replace(' ', '').startsWith(f)) out.add(i) })
  for (const [k, v] of map(lang)) if (k.startsWith(f)) out.add(v.book)
  BOOKS.forEach((n, i) => { if (fold(n).startsWith(f)) out.add(i) })
  return [...out]
}
