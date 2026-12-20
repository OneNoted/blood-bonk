import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { lab, league, memory } from "./lab.mjs"

const player = lab()
const suite = memory(new WebAssembly.Module(readFileSync(".build/fixture.wasm")))
const size = player.app.save_bytes()
const font = suite.alloc(player.app.font_bytes())
const pixels = suite.alloc(player.app.pixel_count() * 4)
const result = suite.alloc(size)
const worker = memory(league)
const text = worker.alloc(worker.app.archive_limit())
const raw = worker.alloc(size)

function receive(data, minimum = 0) {
  const src = Buffer.from(data)
  worker.bytes(text, src.length).set(src)
  if (!worker.app.unpack(text, src.length, raw, size)) return 0
  return worker.app.receive_save(raw, raw, minimum)
}

function verify(file) {
  const { app, raw: record, bytes } = player
  bytes(record, size).set(file)
  const hash = app.hash(record, size)
  const encoded = file.toString("base64")
  assert.equal(receive(JSON.stringify([hash, encoded])), 4)
  assert.deepEqual(Buffer.from(worker.bytes(raw, size)), file)
  assert.equal(receive(JSON.stringify([hash + 1, encoded])), 0)
  worker.check()
}

for (const [v, drops] of [[1, 44], [2, 47], [3, 72], [4, 2]]) {
  test("load original v" + v + ", migrate to the current file and send to the Worker", () => {
    const original = readFileSync("tests/fixtures/v" + v + ".bin")
    const old = lab()
    assert.ok(old.load(original))
    assert.ok(old.desc().startsWith(drops + " drops, "))
    const upgraded = old.save()
    assert.deepEqual(original.subarray(8, 256), upgraded.subarray(8, 256))
    verify(upgraded)
    const restored = lab()
    assert.ok(restored.load(upgraded))
    assert.equal(restored.desc(), old.desc())
    if (v === 4) assert.deepEqual(upgraded, original)
    if (v >= 3) {
      suite.bytes(result, size).set(upgraded)
      suite.app.migrated(pixels, player.app.pixel_count(), font, player.app.font_bytes(), result, v)
    }
    upgraded[0] = 0
    assert.equal(restored.load(upgraded), false)
    assert.equal(restored.desc(), old.desc())
  })
}

test("the browser and Worker validate the incoming file even when the previous file was valid", () => {
  const { app, bytes, state, raw: record, text: input } = player
  const copy = player.save()
  function parse(json) {
    const data = Buffer.from(json)
    bytes(input, data.length).set(data)
    return app.unpack(state, input, data.length, record, size) && app.restore(state, record, record, 987654, 3)
  }
  const encoded = copy.toString("base64")
  const sum = app.hash(record, size) >>> 0
  const valid = JSON.stringify([sum, encoded], null, 2)
  assert.equal(receive(valid), 4)
  assert.equal(receive(valid, 5), 0)
  assert.equal(parse(valid), 1)
  for (const bad of [valid.slice(0, -1), valid + "0", valid.replace(encoded, encoded.slice(4)),
    valid.replace(encoded, encoded.replace("=", "A")), JSON.stringify([sum, encoded, 0])]) {
    assert.equal(parse(bad), 0)
    assert.equal(receive(bad), 0)
  }
  copy[0] = 0
  bytes(record, size).set(copy)
  const corrupt = JSON.stringify([app.hash(record, size), copy.toString("base64")])
  assert.equal(receive(valid), 4)
  assert.equal(receive(corrupt), 0)
  assert.equal(parse(valid), 1)
  assert.equal(parse(corrupt), 0)
  assert.equal(receive(valid), 4)
  worker.check()
  player.check()
})

const cases = [
  "rapid purchases with an empty wallet", "Annex, soda and offline trips", "compose and replay a custom choir",
  "all 30 distinct machines", "swarm, singularity and saved slides", "complete mailbox tasks once",
  "export, cancel and delayed reset", "24 ward fixtures and a new shift", "research library and pagination", "chat with Dr. Clot",
]
for (const phone of [false, true]) {
  for (const [id, name] of cases.entries()) {
    test((phone ? "touch " : "desktop ") + name, () => {
      suite.app.play(pixels, player.app.pixel_count(), font, player.app.font_bytes(), phone, id, result)
      const save = Buffer.from(suite.bytes(result, size))
      suite.check()
      verify(save)
      assert.ok(player.load(save))
      player.check()
    })
  }
}
