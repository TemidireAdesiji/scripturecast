import { contextBridge, ipcRenderer, webUtils } from 'electron'
contextBridge.exposeInMainWorld('cast', {
  call: (f: string, ...a: any[]) => ipcRenderer.invoke('call', f, a).then(r => { if (r.e) throw new Error(r.e); return r.r }),
  pcm: (b: ArrayBuffer) => ipcRenderer.send('pcm', b),
  on: (ch: string, f: (d: any) => void) => { if (!/^(state|frames|frame|toast|text|songs|decks|themes|bibles|caption|do|plan)$/.test(ch)) return () => {}; const h = (_: any, d: any) => f(d); ipcRenderer.on(ch, h); return () => ipcRenderer.off(ch, h) },
  pathOf: (f: File) => webUtils.getPathForFile(f), platform: process.platform
})
