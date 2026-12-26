import { cloudStorage } from "./cloud.js"
import { makeFont } from "./font.js"

const root = document.querySelector("main")
const canvas = document.querySelector("canvas")
const ctx = canvas.getContext("2d", { alpha: false })
const message = document.querySelector("#message")
const upload = document.querySelector("#upload")
const actions = document.querySelector("#actions")
const reader = document.querySelector("#reader")
const decoder = new TextDecoder()
const fileKey = "blood-bonk-lab"

function status(text) {
  root.hidden = true
  message.hidden = false
  message.querySelector("p").textContent = text
  const retry = message.querySelector("button")
  retry.hidden = false
  retry.onclick = () => location.reload()
}

async function play() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch("./game.wasm"))
  const app = instance.exports
  app.__wasm_call_ctors()
  const alloc = bytes => app.blood_alloc(bytes, 8)
  const session = alloc(app.state_bytes())
  const pixels = alloc(app.pixel_count() * 4)
  const news = alloc(app.news_size())
  const controlBuffer = alloc(64 * 84)
  const copy = alloc(192)
  const audioFrames = 512
  const samples = alloc(audioFrames * 4)
  const font = await makeFont(app)
  const bytes = (at, count) => new Uint8Array(app.memory.buffer, at, count)
  const now = () => Date.now() / 1000
  app.start(session, pixels, app.pixel_count(), font.ptr, font.length,
    crypto.getRandomValues(new Uint32Array(1))[0], matchMedia("(prefers-reduced-motion: reduce)").matches)

  let mobile, image, layout, socket, reconnect
  let ownership = true, connecting = false
  let audio, cursor = 0

  function wake() {
    if (!window.AudioContext) return
    audio ??= new AudioContext({ latencyHint: "interactive" })
    if (audio.state === "suspended") audio.resume().catch(() => {})
  }

  function renderAudio() {
    if (audio?.state !== "running" || document.hidden) return
    const rate = app.audio_rate()
    cursor = Math.max(cursor, audio.currentTime)
    while (cursor < audio.currentTime + 0.045) {
      if (!app.audio(session, samples, audioFrames)) break
      const buffer = audio.createBuffer(1, audioFrames, rate)
      buffer.copyToChannel(new Float32Array(app.memory.buffer, samples, audioFrames), 0)
      const player = audio.createBufferSource()
      player.buffer = buffer
      player.connect(audio.destination)
      player.start(cursor)
      cursor += buffer.duration
    }
  }

  function resize() {
    mobile = innerWidth / innerHeight < 1.04
    const width = app.width(mobile) * 2
    const height = app.height(mobile) * 2
    root.style.setProperty("--ratio", width / height)
    canvas.width = width
    canvas.height = height
    image = new ImageData(new Uint8ClampedArray(app.memory.buffer, pixels + 8, width * height * 4), width, height)
    layout = null
  }

  const nameInput = document.createElement("input")
  nameInput.type = "text"
  nameInput.id = "name"
  nameInput.placeholder = "Choose a lab name"
  nameInput.maxLength = 16
  nameInput.autocomplete = "off"
  nameInput.spellcheck = false
  nameInput.oninput = () => {
    const data = new TextEncoder().encode(nameInput.value)
    bytes(copy, data.length).set(data)
    app.set_name(session, copy, data.length)
  }
  nameInput.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing && !event.repeat) {
      event.preventDefault()
      app.key(session, event.keyCode, true)
      effects()
      nameInput.blur()
    } else if (event.key === "Escape") nameInput.blur()
  }

  function paint() {
    const key = app.render(session, pixels, app.pixel_count(), font.ptr, font.length, mobile)
    if (!image?.data.length) resize()
    ctx.putImageData(image, 0, 0)
    if (key === layout) return
    layout = key
    const count = app.controls(session, controlBuffer, 64)
    const fragment = document.createDocumentFragment()
    const focus = document.activeElement?.dataset.action
    const editing = nameInput.isConnected
    for (let i = 0; i < count; i++) {
      const row = controlBuffer + i * 84
      const [id, x, y, w, h] = new Int32Array(app.memory.buffer, row, 5)
      const name = bytes(row + 20, 64)
      const input = id === app.name_slot()
      const button = input ? nameInput : document.createElement("button")
      if (input && !editing) nameInput.value = decoder.decode(bytes(copy, app.name_value(session, copy, 192)))
      button.setAttribute("aria-label", decoder.decode(name.subarray(0, name.indexOf(0))))
      button.dataset.action = id
      button.style.left = 200 * x / canvas.width + "%"
      button.style.top = 200 * y / canvas.height + "%"
      button.style.width = 200 * w / canvas.width + "%"
      button.style.height = 200 * h / canvas.height + "%"
      button.onfocus = () => app.focus(session, id)
      button.onblur = () => app.focus(session, 0)
      if (!input) button.onclick = event => {
        if (event.detail === 0) {
          app.activate(session, id)
          effects()
        }
      }
      fragment.append(button)
    }
    actions.replaceChildren(fragment)
    if (focus) actions.querySelector(`[data-action="${focus}"]`)?.focus({ preventScroll: true })
  }

  const cloud = cloudStorage({
    app, session, fileKey, alloc, bytes, now, connect,
    active: () => ownership,
    stop: () => { ownership = false; clearTimeout(reconnect); socket?.close() },
  })

  function effects() {
    const code = app.request(session)
    switch (code) {
      case 1: {
        const link = document.createElement("a")
        link.download = "blood-bonk.bonk"
        link.href = URL.createObjectURL(new Blob([cloud.encode()], { type: "application/octet-stream" }))
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 5000)
        break
      }
      case 2: upload.click(); break
      case 3:
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
        else document.documentElement.requestFullscreen?.().catch(() => {})
        break
      case 5: cloud.flush(false, cloud.store(true)); break
      case 12: {
        const url = document.querySelector('link[rel="canonical"]').href
        const direct = () => window.prompt("Share Blood Bonk!", url)
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => app.copied(session), direct)
        else direct()
        break
      }
      default: if (code) cloud.act(code)
    }
  }

  upload.onchange = async () => {
    const file = upload.files[0]
    upload.value = ""
    if (file) await cloud.importFile(file)
  }

  function sendPointer(event, phase) {
    const bounds = canvas.getBoundingClientRect()
    const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width / 2)
    const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height / 2)
    app.pointer(session, x, y, phase, event.pointerType !== "mouse")
  }

  root.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || event.target === nameInput) return
    if (document.activeElement === nameInput) nameInput.blur()
    event.preventDefault()
    wake()
    root.setPointerCapture(event.pointerId)
    sendPointer(event, 1)
  }
  root.onpointermove = event => { if (event.isPrimary) sendPointer(event, 0) }
  root.onpointerup = event => {
    if (event.target === nameInput || !event.isPrimary || event.button !== 0) return
    sendPointer(event, 2)
    effects()
  }
  root.onpointercancel = root.onpointerleave = () => app.pointer(session, -1, -1, 3, false)
  root.addEventListener("wheel", event => {
    if (event.ctrlKey) return
    event.preventDefault()
    app.wheel(session, Math.sign(event.deltaY))
  }, { passive: false })

  function key(event) {
    if (event.target === nameInput) return
    if (event.type === "keydown") wake()
    if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Tab") return
    if (event.target.tagName === "BUTTON" && [" ", "Enter"].includes(event.key)) return
    if (event.key.length === 1 || ["ArrowLeft", "ArrowRight", "Escape", "Enter"].includes(event.key)) {
      event.preventDefault()
      if (!event.repeat) app.key(session, event.keyCode, event.type === "keydown")
      effects()
    }
  }
  window.addEventListener("keydown", key)
  window.addEventListener("keyup", key)
  window.addEventListener("blur", () => app.pointer(session, -1, -1, 3, false))

  function retry() {
    clearTimeout(reconnect)
    if (document.hidden || !ownership) return
    reconnect = setTimeout(connect, app.retry(session))
  }

  async function connect() {
    clearTimeout(reconnect)
    if (document.hidden || !ownership || connecting || socket?.readyState < 2) return
    connecting = true
    try {
      await cloud.join()
      if (document.hidden || !ownership) return
      const channel = new WebSocket(new URL("./live", location.href))
      socket = channel
      channel.binaryType = "arraybuffer"
      channel.onmessage = event => {
        if (channel !== socket || event.data.byteLength !== app.news_size()) return
        bytes(news, app.news_size()).set(new Uint8Array(event.data))
        if (app.news(session, news)) cloud.persist()
      }
      channel.onclose = () => { if (channel === socket) retry() }
    } catch { retry() } finally { connecting = false }
  }

  function pause() {
    app.pointer(session, -1, -1, 3, false)
    if (socket?.readyState === WebSocket.OPEN) {
      const report = app.flush(session)
      if (report > 0) socket.send(new Uint8Array([report]))
    }
    socket?.close()
    if (app.pause_lab(session)) cloud.flush(true, cloud.store())
  }

  function frame() {
    if (!ownership) return
    const jobs = app.frame(session, now(), !document.hidden && socket?.readyState === WebSocket.OPEN)
    paint()
    if (socket?.readyState === WebSocket.OPEN) {
      const report = app.transmit(session)
      if (report >= 0) socket.send(new Uint8Array([report]))
    }
    renderAudio()
    if (jobs & 2) cloud.flush()
    if (jobs & 1) {
      if (!(jobs & 2)) cloud.store()
      const description = decoder.decode(bytes(copy, app.describe(session, copy, 192)))
      if (reader.textContent !== description) reader.textContent = description
    }
    requestAnimationFrame(frame)
  }

  window.addEventListener("resize", resize)
  window.addEventListener("online", connect)
  window.addEventListener("pagehide", pause)
  document.addEventListener("visibilitychange", () => document.hidden ? pause() : connect())
  resize()
  paint()
  root.hidden = false
  message.hidden = true
  connect()
  requestAnimationFrame(frame)
  return new Promise(resolve => window.addEventListener("pagehide", () => { ownership = false; resolve() }, { once: true }))
}

async function boot() {
  if (!navigator.locks) return play()
  await navigator.locks.request(fileKey, { ifAvailable: true }, lock => {
    if (!lock) return status("This lab is already open in another tab. Close it before reopening here.")
    return play()
  })
}

window.addEventListener("pageshow", event => { if (event.persisted) location.reload() })
boot().catch(error => {
  console.error(error)
  status("Couldn't load the lab. Check your connection and try again.")
})
