// Optional repairs to the original code, applied on reset when switched on.
globalThis.FIXES = {
  // The monster table at $4800 has 16 pointers (levels 1.1 to 4.4), but the lookup at $4300
  // indexes it with circle * 4 + level and no limit. From 5.1 on it fetches junk pointers, and
  // the junk monsters get drawn over the game's own variables. Wrap the index instead, so that
  // circle 5 reuses the monsters of circle 1 and so on.
  lateLevels: [
    // $4303: JSR $5FA8, 4 x NOP, TAX   (was ASL, ASL, CLC, ADC $8018, ASL, TAX)
    { at: 0x4303, was: [0x0a, 0x0a, 0x18, 0x6d, 0x18, 0x80, 0x0a], now: [0x20, 0xa8, 0x5f, 0xea, 0xea, 0xea, 0xea] },
    // $5FA8, unused bytes: ASL, ASL, ADC $8018, ASL, AND #$1E, RTS
    { at: 0x5fa8, was: Array(9).fill(0xff), now: [0x0a, 0x0a, 0x6d, 0x18, 0x80, 0x0a, 0x29, 0x1e, 0x60] },
  ],
  // Nine lives, then game over. The original starts at 255 and adds one before every level, which
  // gives 0 on level 1.1 (or garbage if Space skips the addition). The counter has a single digit,
  // so there is no life per level here: it would show ':' after 9.
  nineLives: [
    { at: 0x400d, was: [0xa9, 0xff], now: [0xa9, 0x09] },                         // LDA #9
    { at: 0x422d, was: [0xee, 0xc8, 0x43], now: [0xea, 0xea, 0xea] },             // no INC $43C8
  ],
}
