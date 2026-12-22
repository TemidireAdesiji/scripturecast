// WordPiece tokenizer for the uncased English sentence model.
export class WordPiece {
  private v = new Map<string, number>()
  constructor(vocab: string) { vocab.split('\n').forEach((w, i) => { if (w) this.v.set(w.replace(/\r$/, ''), i) }) }
  encode(text: string, max = 128): number[] {
    const out = [this.v.get('[CLS]')!], unk = this.v.get('[UNK]')!
    const words = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []
    for (const w of words) {
      let s = 0; const piece: number[] = []
      while (s < w.length) {
        let e = w.length, id: number | undefined
        while (e > s && (id = this.v.get((s ? '##' : '') + w.slice(s, e))) === undefined) e--
        if (id === undefined) { piece.length = 0; piece.push(unk); break }
        piece.push(id); s = e
      }
      out.push(...piece)
      if (out.length >= max - 1) break
    }
    return [...out.slice(0, max - 1), this.v.get('[SEP]')!]
  }
}
