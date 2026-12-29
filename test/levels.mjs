// Plays 68 levels in a row with random piloting, original and fixed code, one process per run.
// A level is "completed" after 12 s by taking the game's own level-complete jump to $41F5.
// Passes when no fixed run freezes or draws monsters outside the screen.
import { execFile } from 'node:child_process'
import os from 'node:os'
import { promisify } from 'node:util'
import '../docs/src/cpu.js'
import '../docs/src/agat7.js'
import '../docs/src/program.js'
import '../docs/src/fixes.js'

const LEVELS = 68, PLAY = 12, FROZEN = 60

function campaign(seed, fixed) {
  const HZ = Agat7.CPU_HZ, agat = new Agat7(WAY_IN_HELL), { cpu, ram } = agat
  if (fixed) { agat.patches = FIXES.lateLevels; agat.reset() }
  const resets = agat.resets
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  let level = '1.1', done = 0, gameOvers = 0, playing = 0, alive = 0, waiting = 0
  const stray = new Set()

  const write = agat.write.bind(agat)
  agat.write = (a, v) => { // $5EC3 stores monster pixels
    if (cpu.pc >= 0x5ec3 && cpu.pc <= 0x5ec5 && (a < 0x6000 || a >= 0x8000)) stray.add(level)
    write(a, v)
  }
  const step = cpu.step.bind(cpu)
  cpu.step = () => {
    const { pc, cycles } = cpu
    if (pc === 0x423c || pc === 0x41cc) { // waiting for Space: title, game over
      alive = cycles
      if (!waiting) waiting = cycles
      else if (cycles - waiting > HZ) { if (pc === 0x41cc) gameOvers++; agat.press(0x20); waiting = 0 }
    } else if (pc === 0x4018) {
      level = `${ram[0x8019] + 1}.${ram[0x8018] + 1}`
      playing = 0
    } else if (pc === 0x40ac) { // main loop
      alive = cycles
      playing ||= cycles
      if (cycles - playing > PLAY * HZ) { playing = 0; done++; cpu.pc = 0x41f5; return }
    }
    step()
  }

  let result = 'completed'
  for (let t = 0.5; done < LEVELS; t += 0.5) {
    agat.run(t * HZ)
    if (playing && random() < 0.5) agat.press([0x1a, 0x1a, 0x08, 0x15][Math.floor(random() * 4)])
    if (agat.resets > resets) { result = 'crashed'; break }
    if (cpu.cycles - alive > FROZEN * HZ) { result = 'froze'; break }
  }
  return { result, level, done, gameOvers, stray: [...stray] }
}

if (process.argv[2]) {
  console.log(JSON.stringify(campaign(Number(process.argv[2]), process.argv[3] === 'fixed')))
} else {
  const jobs = [1, 2, 3, 4, 5, 6].flatMap(seed => ['original', 'fixed'].map(kind => ({ seed, kind })))
  let bad = 0
  const worker = async () => {
    for (let job; (job = jobs.shift());) {
      const { stdout } = await promisify(execFile)(process.execPath, [import.meta.filename, job.seed, job.kind])
      const r = JSON.parse(stdout)
      if (job.kind === 'fixed' && (r.result !== 'completed' || r.stray.length)) bad++
      console.log(job.kind.padEnd(8), 'seed', job.seed, r.result, 'at', r.level, `(${r.done} levels, ${r.gameOvers} game overs)`,
        r.stray.length ? 'stray monsters: ' + r.stray.join(' ') : '')
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, os.availableParallelism() - 2)) }, worker))
  console.log(bad ? 'FAIL' : 'PASS')
  process.exit(bad ? 1 : 0)
}
