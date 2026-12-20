import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const release = process.env.OUT ?? "dist/release"
const game = new WebAssembly.Module(readFileSync(release + "/public/game.wasm"))
const league = new WebAssembly.Module(readFileSync(release + "/worker/world.wasm"))

export function lab(phone = false) {
  const app = new WebAssembly.Instance(game).exports
  const world = new WebAssembly.Instance(league).exports
  const guards = []
  const bytes = (at, size) => new Uint8Array(app.memory.buffer, at, size)
  function alloc(size) {
    const ptr = app.blood_alloc(size + 64, 8)
    bytes(ptr + size, 64).fill(143)
    guards.push(ptr + size)
    return ptr
  }
  const state = alloc(app.state_bytes())
  const canvas = alloc(app.pixel_count() * 4)
  const size = 4100 * 95 * app.font_count()
  const font = alloc(size)
  const record = alloc(app.save_bytes())
  const workerRecord = world.blood_alloc(world.save_bytes(), 8)
  const controls = alloc(64 * 84)
  const samples = alloc(512 * 4)
  const pcm = alloc(app.voice_frames() * 4)
  const text = alloc(192)
  for (let i = 0; i < size; i += 4100) bytes(font + i, 1)[0] = 45
  app.start(state, canvas, app.pixel_count(), font, size, 44, false)
  let buttons = new Map()
  function render() {
    app.render(state, canvas, app.pixel_count(), font, size, phone)
    const n = app.controls(state, controls, 64)
    assert.ok(n > 0 && n < 64)
    buttons = new Map()
    for (let i = 0; i < n; i++) {
      const row = controls + i * 84
      const [id, x, y, w, h] = new Int32Array(app.memory.buffer, row, 5)
      const name = Buffer.from(bytes(row + 20, 64)).toString().split("\0")[0]
      assert.ok(name.length, "Unnamed control " + id)
      assert.ok(x >= 0 && y >= 0 && x + w <= app.width(phone) && y + h <= app.height(phone), name + " outside canvas")
      assert.ok(!buttons.has(id), "Duplicate " + id + " " + name)
      buttons.set(id, { x, y, w, h, name })
    }
    for (const pos of guards) assert.ok(bytes(pos, 64).every(x => x === 143))
    assert.ok(new DataView(app.memory.buffer).getUint32(canvas + 4, true) < app.pixel_count())
  }
  function button(id) {
    assert.ok(buttons.has(id), "Missing control " + id + " in " + [...buttons.keys()].join(", "))
    return buttons.get(id)
  }
  function click(...ids) {
    for (const id of ids) {
      button(id)
      app.activate(state, id)
      render()
    }
  }
  function step(seconds) {
    app.step(state, seconds)
    render()
  }
  function hold(id, n) {
    const { x, y, w, h } = button(id)
    const px = x + w / 2, py = y + h / 2
    app.pointer(state, px, py, 1, phone)
    for (let i = 0; i < n; i++) app.step(state, 0.13)
    app.pointer(state, px, py, 2, phone)
    render()
  }
  function bonks(n) {
    button(1)
    for (let i = 0; i < n; i++) {
      app.step(state, 0.11)
      app.activate(state, 1)
    }
    render()
  }
  function save() {
    app.save(state, record, 987654)
    const raw = Buffer.from(bytes(record, app.save_bytes()))
    new Uint8Array(world.memory.buffer, workerRecord, world.save_bytes()).set(raw)
    const sum = app.hash(record, raw.length)
    assert.ok(world.check_save(workerRecord, workerRecord, raw.length, sum, workerRecord), "Worker rejected game save")
    assert.equal(world.check_save(workerRecord, workerRecord, raw.length, sum + 1, workerRecord), 0)
    render()
    return raw
  }
  function load(raw, age = 0) {
    bytes(record, app.save_bytes()).fill(0)
    bytes(record, raw.length).set(raw)
    const ok = !!app.load(state, record, 987654 + age, true, record)
    render()
    return ok
  }
  function audio(blocks) {
    const data = new Float32Array(512 * blocks)
    for (let i = 0; i < blocks; i++) {
      if (app.audio(state, samples, 512, pcm, app.voice_frames())) data.set(new Float32Array(app.memory.buffer, samples, 512), i * 512)
    }
    return data
  }
  function recording(id) {
    assert.equal(app.recording(state), id)
    new Float32Array(app.memory.buffer, pcm, app.voice_frames()).fill(0.35)
    app.loaded(state, id, true)
    assert.equal(app.recording(state), -1)
  }
  const desc = () => Buffer.from(bytes(text, app.describe(state, text, 192))).toString()
  const has = id => buttons.has(id)
  const name = id => button(id).name
  const key = code => { app.key(state, code, true); app.key(state, code, false); render() }
  step(0.1)
  return { desc, recording, click, step, hold, bonks, save, load, audio, has, name, key }
}
