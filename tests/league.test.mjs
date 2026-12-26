import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { lab, league, memory } from "./lab.mjs"

test("a named lab resumes its original profile and standings across compiler releases", () => {
  const worker = memory(league)
  const { app, alloc, bytes } = worker
  const fixture = name => readFileSync(new URL("./fixtures/" + name + ".bin", import.meta.url))
  const board = alloc(app.board_size())
  const profile = alloc(app.profile_size())
  const news = alloc(app.news_size())
  const previous = fixture("profile")
  const standings = fixture("board")
  const hello = fixture("news")
  assert.equal(app.profile_size(), previous.length)
  assert.equal(app.board_size(), standings.length)
  assert.equal(app.news_size(), hello.length)
  bytes(board, standings.length).set(standings)
  bytes(profile, previous.length).set(previous)
  const id = app.player_id(profile)
  assert.equal(id, 413829)
  assert.equal(app.open_lab(board, profile, news, 1, 987655, 2, 0, true), 0)
  assert.deepEqual(Buffer.from(bytes(profile, previous.length)), previous)
  assert.deepEqual(Buffer.from(bytes(board, standings.length)), standings)
  const reply = Buffer.from(bytes(news, hello.length))
  const withoutPadding = packet => Buffer.from(packet).fill(0, 697, 700)
  assert.deepEqual(withoutPadding(reply), withoutPadding(hello))

  const player = lab()
  const packet = player.alloc(player.app.news_size())
  const fields = player.alloc(16)
  const card = player.alloc(player.app.card_size())
  const identity = previous.subarray(40, 60)
  player.bytes(card, identity.length).set(identity)
  const save = fixture("v4")
  const archive = player.archive(save)
  const [checksum] = JSON.parse(archive)
  player.bytes(player.text, archive.length).set(Buffer.from(archive))
  const revision = 23
  const { app: client, state } = player
  assert.equal(client.restore(state, player.text, archive.length, 987654, 0), 1)
  client.startup(state, id, revision, checksum, 0, true, false, card, true, false, 987654)
  assert.equal(client.arrive(state, id, revision, true, false, player.text, archive.length, 987654, false), 1)
  for (const data of [hello, reply]) {
    player.bytes(packet, data.length).set(data)
    assert.equal(client.news(state, packet), 1)
    assert.equal(client.metadata(state, fields, 4, card), 1)
    assert.deepEqual([...new Uint32Array(client.memory.buffer, fields, 4)], [id, revision, checksum >>> 0, 0])
    assert.deepEqual(Buffer.from(player.bytes(card, identity.length)), identity)
  }
  assert.ok(player.desc().startsWith("2 drops, "))
  const badge = Buffer.from(player.bytes(card, client.card_size()))
  assert.equal(badge.readUInt32LE(0), 9)
  assert.equal(badge.toString("utf8", 4).replace(/\0+$/, ""), "Night Shift")

  app.open_lab(board, profile, news, 1, 987656, 2, 10, false)
  assert.equal(app.player_id(profile), id)
  const today = Buffer.from(bytes(board, standings.length))
  assert.equal(today.readUInt32LE(20), id)
  assert.equal(today.readUInt32LE(24), 16)
  assert.deepEqual(today.subarray(28, 48), badge)
  worker.check()
  player.check()
})
