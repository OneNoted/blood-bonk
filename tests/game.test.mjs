import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { lab } from "./lab.mjs"

const fixtures = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(".build/fixture.wasm"))).exports
const fixture = fixtures.blood_alloc(8192, 8)
function scenario(id) {
  assert.ok(fixtures.scenario(fixture, id))
  return Buffer.from(new Uint8Array(fixtures.memory.buffer, fixture, 8192))
}

for (const [v, drops] of [[1, 44], [2, 47], [3, 72]]) {
  test("migrate original v" + v + " in the released WASM and resave in the Worker", () => {
    const player = lab()
    const original = readFileSync("tests/fixtures/v" + v + ".bin")
    assert.equal(player.load(original), true)
    assert.ok(player.desc().startsWith(drops + " drops, "))
    const upgraded = player.save()
    assert.deepEqual(original.subarray(8, 256), upgraded.subarray(8, 256))
    const restored = lab()
    assert.ok(restored.load(upgraded))
    assert.equal(restored.desc(), player.desc())
    if (v === 3) {
      assert.equal(restored.name(408), "Glitch slush")
      restored.click(286, 440)
      assert.match(restored.name(450), /A4/)
      assert.match(restored.name(444), /On air/)
    }
    upgraded[0] = 0
    assert.equal(restored.load(upgraded), false)
    assert.equal(restored.desc(), player.desc())
  })
}

for (const mobile of [false, true]) {
  const size = mobile ? "touch" : "desktop"
  test(size + " shop tolerates rapid clicks before and after the wallet empties", () => {
    const p = lab(mobile)
    p.click(30, 30, 32, 1)
    assert.match(p.desc(), /^1 drop/)
    p.bonks(100)
    p.hold(30, 17)
    assert.ok(!p.desc().includes(", 0 per second."))
    for (let i = 0; i < 32; i++) p.click(30)
    assert.ok(p.has(1) && p.has(30) && !p.has(12))
    p.click(21, 601, 601, 601, 1)
    assert.ok(p.has(1) && p.has(21) && !p.has(12))
    p.save()
  })

  test(size + " Annex merges, mixes, plays and keeps time offline", () => {
    const p = lab(mobile)
    p.bonks(24)
    p.click(30, 286, 287, 295, 296, 288, 337, 341, 12, 360, 361, 12)
    p.click(400, 402, 403, 404, 406, 12)
    assert.equal(p.name(408), "Glitch slush")
    p.click(400, 407, 410, 406)
    assert.match(p.name(406), /Replace/)
    p.click(406, 12)
    assert.equal(p.name(408), "Founder fuel")
    const other = lab(mobile)
    assert.ok(other.load(p.save(), 106))
    other.click(190, 286, 360, 365, 366, 361)
    other.step(6)
    other.click(364, 363, 12)
    assert.ok(!other.has(408))
    other.save()
  })

  test(size + " compose and replay a custom choir in the background", () => {
    const p = lab(mobile)
    p.click(286, 440, 448)
    p.key(81)
    p.key(82)
    p.click(479, 445, 447, 444, 12)
    const restored = lab(mobile)
    assert.ok(restored.load(p.save()))
    const samples = restored.audio(90)
    assert.ok(samples.every(x => Number.isFinite(x) && Math.abs(x) < 0.9))
    assert.ok(samples.some(x => Math.abs(x) > 0.05))
    restored.click(286, 440)
    assert.match(restored.name(450), /C3/)
    assert.match(restored.name(451), /A3/)
    assert.match(restored.name(452), /B4/)
    restored.click(444, 12)
    assert.ok(restored.audio(44).slice(-4096).every(x => x === 0))
  })
}

for (const phone of [false, true]) {
  const size = phone ? "touch" : "desktop"

  test(size + " shop has 30 unique machines and direct navigation", () => {
    const p = lab(phone)
    const stock = new Set()
    for (let i = 0; i < (phone ? 8 : 6); i++) {
      p.click(500 + i)
      for (let j = 30; j < 60; j++) if (p.has(j)) stock.add(p.name(j))
    }
    assert.equal(stock.size, 30)
    p.click(14)
    assert.ok(p.has(30) && p.has(45))
    p.click(13)
    assert.ok(p.has(59))
  })

  test(size + " immersive swarm, singularity, and collectible result save across sessions", () => {
    const p = lab(phone)
    p.bonks(31)
    p.click(240, 241, 240)
    assert.ok(!p.has(240))
    p.bonks(45)
    p.step(7)
    p.click(550)
    p.bonks(46)
    assert.ok(!p.has(550))
    assert.ok(!p.desc().includes(", 0 per second."))
    const restored = lab(phone)
    assert.ok(restored.load(p.save()))
    assert.equal(p.desc(), restored.desc())
    restored.step(17)
    assert.ok(restored.desc().includes(", 0 per second."))
    restored.click(45, 551)
    assert.ok(!restored.has(551))
    restored.click(7, 552)
    const slides = Array.from({ length: 20 }, (_, i) => 553 + i)
    assert.equal(slides.filter(restored.has).length, 1)
    restored.click(12, 12)
    restored.step(121)
    restored.click(551, 7, 552)
    assert.equal(slides.filter(restored.has).length, 2)
    const loaded = lab(phone)
    assert.ok(loaded.load(restored.save()))
    loaded.click(7, 552)
    assert.deepEqual(slides.filter(loaded.has), slides.filter(restored.has))
  })

  test(size + " voice notes stream through the Blood mixer and save both edits", () => {
    const p = lab(phone)
    p.bonks(12)
    p.click(521)
    p.recording(0)
    assert.ok(p.audio(20).slice(-2000).every(x => x > 0.19))
    p.click(522)
    assert.ok(p.audio(40).slice(-1000).every(x => x === 0))
    p.click(522, 524, 524, 524, 526, 524, 527, 524, 12)
    assert.ok(!p.has(521))
    const copy = lab(phone)
    assert.ok(copy.load(p.save()))
    copy.click(6, 520, 530, 525)
    for (let i = 0; i < 100; i++) copy.step(0.12)
    assert.equal(copy.name(526), "Add Windows")
    copy.click(529, 16, 16, 16, 15, 529)
    assert.ok(copy.has(206))
  })

  test(size + " replies go to tasks, count real actions and deliver once", () => {
    const p = lab(phone)
    p.bonks(26)
    p.click(6, 210, 141)
    p.step(4)
    assert.ok(!p.has(203))
    p.bonks(20)
    p.step(1)
    p.click(203)
    assert.ok(!p.has(203))
    const copy = lab(phone)
    assert.ok(copy.load(p.save()))
    copy.click(6, 208, 210)
    assert.ok(!copy.has(203) && !copy.has(140))
  })
}

for (const phone of [false, true]) {
  const size = phone ? "touch" : "desktop"
  test(size + " export, cancel and delayed reset are distinct actions", () => {
    const p = lab(phone)
    p.bonks(12)
    p.click(10, 186, 185, 197, 188)
    assert.equal(p.name(197), "Cancel")
    assert.equal(p.name(185), "Export current lab")
    assert.ok(!p.has(190))
    p.step(1.05)
    assert.equal(p.name(190), "Erase lab")
    p.click(197, 12)
    assert.match(p.desc(), /^12 drops/)
    const backup = p.save()
    p.click(10, 188)
    p.step(1.05)
    p.click(190)
    assert.match(p.desc(), /^0 drops/)
    assert.notDeepEqual(p.save(), backup)
    assert.ok(p.load(backup))
    assert.match(p.desc(), /^12 drops/)
  })

  test(size + " all wards, final order and a new shift with collections intact", () => {
    const p = lab(phone)
    for (let i = 0; i < 24; i++) {
      assert.ok(p.load(scenario(i)))
      p.step(0.7)
      p.click(25, phone ? 507 : 505)
      assert.ok(p.has(59))
      p.save()
    }
    p.click(4, 190, 21, 17)
    assert.match(p.name(190), /Post-AGI/)
    p.click(190, 197, 190, 190, 130, 190)
    assert.match(p.desc(), /^0 drops, 0 per second/)
    const other = lab(phone)
    assert.ok(other.load(p.save()))
    other.click(7, 552)
    for (let id = 553; id < 573; id++) assert.ok(other.has(id))
    other.click(12, 12, 286, 287, 288)
    for (let id = 306; id < 338; id++) assert.ok(other.has(id))
  })
}

for (const phone of [false, true]) {
  const size = phone ? "touch" : "desktop"
  test(size + " library cards track study status and preserve their page", () => {
    const p = lab(phone)
    p.bonks(51)
    p.click(21, 26, 700)
    assert.ok(p.has(600))
    p.click(600)
    assert.ok(!p.has(600))
    p.click(15, 780)
    assert.equal(p.name(779), "Disaster recovery")
    p.click(779, 16, 12)
    assert.equal(p.name(700), "Vibe coding")
    p.click(12)
    assert.ok(p.has(1) && !p.has(600))
    p.save()
  })
}

test("on touch Dr. Clot can keep chatting without closing the dialogue", () => {
  const p = lab(true)
  p.bonks(16)
  p.click(30, 3)
  assert.equal(p.name(3), "Keep chatting")
  p.click(3, 3, 190)
  assert.ok(p.has(1))
  assert.equal(p.name(3), "Talk to Dr. Clot")
})
