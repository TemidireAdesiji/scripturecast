// Builds the app into dist. Names come from app.config.json.
import { build } from 'esbuild'; import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
const cfg = JSON.parse(readFileSync('app.config.json', 'utf8')); rmSync('dist', { recursive: true, force: true }); mkdirSync('dist/ui', { recursive: true }); mkdirSync('dist/ort', { recursive: true })
const W = { inter: [400, 500, 600, 700, 800], 'source-serif-4': [400, 500, 600, 700], 'cormorant-garamond': [500, 700], oswald: [400, 500, 700], montserrat: [400, 600, 800] }
writeFileSync('src/ui/fonts.css', Object.entries(W).flatMap(([f, w]) => [...w.map(x => `@import "@fontsource/${f}/${x}.css";`), `@import "@fontsource/${f}/400-italic.css";`].filter(x => !(f === 'oswald' && /italic/.test(x)))).join('\n') + '\n')
const min = !process.argv.includes('--dev'), base = { bundle: true, minify: min, legalComments: 'none', logLevel: 'warning' }
const node = { ...base, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'koffi', 'sherpa-onnx-node'] }
await Promise.all([
  build({ ...node, entryPoints: { main: 'src/main/main.ts', preload: 'src/main/preload.ts', speech: 'src/main/speech.ts', ndi: 'src/main/ndi.ts' }, outdir: 'dist', outExtension: { '.js': '.cjs' }, define: { 'import.meta.url': '"file:///"' } }),
  build({ ...node, entryPoints: { mind: 'src/main/mind.ts' }, outdir: 'dist', outExtension: { '.js': '.cjs' }, alias: { 'onnxruntime-web': './node_modules/onnxruntime-web/dist/ort.wasm.min.js' } }),
  build({ ...base, platform: 'browser', format: 'esm', target: 'chrome140', entryPoints: { app: 'src/ui/app.tsx', output: 'src/ui/output.tsx' }, outdir: 'dist/ui', jsx: 'automatic', loader: { '.woff2': 'file', '.woff': 'empty' }, assetNames: 'fonts/[name]', external: ['cast://*'], define: { 'process.env.NODE_ENV': min ? '"production"' : '"development"' } })
])
const html = (js, cls = '') => `<!doctype html><html lang="en"${cls}><head><meta charset="utf-8"><title>${cfg.name}</title><link rel="stylesheet" href="${js}.css"></head><body><div id="root"></div><script type="module" src="${js}.js"></script></body></html>`
writeFileSync('dist/ui/index.html', html('app')); writeFileSync('dist/ui/output.html', html('output', ' style="background:transparent"').replace('<body>', '<body style="margin:0;overflow:hidden;background:transparent;cursor:none">').replace('</head>', '<style>@media print{body{overflow:visible!important}}@page{margin:0}</style></head>'))
for (const f of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) cpSync('node_modules/onnxruntime-web/dist/' + f, 'dist/ort/' + f)
cpSync('node_modules/pdfjs-dist/build/pdf.min.mjs', 'dist/ui/pdf.mjs'); cpSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'dist/ui/pdf.worker.mjs')
