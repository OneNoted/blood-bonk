import { readFileSync } from "node:fs"

const game = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(".build/tools.wasm"))).exports
game.__wasm_call_ctors()
const ptr = game.blood_alloc(game.capacity() * 8, 8)
const rates = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1, 5, 10]
const fmt = x => x >= 10000 ? x.toExponential(2).replace("+", "") : +x.toFixed(2)

for (const clicks of rates) {
  if (!Number.isInteger(clicks) || clicks < 1 || clicks > 10) throw new RangeError("Choose 1 to 10 bonks per second")
  const rows = game.simulate(ptr, game.capacity(), clicks)
  console.log("Bonks/sec", clicks)
  console.log("Minutes | lifetime | base/sec | tap | orders | buys | research | wallet | gear types")
  for (let i = 0; i < rows; i++) {
    const row = new Float64Array(game.memory.buffer, ptr + i * game.columns() * 8, game.columns())
    console.log(...Array.from(row, fmt))
  }
}
