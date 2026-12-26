import { mkdirSync, readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"

const app = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(".build/tools.wasm"))).exports
app.__wasm_call_ctors()
const count = 2120000
const pixels = app.blood_alloc(count * 4, 8)
const raw = ["-size", "400x210", "-depth", "8", "rgba:-"]

function render(frame) {
  new Uint32Array(app.memory.buffer, pixels, count).fill(0)
  app.poster(pixels, count, frame)
  return Buffer.from(new Uint8Array(app.memory.buffer, pixels + 8, 400 * 210 * 4))
}

execFileSync("magick", [...raw, "-sample", "300%", "-strip", "web/cover.png"], { input: render(-1) })
mkdirSync("docs", { recursive: true })
execFileSync("magick", [
  "-delay", "5", ...raw, "-sample", "200%", "-loop", "0", "-layers", "Optimize", "-strip", "docs/bonk.gif"
], { input: Buffer.concat(Array.from({ length: 60 }, (_, i) => render(i))) })
