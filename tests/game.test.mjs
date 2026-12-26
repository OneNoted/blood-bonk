import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { lab, league, memory } from "./lab.mjs"

const player = lab()
const suite = memory(new WebAssembly.Module(readFileSync(".build/tools.wasm")))
const size = player.app.save_bytes()
const font = suite.alloc(player.app.font_bytes())
const pixels = suite.alloc(player.app.pixel_count() * 4)
const result = suite.alloc(size)
const worker = memory(league)
const text = worker.alloc(worker.app.archive_limit())

function receive(data, minimum = 0) {
  const src = Buffer.from(data)
  worker.bytes(text, src.length).set(src)
  return worker.app.receive_save(text, src.length, minimum)
}

function verify(file) {
  const data = player.archive(file)
  const [hash, encoded] = JSON.parse(data)
  assert.equal(receive(data), 4)
  assert.equal(receive(JSON.stringify([hash + 1, encoded])), 0)
  worker.check()
}

const originals = [
  { version: 1, drops: 44, used: 856, checksum: -1051344006 },
  { version: 2, drops: 47, used: 2112, checksum: 1619991998 },
  { version: 3, drops: 72, used: 2680, checksum: 677050950 },
  { version: 4, drops: 2, used: 3128, checksum: -1933366999 },
]

for (const { version: v, drops, used, checksum } of originals) {
  test("load original v" + v + ", migrate to the current file and send to the Worker", () => {
    const original = readFileSync("tests/fixtures/v" + v + ".bin")
    const old = lab()
    const archived = JSON.stringify([checksum, original.toString("base64")])
    assert.equal(old.archive(original), archived)
    assert.equal(receive(archived), v === 1 ? 0 : v)
    assert.equal(receive(archived, v + 1), 0)
    assert.ok(old.load(original))
    assert.ok(old.desc().startsWith(drops + " drops, "))
    const upgraded = old.save()
    assert.deepEqual(original.subarray(8, 256), upgraded.subarray(8, 256))
    verify(upgraded)
    const restored = lab()
    assert.ok(restored.load(upgraded))
    assert.equal(restored.desc(), old.desc())
    if (v === 4) assert.deepEqual(upgraded, original)
    const padded = Buffer.from(original).fill(127, used)
    assert.equal(receive(old.archive(padded)), v === 1 ? 0 : v)
    assert.ok(restored.load(padded))
    assert.deepEqual(restored.save(), upgraded)
    if (v >= 3) {
      suite.bytes(result, size).set(upgraded)
      suite.app.migrated(pixels, player.app.pixel_count(), font, player.app.font_bytes(), result, v)
    }
    upgraded[0] = 0
    assert.equal(restored.load(upgraded), false)
    assert.equal(restored.desc(), old.desc())
  })
}

test("old compiler padding is ignored on import and cleared on export", () => {
  const clean = readFileSync("tests/fixtures/v4.bin")
  const padded = Buffer.from(clean)
  padded.write("alk", 1133)
  const session = lab()
  assert.ok(session.load(padded))
  assert.deepEqual(session.save(), clean)
})

test("the browser and Worker validate the incoming file even when the previous file was valid", () => {
  const { app, bytes, state, text: input } = player
  const copy = player.save()
  function parse(json) {
    const data = Buffer.from(json)
    bytes(input, data.length).set(data)
    return app.restore(state, input, data.length, 987654, 3)
  }
  const [hash, encoded] = JSON.parse(player.archive(copy))
  const sum = hash >>> 0
  const valid = JSON.stringify([sum, encoded], null, 2)
  assert.equal(receive(valid), 4)
  assert.equal(receive(valid, 5), 0)
  assert.equal(parse(valid), 1)
  for (const bad of [
    valid.slice(0, -1), valid + "0", valid.replace(encoded, encoded.slice(4)),
    valid.replace(encoded, encoded.replace("=", "A")), JSON.stringify([sum, encoded, 0]),
    valid.replace(String(sum), "+" + sum), valid.replace(String(sum), "0" + sum),
    valid.replace(String(sum), String(sum + 4294967296)), valid.replace(String(sum), "999999999999999999999"),
  ]) {
    assert.equal(parse(bad), 0)
    assert.equal(receive(bad), 0)
  }
  const malformed = Buffer.from(copy)
  malformed[624] = 2
  const badFlag = player.archive(malformed)
  assert.equal(parse(badFlag), 0)
  assert.equal(receive(badFlag), 0)
  copy[0] = 0
  const corrupt = player.archive(copy)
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
