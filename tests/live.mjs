import { chromium } from "playwright"
import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"

const site = "https://blood.notes.supply/"
const read = async path => {
  const request = await fetch(site + path, { signal: AbortSignal.timeout(20000) })
  assert.equal(request.status, 200, path)
  const expected = await readFile("dist/release/public/" + path)
  assert.ok(expected.equals(Buffer.from(await request.arrayBuffer())), path + " differs from the release")
}
await Promise.all(["game.wasm", "platform.js", "cloud.js", "font.js", "screen.css", "cover.png", "nunito.woff2"].map(read))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 864 } })
  const errors = []
  let packets = 0
  page.on("pageerror", e => errors.push(e.message))
  page.on("response", r => {
    if (r.request().method() === "POST") console.log(new URL(r.url()).pathname, r.status())
    if (r.status() >= 400) errors.push(r.url() + " " + r.status())
  })
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (payload.length === 768) packets++
    })
    socket.on("socketerror", e => errors.push(e))
  })
  await page.goto(site)
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), site)
  const action = i => page.locator('[data-action="' + i + '"]')
  await action(263).waitFor()
  await action(263).click()
  await action(1).waitFor()
  await action(252).waitFor()
  await action(800).click()
  await action(860).click()
  await action(29).click()
  await action(30).waitFor()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("blood-bonk-lab-sync") || "{}").rev > 0)
  await action(5).click()
  await action(150).waitFor()
  await action(198).waitFor()
  await action(252).click()
  await action(255).waitFor()
  assert.ok(packets > 0)
  assert.deepEqual(errors, [])
  console.log(site, "Release assets, lab, cloud save, live standings and passkey option verified.")
} finally {
  await browser.close()
}
