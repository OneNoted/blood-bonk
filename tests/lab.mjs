import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const release = process.env.OUT ?? "dist/release"
const game = new WebAssembly.Module(readFileSync(release + "/public/game.wasm"))
export const league = new WebAssembly.Module(readFileSync(release + "/worker/world.wasm"))

export function memory(module) {
  const app = new WebAssembly.Instance(module).exports
  const guards = []
  const bytes = (at, size) => new Uint8Array(app.memory.buffer, at, size)
  function alloc(size) {
    const ptr = app.blood_alloc(size + 64, 8)
    bytes(ptr + size, 64).fill(143)
    guards.push(ptr + size)
    return ptr
  }
  function check() {
    for (const pos of guards) assert.ok(bytes(pos, 64).every(x => x === 143))
  }
  return { app, bytes, alloc, check }
}

export function lab() {
  const host = memory(game)
  const { app, bytes, alloc } = host
  const state = alloc(app.state_bytes())
  const canvas = alloc(app.pixel_count() * 4)
  const font = alloc(app.font_bytes())
  const raw = alloc(app.save_bytes())
  const text = alloc(app.archive_limit())
  app.start(state, canvas, app.pixel_count(), font, app.font_bytes(), 44, false)
  function load(file) {
    bytes(raw, app.save_bytes()).fill(0)
    bytes(raw, file.length).set(file)
    return !!app.load(state, raw, 987654, true, raw)
  }
  function save() {
    const n = app.archive(state, raw, raw, app.save_bytes(), text, app.archive_limit(), 987654)
    const data = Buffer.from(bytes(raw, app.save_bytes()))
    const json = JSON.stringify([app.hash(raw, data.length), data.toString("base64")])
    assert.equal(Buffer.from(bytes(text, n)).toString(), json)
    host.check()
    return data
  }
  const desc = () => Buffer.from(bytes(text, app.describe(state, text, 192))).toString()
  return { ...host, state, raw, text, load, save, desc }
}
