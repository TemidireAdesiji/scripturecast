export type Lang = 'en' | 'es' | 'fr' | 'de'
/** A passage: zero-based book, one-based chapter and verses. */
export interface Ref { book: number; chapter: number; verse: number; end?: number }
export type Source = 'reference' | 'quote' | 'meaning' | 'reading'
export interface Detection { id: string; ref: Ref; label: string; text: string; score: number; source: Source; heard: string; at: number; chapterOnly?: boolean; auto: boolean }
export interface TranscriptLine { id: string; text: string; at: number; conf?: number }
export type Command =
  | { type: 'next' | 'prev' | 'clear' | 'slideNext' | 'slidePrev' }
  | { type: 'translation'; id: string }

// ---- things that can be shown
export interface VerseContent { kind: 'verse'; ref: Ref; label: string; text: string; parts: { n: number; t: string }[]; translation: string; abbr: string; page?: number; pages?: number; highlight?: string[]; second?: { text: string; abbr: string }; /** The Bible asked for, when a stored one stands in for it. */ want?: string; /** Words are still being fetched. */ wait?: boolean; net?: boolean }
export interface NetBible { id: string; service: 'esv' | 'apibible'; remote: string; abbr: string; name: string; lang: string; notice: string }
export interface SongContent { kind: 'song'; songId: string; title: string; section: string; lines: string[]; second?: string[]; notice?: string; index: number }
export interface SlideContent { kind: 'slide'; deckId: string; slideId: string; index: number }
export interface ExcerptContent { kind: 'excerpt'; text: string; items?: string[]; title?: string; transparent?: boolean; shown?: number }
export interface WordContent { kind: 'word'; word: string; translit: string; gloss: string; strongs: string; def: string; ref: string; under?: VerseContent }
/** A countdown that was put in the service plan. */
export interface CountContent { kind: 'count'; name: string; seconds: number }
/** `item` names the line of the service plan it came from, if any. */
export type Content = (VerseContent | SongContent | SlideContent | ExcerptContent | WordContent | CountContent) & { item?: string }
export type Blank = 'none' | 'clear' | 'words' | 'logo' | 'black'

// ---- design
export type Fill =
  | { type: 'none' }
  | { type: 'color'; color: string; opacity: number }
  | { type: 'gradient'; shape: 'linear' | 'radial' | 'conic'; angle: number; stops: { at: number; color: string; opacity: number }[] }
  | { type: 'image' | 'video'; src: string; fit: 'cover' | 'contain' | 'fill'; x: number; y: number; scale: number; blur: number; opacity: number; overlay: string; overlayOpacity: number }
  | { type: 'motion'; style: 'drift' | 'ripple' | 'dawn' | 'embers'; colors: string[]; speed: number }
export interface Shadow { x: number; y: number; blur: number; color: string }
export interface TextStyle { font: string; weight: number; italic: boolean; size: number; line: number; spacing: number; color: string; opacity: number; align: 'left' | 'center' | 'right' | 'justify'; valign: 'top' | 'middle' | 'bottom'; transform: 'none' | 'uppercase' | 'lowercase' | 'capitalize'; decoration: 'none' | 'underline' | 'line-through' | 'overline'; shadows: Shadow[]; stroke: number; strokeColor: string; fit: boolean }
export interface Element {
  id: string; kind: 'text' | 'shape' | 'image' | 'qr'; role?: 'verse' | 'reference' | 'translation' | 'second'
  x: number; y: number; w: number; h: number; opacity: number; rotate?: number
  text?: string; style?: TextStyle; bullets?: boolean
  fill?: Fill; radius?: [number, number, number, number]; border?: number; borderColor?: string; shadow?: Shadow; fade?: { l: number; r: number; t: number; b: number }
  src?: string; fit?: 'cover' | 'contain'; qr?: string; qrColor?: string; qrStyle?: 'square' | 'dots'; qrLogo?: string
}
export type Transition = 'none' | 'fade' | 'rise' | 'slide' | 'zoom' | 'blur' | 'words'
export interface Theme { id: string; name: string; builtin?: boolean; pinned?: boolean; w: number; h: number; background: Fill; elements: Element[]; transition: Transition; duration: number; verseNumbers: boolean; numberSize: number; updated?: number }
export interface Slide { id: string; background: Fill; elements: Element[]; notes: string; seconds?: number; photoHint?: string }
export interface Deck { id: string; name: string; w: number; h: number; slides: Slide[]; updated: number; brandId?: string; trashed?: number }
export interface Brand { id: string; name: string; colors: string[]; heading: string; body: string; logo?: string; notes: string }
export interface SongSection { id: string; label: string; lines: string[]; second?: string[]; /** Lines that start a new slide, when someone chose them. */ breaks?: number[] }
export interface Song { id: string; title: string; author: string; copyright?: string; ccli?: string; number?: number; lang?: string; secondLang?: string; sections: SongSection[]; order?: string[]; themeId?: string; hymnal?: boolean; updated: number }
export interface Setlist { id: string; name: string; themeId?: string; items: { songId: string; order?: string[]; themeId?: string }[]; updated: number }
/** One line of a service plan. A verse is stored as a reference only; its words are read from the Bible when shown. */
export type PlanItem = { id: string; themeId?: string } & ({ kind: 'head'; name: string } | { kind: 'song'; songId: string; order?: string[] } | { kind: 'verse'; ref: Ref; bible?: string } | { kind: 'deck'; deckId: string } | { kind: 'count'; name: string; seconds: number } | { kind: 'text'; title: string; text: string })
export interface Plan { id: string; name: string; items: PlanItem[]; updated: number }
export interface OutputCfg { id: number; name: string; enabled: boolean; type: 'screen' | 'ndi' | 'window'; displayId?: number; displayKey?: string; themeId: string; songThemeId?: string; mirror?: number; show: { verse: boolean; song: boolean; slide: boolean; excerpt: boolean }; timer: 'off' | 'shared' | 'only'; standby: boolean; ndi: { w: number; h: number; fps: number; alpha: boolean }; stage?: boolean; captions?: boolean }
export interface TimerPart { id: string; name: string; seconds: number }
export interface TimerState { running: boolean; paused: boolean; name: string; total: number; endsAt: number; left: number; index: number; atZero: 'over' | 'message'; warnAt: number; corner: 'tl' | 'tr' | 'bl' | 'br'; font: string; color: string; background: string; transparent: boolean; message: string; parts: TimerPart[] }
export interface AlertState { text: string; on: boolean; size: number; color: string; background: string; position: 'top' | 'bottom'; speed: number; repeat: number; startedAt: number; outputs: number[] }
export interface Excerpt { id: string; text: string; title?: string; items?: string[]; why?: string; at: number }
export interface Sermon { id: string; title: string; startedAt: number; seconds: number; lines: TranscriptLine[]; refs: { ref: Ref; label: string; at: number; source: Source }[]; engine: string; words: number; conf: number; open?: boolean; series?: string; notes?: NotesDoc; study?: Record<string, string>; recovered?: boolean }
export interface NotesDoc { title: string; topic: string; date: string; sections: { heading: string; points: { text: string; sub: string[] }[]; refs: string[]; quotes: string[] }[]; applications: string[]; questions: string[]; scriptures: { label: string; text: string; abbr: string }[]; madeBy: string }
export interface Settings {
  mode: 'auto' | 'approve'; sensitivity: 'careful' | 'balanced' | 'eager'; translation: string; second: string; netBibles: NetBible[]; lang: Lang
  micId: string; micLabel: string; gain: number; model: string; careful: boolean; engine: 'device' | 'deepgram'
  voiceCommands: boolean; oneClickLive: boolean; clearAfter: number; longVerse: 'pages' | 'fit'; ui: 'dark' | 'light'; keepAwake: boolean
  songSize: number; songSecondSize: number; ccli: string; songSuggest: boolean; songFollow: boolean; songAuto: boolean; linesPerSlide: number; /** Lines on each slide for single songs; 0 or absent is the usual number, 99 is a whole part. */ songLines: Record<string, number>; plan: string
  slideFollow: 'off' | 'suggest' | 'auto'; excerptOutputs: number[]; excerptTransparent: boolean
  ai: { provider: 'off' | 'local' | 'cloud'; url: string; model: string }; cloudSpeechConsent: boolean; cloudAiConsent: boolean
  remote: boolean; remoteLan: boolean; osc: boolean; toursDone: string[]; idleMinutes: number; standby: Fill; wordSize: number; wordOpacity: number; churchName: string; highlight: boolean; autoSwitchMic: boolean; startWithLast: boolean; songSide: boolean
}
