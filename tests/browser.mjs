import { chromium } from "playwright"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtemp, rm, readFile } from "node:fs/promises"
import { createServer } from "node:net"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { resolve } from "node:path"
import { tmpdir } from "node:os"
import { lab } from "./lab.mjs"

const pending = async (test, what, limit = 9000) => {
  const end = Date.now() + limit
  while (Date.now() < end) {
    if (await test()) return
    await delay(65)
  }
  assert.fail("Timed out waiting for " + what)
}

const scratch = await mkdtemp(resolve(tmpdir(), "blood-bonk-"))
const sock = createServer()
sock.listen(0, "127.0.0.1")
await once(sock, "listening")
const port = String(sock.address().port)
sock.close()
await once(sock, "close")
const host = "http://localhost:" + port
const server = spawn("node_modules/.bin/wrangler", [
  "dev", "--local", "--infer-origin-from-routes=false", "--persist-to", scratch, "--port", port,
  "--inspector-port", "0", "--show-interactive-dev-session=false"
], { env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, detached: true })
let log = ""
server.stdout.on("data", b => log += b)
server.stderr.on("data", b => log += b)
const errors = []
let browser

async function client(phone = false) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 864 },
    isMobile: phone, hasTouch: phone
  })
  if (!phone) {
    const session = await page.context().newCDPSession(page)
    await session.send("WebAuthn.enable")
    await session.send("WebAuthn.addVirtualAuthenticator", { options: {
      protocol:"ctap2", transport:"internal", hasResidentKey:true,
      hasUserVerification:true, isUserVerified:true, automaticPresenceSimulation:true,
    } })
  }
  const frames = []
  page.setDefaultTimeout(7500)
  page.on("pageerror", e => errors.push(e.message))
  page.on("websocket", ws => {
    ws.on("socketerror", e => errors.push(e))
    ws.on("framereceived", ({ payload }) => {
      if (payload.length === 768) frames.push(payload)
    })
  })
  const button = id => page.locator('[data-action="' + id + '"]')
  async function click(...ids) {
    for (const id of ids) {
      if (phone) await button(id).tap()
      else await button(id).click()
    }
  }
  const meta = () => page.evaluate(() => JSON.parse(localStorage.getItem("blood-bonk-lab-sync") || "{}"))
  const ready = async () => {
    await button(1).waitFor()
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("blood-bonk-lab-sync") || "{}").rev > 0)
  }
  let letJoinFinish
  if (phone) {
    const waiting = new Promise(resolve => { letJoinFinish = resolve })
    await page.route("**/join", async route => {
      await waiting
      const response = await route.fetch()
      const { fresh, ...older } = await response.json()
      assert.equal(fresh, true)
      await route.fulfill({ response, json: older })
    }, { times: 1 })
  }
  await page.goto(host)
  if (phone) {
    await click(1)
    letJoinFinish()
  }
  await button(263).waitFor()
  const capture = async key => {
    if (process.env.SHOTS) await page.screenshot({path: resolve(process.env.SHOTS, (phone ? "mobile-" : "desktop-") + key + ".png")})
  }
  await capture("welcome")
  if (phone) {
    await click(263)
  } else {
    await click(253)
    await button(263).waitFor()
    const name = page.getByRole("textbox")
    await name.fill("Plasma Unlimited")
    await click(254, 273)
    assert.equal(await name.inputValue(), "Plasma Unlimited")
    await name.press("Enter")
  }
  await ready()
  if (!phone) await page.getByRole("button", { name: "Lab ID, Plasma Unlimited" }).waitFor()
  await capture("start")
  await page.reload()
  await ready()
  assert.equal(await button(263).count(), 0)
  await click(252)
  assert.equal(await page.getByRole("textbox").inputValue(), phone ? "" : "Plasma Unlimited")
  await click(12)
  if (!phone) await page.getByRole("button", { name: "Lab ID, Plasma Unlimited" }).waitFor()
  await capture("lab")
  await pending(() => frames.length > 0, "first live board")
  return { page, button, click, frames, meta, ready, capture, phone }
}

async function multiplayer(a, b) {
  const [first, second] = await Promise.all([a.meta(), b.meta()])
  assert.notEqual(first.id, second.id)
  const incoming = b.frames.length
  await a.click(1, 1, 1)
  await pending(() => b.frames.slice(incoming).some(frame => frame.readUInt32LE(24) === first.id), "another lab's first place")
  await b.click(1, 1, 1, 1, 1, 1)
  await pending(() => a.frames.some(frame => frame.readUInt32LE(24) === second.id && frame.readUInt32LE(52) === first.id), "ranking change")
  const scores = a.frames.at(-1)
  assert.ok(scores.readUInt32LE(16) >= 5)
  assert.ok(scores.readUInt32LE(20) >= 1)
  await a.page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await a.page.bringToFront()
  await a.click(5, 198)
  await a.page.getByRole("button", { name: "Copied!" }).waitFor()
  assert.equal(await a.page.evaluate(() => navigator.clipboard.readText()), "https://blood.notes.supply/")
  await a.click(12)
  await b.page.bringToFront()
  for (const player of [a, b]) await player.click(5, 151, 152, 150, 12)
  console.log("Two browsers share a drive and see live rank changes")
}

async function shortcuts(p) {
  const { click, button, page, capture } = p
  await page.bringToFront()
  await click(7, 26, 15, 779)
  await capture("locked")
  await click(29)
  await button(59).waitFor()
  await click(829)
  await capture("equipment-last")
  await click(919, 12)
  await button(919).waitFor()
  await click(12)
  await click(6, 252, 12)
  await button(206).waitFor()
  await click(12, 7, 27, 12)
  await button(26).waitFor()
  await click(12, 286)
  for (let i=0; i<15 && !await page.getByRole("button", { name: "Claim order" }).count(); i++) {
    await click(1)
    if (await button(28).count()) break
  }
  await click(4, 28)
  await button(30).waitFor()
  await capture("order")
  await click(30)
  await page.getByRole("button", { name: "Claim order" }).waitFor()
  await click(4, 800)
  await capture("equipment")
  await click(860)
  await button(29).waitFor()
  await click(29, 21, 840, 12, 286, 360, 361, 368, 20)
  await button(930).waitFor()
  await capture("trip")
  await page.getByRole("button", { name: "Pick up Keith's souvenir" }).waitFor({ timeout: 17000 })
  await capture("arrived")
  await click(930, 364, 12)
  await button(930).waitFor({ state: "detached" })
  await button(30).waitFor()
  console.log("Orders, research, nested panels and a full field trip work on " + (p.phone ? "touch" : "desktop"))
}

async function touchShop(p) {
  const { click, button } = p
  await click(6)
  assert.equal(await button(520).count(), 0)
  await click(12, 500, 507, 500, 30, 30, 30, 30, 30)
  await button(1).waitFor()
  console.log("Touch controls, inbox and empty-wallet purchases")
}

async function accounts(p, other) {
  const { page, click, button, meta, ready } = p
  await page.bringToFront()
  const original = (await meta()).id
  await click(5, 252)
  const name = page.getByRole("textbox")
  const label = "Plasma Choir"
  await name.fill(label)
  await click(254, 275, 253)
  await pending(() => other.frames.some(frame => frame.includes(Buffer.from(label))), "updated public name")
  await click(255)
  await button(257).waitFor()
  const change = async action => {
    const before = (await meta()).id
    const reload = page.waitForEvent("load")
    await click(action, 262)
    await reload
    await ready()
    assert.notEqual((await meta()).id, before)
    await click(5, 252)
  }
  await change(257)
  await change(256)
  assert.equal((await meta()).id, original)
  assert.equal(await name.inputValue(), label)
  await click(12)
  if (await button(150).count()) await click(12)
  await button(1).waitFor()
  console.log("Passkey registration, guest switch and sign-in restore the original player")
}

async function conflict(p) {
  const { page, click, button } = p
  for (const choice of [259, 260]) {
    const saved = page.waitForResponse(r => r.url().endsWith("/save") && r.ok())
    await click(10, 189)
    await saved
    await page.waitForFunction(async () => {
      const { rev } = JSON.parse(localStorage.getItem("blood-bonk-lab-sync"))
      const server = await (await fetch("/join", {method:"POST"})).json()
      return rev === server.rev
    })
    const ok = await page.evaluate(async () => {
      const { id, rev } = JSON.parse(localStorage.getItem("blood-bonk-lab-sync"))
      const data = localStorage.getItem("blood-bonk-lab")
      return (await fetch("/save", { method:"POST", body:JSON.stringify({id, rev, data}) })).ok
    })
    assert.ok(ok)
    await click(12, 1, 10, 189, choice)
    await button(1).waitFor()
    const synced = await page.evaluate(async () => {
      const { id, rev } = JSON.parse(localStorage.getItem("blood-bonk-lab-sync"))
      const server = await (await fetch("/join", { method:"POST" })).json()
      return server.id === id && rev === server.rev
    })
    assert.ok(synced)
  }
  console.log("Both cloud save conflict choices synchronize revisions")
}

async function portability(p) {
  const { page, click, button, meta } = p
  const owner = (await meta()).id
  await page.bringToFront()
  await click(1, 1, 1, 10, 188)
  const downloading = page.waitForEvent("download")
  await click(185)
  const download = await downloading
  const path = resolve(scratch, "export.bonk")
  await download.saveAs(path)
  function inspect(text) {
    const sim = lab()
    assert.ok(sim.load(Buffer.from(JSON.parse(text)[1], "base64")))
    return sim.desc()
  }
  const original = inspect(await readFile(path, "utf8"))
  assert.doesNotMatch(original, /^0 drops/)
  const save = () => page.waitForResponse(r => r.url().endsWith("/save") && r.ok())
  const cleared = save()
  await click(190)
  await cleared
  const read = () => page.evaluate(() => localStorage.getItem("blood-bonk-lab"))
  assert.match(inspect(await read()), /^0 drops/)
  await click(10, 186)
  const choose = page.waitForEvent("filechooser")
  await click(190)
  const chosen = await choose
  const restored = save()
  await chosen.setFiles(path)
  await restored
  await button(1).waitFor()
  assert.equal(inspect(await read()), original)
  assert.equal((await meta()).id, owner)
  console.log("Settings exports a real .bonk file, resets and restores it without changing Lab ID")
}

async function deviceSync(p) {
  const { page, button, click } = p
  const syncKey = "blood-bonk-lab-sync"
  const fileKey = "blood-bonk-lab"
  async function snapshot() {
    await click(10, 189)
    await page.waitForFunction(([s, k]) => {
      const current = JSON.parse(localStorage.getItem(s))
      const [sum] = JSON.parse(localStorage.getItem(k))
      return current.synced === sum && !current.sent
    }, [syncKey, fileKey])
    const result = await page.evaluate(([s, k]) => [localStorage.getItem(s),localStorage.getItem(k)], [syncKey, fileKey])
    await click(12)
    return result
  }
  const first = await snapshot()
  await click(1, 1, 1, 1, 1)
  const later = await snapshot()
  assert.notEqual(first[1], later[1])
  const openEarlierDevice = async () => {
    await page.goto(host + "/licenses.txt")
    await page.evaluate(([s, k, previous]) => {
      localStorage.setItem(s, previous[0])
      localStorage.setItem(k, previous[1])
    }, [syncKey, fileKey, first])
  }
  const nextBoard = async () => {
    const n = p.frames.length
    await page.goto(host)
    await pending(() => p.frames.length>n, "new device connection")
  }
  await openEarlierDevice()
  await nextBoard()
  await button(1).waitFor()
  assert.equal(await button(259).count(), 0)
  const cash = encoded => {
    const sim = lab()
    assert.ok(sim.load(Buffer.from(JSON.parse(encoded)[1], "base64")))
    return sim.desc()
  }
  assert.equal(cash(await page.evaluate(k => localStorage.getItem(k), fileKey)), cash(later[1]))
  await openEarlierDevice()
  let release
  const gate = new Promise(resolve => { release = resolve })
  await page.route("**/join", async route => { await gate; await route.continue() }, { times: 1 })
  await page.goto(host)
  await click(1, 1)
  release()
  await button(259).waitFor()
  await click(260)
  await button(1).waitFor()
  assert.equal(cash(await page.evaluate(k => localStorage.getItem(k), fileKey)), cash(later[1]))
  console.log("A clean device follows the cloud, while new bonks during a slow join trigger a choice")
  await page.goto(host + "/licenses.txt")
  await page.evaluate(([k, previous]) => {
    localStorage.setItem(k + "-previous", previous)
    localStorage.setItem(k, "interrupted write")
  }, [fileKey, first[1]])
  await nextBoard()
  await button(259).waitFor()
  assert.equal(cash(await page.evaluate(k => localStorage.getItem(k), fileKey)), cash(first[1]))
  await click(260)
  await button(1).waitFor()
  assert.equal(cash(await page.evaluate(k => localStorage.getItem(k), fileKey)), cash(later[1]))
  console.log("A damaged primary save falls back locally without overwriting the cloud")
}

try {
  await pending(() => fetch(host).then(r => r.ok, () => false), "local Worker", 22000)
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" })
  const a = await client(), b = await client(true)
  await multiplayer(a, b)
  await touchShop(b)
  await accounts(a, b)
  await conflict(a)
  await portability(a)
  await deviceSync(a)
  await shortcuts(a)
  await shortcuts(b)
  assert.deepEqual(errors, [])
} catch (error) {
  console.error(log.slice(-1024))
  throw error
} finally {
  await browser?.close()
  if (server.exitCode === null) {
    const exit = once(server, "exit")
    process.kill(-server.pid, "SIGTERM")
    await exit
  }
  await rm(scratch, { recursive:true, force:true })
}
