// Checks the lives counter. Deaths take the game's own path at $4185, level completion the one at $41F5.
import assert from 'node:assert/strict'
import '../docs/src/cpu.js'
import '../docs/src/agat7.js'
import '../docs/src/program.js'
import '../docs/src/fixes.js'

const HZ = Agat7.CPU_HZ, LOOP = 0x40ac, GAME_OVER = 0x41cc, PROMPT = 0x423c

function game(patches) {
  const agat = new Agat7(WAY_IN_HELL), { cpu, ram } = agat
  agat.patches = patches
  agat.reset()
  const until = (...stops) => {
    const limit = cpu.cycles + 60 * HZ
    do { agat.run(cpu.cycles + 1); assert(cpu.cycles < limit, 'timed out') } while (!stops.includes(cpu.pc))
    return cpu.pc
  }
  // Play for a second: the Space that started the level stays latched until the game polls the keys.
  const play = () => { agat.run(cpu.cycles + HZ); until(LOOP) }
  return {
    get lives() { return ram[0x43c8] },
    start(early) { if (early) agat.run(cpu.cycles + 9 * HZ); else until(PROMPT); agat.press(0x20); until(LOOP) },
    die() { play(); cpu.pc = 0x4185; return until(LOOP, GAME_OVER) === GAME_OVER },
    finish() { play(); cpu.pc = 0x41f5; until(PROMPT); agat.press(0x20); until(LOOP) },
    restart() { agat.press(0x20); until(PROMPT); agat.press(0x20); until(LOOP) },
  }
}

for (const early of [false, true]) {
  const g = game(FIXES.nineLives)
  g.start(early)
  assert.equal(g.lives, 9)
  g.finish()
  assert.equal(g.lives, 9, 'no extra life per level')
  for (let left = 8; left > 0; left--) { assert.equal(g.die(), false); assert.equal(g.lives, left) }
  assert.equal(g.die(), true, 'ninth death ends the game')
  g.restart()
  assert.equal(g.lives, 9, 'a new game starts with 9 again')
}

const g = game([])
g.start(false)
assert.equal(g.lives, 0)
assert.equal(g.die(), false)
assert.equal(g.lives, 255)
const h = game([])
h.start(true)
assert.equal(h.lives, 255, 'early Space skips the increment')
const k = game([])
k.start(false)
k.finish()
assert.equal(k.lives, 1)
assert.equal(k.die(), true)
console.log('PASS lives')
