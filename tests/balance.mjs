import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const binary = readFileSync(".build/pace.wasm")
const game = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const shift = game.blood_alloc(32768, 8)
const columns = game.columns()
const ptr = game.blood_alloc(columns * 8, 8)
const report = [0, 0.5, 1, 3, 5, 10, 20, 30, 60, 120, 240, 480, 720, 1440, 2880, 5760, 10080]
const rates = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1, 5, 10]
const fmt = x => x >= 10000 ? x.toExponential(2).replace("+", "") : +x.toFixed(2)

for (const clicks of rates) {
  assert.ok(Number.isInteger(clicks) && clicks > 0 && clicks <= 10)
  let last = 0
  console.log("Bonks/sec", clicks)
  console.log("Minutes | lifetime | base/sec | tap | orders | buys | research | wallet | gear types")
  for (const minute of report) {
    const step = minute <= 30 ? 1 : minute <= 240 ? 3 : minute <= 720 ? 6 : 15
    game.simulate(shift, ptr, columns, 60 * (minute - last), clicks, step, clicks >= 4)
    const stats = Array.from(new Float64Array(game.memory.buffer, ptr, columns))
    assert.ok(stats.every(x => Number.isFinite(x) && x >= 0))
    assert.equal(stats[0], minute * 60)
    const types = stats.slice(8).filter(Boolean).length
    if (minute) console.log(minute, ...stats.slice(1, 8).map(fmt), types)
    last = minute
    if (types === columns - 8) break
  }
}
