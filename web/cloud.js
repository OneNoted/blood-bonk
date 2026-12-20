const capable = !!(globalThis.PublicKeyCredential?.parseCreationOptionsFromJSON &&
  PublicKeyCredential.parseRequestOptionsFromJSON && PublicKeyCredential.prototype.toJSON &&
  location.hostname !== "127.0.0.1")

async function call(path, body, keepalive = false) {
  const response = await fetch("./" + path, {
    method: "POST",
    body,
    keepalive,
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  })
  if (!response.ok && !(path === "save" && response.status === 409)) throw new Error("Request failed")
  return response.json()
}

async function authenticate(register) {
  if (!capable) throw new DOMException("Unavailable", "NotSupportedError")
  const options = await call(register ? "link" : "login")
  const credential = register
    ? await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })
    : await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })
  return call("verify", JSON.stringify(credential.toJSON()))
}

export function cloudStorage(io) {
  const { app, session, fileKey, alloc, bytes, now } = io
  const backupKey = fileKey + "-previous"
  const metaKey = fileKey + "-sync"
  const raw = alloc(app.save_bytes())
  const limit = app.archive_limit()
  const text = alloc(limit)
  const fields = alloc(16)
  const card = alloc(app.card_size())
  const encoder = new TextEncoder(), decoder = new TextDecoder()
  let writing

  function incoming(data = "") {
    if (typeof data !== "string" || data.length > limit) throw new Error("Invalid lab file")
    const { read, written } = encoder.encodeInto(data, bytes(text, limit))
    if (read !== data.length || !app.unpack(session, text, written, raw, app.save_bytes())) throw new Error("Invalid lab file")
    return [raw, raw, now()]
  }

  function restore(data, source) {
    try { return !!app.restore(session, ...incoming(data), source) }
    catch { return false }
  }

  function encode() {
    const n = app.archive(session, raw, raw, app.save_bytes(), text, limit, now())
    if (!n) throw new Error("Could not export lab")
    return decoder.decode(bytes(text, n))
  }

  function store(reset = false) {
    if (!io.active() || !app.writable(session)) return
    try {
      const data = encode()
      const current = localStorage.getItem(fileKey)
      if (current && !reset) localStorage.setItem(backupKey, current)
      localStorage.setItem(fileKey, data)
      if (reset) localStorage.removeItem(backupKey)
      app.save_result(session, true)
      return data
    } catch { app.save_result(session, false) }
  }

  function persist() {
    const flags = app.metadata(session, fields, 4, card)
    const [id, rev, synced, sent] = new Int32Array(app.memory.buffer, fields, 4)
    const meta = { id: id >>> 0, rev: rev >>> 0, card: Array.from(bytes(card, app.card_size())) }
    if (flags & 1) meta.synced = synced
    if (flags & 2) meta.sent = sent
    try { localStorage.setItem(metaKey, JSON.stringify(meta)) } catch {}
    return meta
  }

  let meta = {}, damaged = false
  try { meta = JSON.parse(localStorage.getItem(metaKey)) || {} } catch {}
  if (Array.isArray(meta.card) && meta.card.length === app.card_size()) bytes(card, app.card_size()).set(meta.card)
  try {
    const primary = localStorage.getItem(fileKey)
    const backup = localStorage.getItem(backupKey)
    if ((primary || backup) && !restore(primary, 0)) {
      if (restore(backup, 1)) localStorage.setItem(fileKey, backup)
      else damaged = true
    }
  } catch { damaged = true }
  app.startup(session, meta.id, meta.rev, meta.synced, meta.sent, Number.isInteger(meta.synced),
    Number.isInteger(meta.sent), card, capable, damaged, now())

  function arrive(next, rejected = false) {
    if (!io.active()) return false
    const action = app.arrive(session, next.id, next.rev, !!next.linked, next.fresh !== false, ...incoming(next.data), rejected)
    if (!action) throw new Error("Invalid cloud save")
    if (action === 2) store()
    persist()
    return action !== 3
  }

  async function join() {
    if (writing) await writing
    arrive(await call("join"))
  }

  async function flush(keepalive = false, snapshot) {
    while (writing) {
      if (!await writing) return false
      snapshot = undefined
    }
    if (!app.can_upload(session) || !io.active()) return false
    const data = snapshot ?? store()
    if (!data || !app.sending(session)) return false
    const { id, rev } = persist()
    writing = call("save", JSON.stringify({ id, rev, data }), keepalive).then(result => {
      if (result.data) return arrive(result, true)
      if (!io.active() || !app.uploaded(session, id, result.rev)) return false
      persist()
      return true
    }).catch(() => {
      app.uploaded(session, id, 0)
      return false
    }).finally(() => { writing = null })
    return writing
  }

  function openLab(next) {
    if (next.data && !restore(next.data, 3)) throw new Error("Invalid lab")
    io.stop()
    localStorage.removeItem(backupKey)
    if (next.data) localStorage.setItem(fileKey, next.data)
    else localStorage.removeItem(fileKey)
    app.switch_lab(session, next.id, next.rev)
    persist()
    location.reload()
  }

  async function act(code) {
    let outcome = 0
    try {
      const action = app.begin_action(session, code, now())
      if (action === 0) outcome = 5
      if (action === 2) { store(); persist() }
      if (action === 3) {
        app.draft(session, card)
        await call("profile", bytes(card, app.card_size()).slice())
      }
      if (action === 1) {
        if (!await flush(false, code === 4 ? store() : undefined)) outcome = 2
        else if (app.switching(session, code)) {
          const next = code === 9 ? await call("signout") : await authenticate(code === 7)
          if (code !== 7) return openLab(next)
        }
      }
    } catch (error) {
      if (error.name === "NotAllowedError" || error.name === "AbortError") outcome = 3
      else if (error.name === "NotSupportedError" || error.name === "SecurityError") outcome = 4
      else outcome = 6
    }
    app.cloud_result(session, code, outcome)
    persist()
    io.connect()
  }

  async function importFile(file) {
    if (file.size <= limit && restore(await file.text(), 2)) return flush(false, store())
    app.save_result(session, false)
  }

  return { join, act, flush, store, persist, encode, importFile }
}
