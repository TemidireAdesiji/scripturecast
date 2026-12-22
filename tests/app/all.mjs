// Runs every app test, one at a time, so that timings are fair. Set SC_EXE to test a packaged copy.
import { spawn } from 'node:child_process'
const L = [['live'], ['voice'], ['voices'], ['getmodel'], ['fail'], ['content', 'songs'], ['content', 'slides'], ['content', 'themes'], ['content', 'sermons'], ['online'], ['netbibles'], ['extras'], ['service'], ['soak']]; let bad = 0
const go = async () => { for (let j; (j = L.shift());) await new Promise(r => { const [f, ...a] = j; let o = ''; const p = spawn(process.execPath, [`tests/app/${f}.mjs`, ...a]); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('exit', c => { if (c) bad++; console.log(`== ${j.join(' ')}\n${o.split('\n').filter(x => /FAIL|passed/.test(x)).join('\n')}`); r() }) }) }
await go(); process.exit(bad ? 1 : 0)
