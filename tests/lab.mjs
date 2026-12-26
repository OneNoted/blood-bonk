import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const release = process.env.OUT ?? "dist/release"
const game = new WebAssembly.Module(readFileSync(release + "/public/game.wasm"))
export const league = new WebAssembly.Module(readFileSync(release + "/worker/world.wasm"))

export function memory(module) {
  const app = new WebAssembly.Instance(module).exports
  app.__wasm_call_ctors()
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
  function archive(file) {
    assert.ok(file.length <= app.save_bytes())
    bytes(raw, file.length).set(file)
    return JSON.stringify([app.hash(raw, file.length), file.toString("base64")])
  }
  function load(file) {
    const input = Buffer.from(archive(file))
    bytes(text, input.length).set(input)
    return !!app.restore(state, text, input.length, 987654, 2)
  }
  function save() {
    const n = app.archive(state, 987654, text, app.archive_limit())
    const data = Buffer.from(JSON.parse(Buffer.from(bytes(text, n)).toString())[1], "base64")
    assert.equal(data.length, app.save_bytes())
    assert.equal(Buffer.from(bytes(text, n)).toString(), archive(data))
    host.check()
    return data
  }
  const desc = () => Buffer.from(bytes(text, app.describe(state, text, 192))).toString()
  return { ...host, state, text, archive, load, save, desc }
}
