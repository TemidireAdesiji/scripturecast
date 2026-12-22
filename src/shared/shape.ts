import type { Shape } from './refparser'
export const shapeOf = (books: string[][][]): Shape => ({ chapters: b => books[b]?.length ?? 0, verses: (b, c) => books[b]?.[c - 1]?.length ?? 0 })
