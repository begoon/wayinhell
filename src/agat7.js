// The parts of an Agat-7 that Way in Hell touches. Timing and I/O follow MAME's agat7 driver.
(() => {
  const CPU_HZ = 1021800
  const LINE_HZ = 15625            // 10.5 MHz dot clock / 672
  const LINES = 312                // 256 visible, about 50.08 frames per second
  const LINE_CYCLES = CPU_HZ / LINE_HZ
  const FLOATING = 0xff            // nothing drives the Agat-7 bus on unused ports

  class Agat7 {
    constructor(program) {
      this.program = program       // { load, bytes }, entered at its load address
      this.patches = []            // [{ at, was, now }], see fixes.js
      this.ram = new Uint8Array(0xc000)
      this.frame = new Uint8Array(32 * 256) // what the beam has drawn, 1 bit per pixel
      this.clicks = []             // cycle numbers at which the speaker flipped
      this.resets = 0
      this.cpu = new CPU(a => this.read(a), (a, v) => this.write(a, v))
      this.reset()
    }

    reset() {
      const { cpu, ram, program } = this
      ram.fill(0)
      ram.set(program.bytes, program.load)
      for (const { at, was, now } of this.patches) {
        if (was.some((byte, i) => ram[at + i] !== byte)) throw new Error(`unexpected code at $${at.toString(16)}`)
        ram.set(now, at)
      }
      this.frame.fill(0)
      this.key = 0                 // latched code with bit 7, or 0 when nothing is waiting
      this.videoBase = null        // until the game selects 256x256 mono mode
      this.line = 0
      this.nextLine = cpu.cycles + LINE_CYCLES
      cpu.a = cpu.x = cpu.y = 0
      cpu.s = 0xff
      cpu.p = 0x24
      cpu.pc = program.load
      cpu.illegal = null
      this.resets++
    }

    press(code) { this.key = code | 0x80 }

    read(a) {
      if (a < 0xc000) return this.ram[a]
      return a < 0xd000 ? this.io(a) : FLOATING
    }

    write(a, v) {
      if (a < 0xc000) this.ram[a] = v
      else if (a < 0xd000) this.io(a)
    }

    io(a) {
      switch (a & 0xfff0) {
        case 0xc000: return this.key
        case 0xc010: { const strobe = this.key & 0x80; this.key = 0; return strobe }
        case 0xc030: this.clicks.push(this.cpu.cycles - this.cpu.lag); return FLOATING
      }
      if (a >= 0xc700 && a < 0xc800) {
        if ((a & 3) === 3) this.videoBase = (a & 0x30) << 9
        return 0
      }
      return FLOATING
    }

    // Run until the CPU clock reaches `target`, drawing each scanline as the beam gets to it.
    run(target) {
      const { cpu } = this
      while (cpu.cycles < target) {
        cpu.step()
        // Leaving through the ROM (ESC on the game-over screen) or running into garbage: start over.
        if (cpu.pc >= 0xc000 || cpu.illegal) {
          this.lastExit = { pc: cpu.pc, illegal: cpu.illegal }
          this.reset()
        }
        while (cpu.cycles >= this.nextLine) {
          this.nextLine += LINE_CYCLES
          if (this.line < 256 && this.videoBase !== null) {
            const from = this.videoBase + this.line * 32
            this.frame.set(this.ram.subarray(from, from + 32), this.line * 32)
          }
          this.line = (this.line + 1) % LINES
        }
      }
    }
  }

  Object.assign(Agat7, { CPU_HZ, FRAME_HZ: LINE_HZ / LINES })
  globalThis.Agat7 = Agat7
})()
