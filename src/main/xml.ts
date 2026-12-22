import { DOMParser } from '@xmldom/xmldom'
export type XE = any
export const parseXml = (s: string): XE => new DOMParser({ onError: () => {} } as any).parseFromString(s.replace(/^\uFEFF/, '').replace(/<!DOCTYPE[^>[]*(\[[^\]]*\])?>/i, ''), 'text/xml')
export const local = (n: XE) => (n.localName ?? n.nodeName ?? '').toLowerCase()
export function all(n: XE, name: string): XE[] { const o: XE[] = [], w = name.toLowerCase(); const go = (x: XE) => { for (let c = x?.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { if (local(c) === w) o.push(c); go(c) } }; go(n); return o }
export const kids = (n: XE, name?: string): XE[] => { const o: XE[] = []; for (let c = n?.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (!name || local(c) === name.toLowerCase())) o.push(c); return o }
export const one = (n: XE, ...path: string[]): XE | null => { let x = n; for (const p of path) { x = x && kids(x, p)[0]; if (!x) return null } return x }
export const at = (n: XE, a: string): string => n?.getAttribute?.(a) ?? ''
export const text = (n: XE): string => n?.textContent ?? ''
