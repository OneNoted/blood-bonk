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
  const { app, session, fileKey, backupKey, save, copy } = io
  const metaKey = fileKey + "-sync"
  let meta = {}
  let remote, conflict, writing, serial = 0, switching = false
  let started = false

  try { meta = JSON.parse(localStorage.getItem(metaKey)) || {} } catch {}

  function persist() {
    try { localStorage.setItem(metaKey, JSON.stringify(meta)) } catch {}
  }

  function state(status) {
    app.cloud(session, remote?.id || meta.id || 0, conflict ? 4 : status, !!remote?.linked, capable)
  }
  state(0)

  function compare(next) {
    if (!io.decode(next.data) || !app.conflict(session, save, save)) throw new Error("Invalid snapshot")
    conflict = next
    state(4)
  }

  function adopt(next) {
    if (!io.restore(next.data, true)) throw new Error("Invalid snapshot")
    io.restored()
    conflict = null
    meta = { id: next.id, rev: next.rev }
    persist()
    io.store()
    state(2)
  }

  async function join() {
    const current = ++serial
    const next = await call("join")
    if (switching || current !== serial || !io.active()) return false
    remote = next
    if (conflict) {
      if (next.rev !== conflict.rev || next.id !== conflict.id) compare(next)
      return true
    }
    const checksum = next.data ? JSON.parse(next.data)[0] : undefined
    const lastSent = next.data && meta.sent === checksum && meta.id === next.id
    const synced = meta.id === next.id && next.rev > meta.rev ? meta.synced : undefined
    const divergent = !lastSent && (meta.id !== next.id || meta.rev !== next.rev)
    const recovered = !started && io.needsReview(checksum)
    if (next.data && !started && io.canAdopt(synced)) adopt(next)
    else if (next.data && (recovered || divergent)) compare(next)
    else {
      meta = { id: next.id, rev: next.rev, synced: checksum }
      persist()
      state(next.rev ? 2 : 0)
    }
    started = true
    return true
  }

  async function flush(keepalive = false, snapshot) {
    if (!started || switching || conflict || !remote || !io.ready()) return false
    while (writing) {
      if (!(await writing)) return false
      if (switching || conflict || !io.ready()) return false
      snapshot = undefined
    }
    const { id, rev } = meta
    const data = snapshot ?? io.store()
    if (!data) return false
    meta.sent = JSON.parse(data)[0]
    persist()
    state(1)
    const active = call("save", JSON.stringify({ id, rev, data }), keepalive).then(result => {
      if (id !== meta.id || switching || !io.active()) return false
      if (result.data) {
        compare(result)
        return false
      }
      meta = { id, rev: result.rev, synced: JSON.parse(data)[0] }
      persist()
      state(2)
      return true
    }).catch(() => {
      state(3)
      return false
    }).finally(() => { if (writing === active) writing = null })
    writing = active
    return active
  }

  function openLab(next) {
    if (next.data && !io.decode(next.data)) throw new Error("Invalid lab")
    io.stop()
    localStorage.removeItem(backupKey)
    if (next.data) localStorage.setItem(fileKey, next.data)
    else localStorage.removeItem(fileKey)
    meta = { id: next.id, rev: next.rev }
    persist()
    location.reload()
  }

  async function act(code, snapshot) {
    let outcome = 0
    try {
      if (code === 10 || code === 11) {
        if (!conflict) throw new Error("Missing snapshot")
        if (code === 11) adopt(conflict)
        else {
          meta = { id: conflict.id, rev: conflict.rev }
          conflict = null
          persist()
          if (!await flush()) outcome = 2
        }
      } else if (code === 6) {
        app.draft(session, copy)
        await call("profile", io.bytes(copy, app.card_size()).slice())
      } else if (conflict) outcome = 5
      else if (!await flush(false, snapshot)) outcome = 2
      else if (code === 7 || code === 8 || code === 9) {
        switching = true
        const next = code === 9 ? await call("signout") : await authenticate(code === 7)
        if (code === 7) {
          remote = next
          state(2)
          switching = false
          io.connect()
        } else {
          openLab(next)
          return
        }
      }
    } catch (error) {
      switching = false
      if (error.name === "NotAllowedError" || error.name === "AbortError") outcome = 3
      else if (error.name === "NotSupportedError" || error.name === "SecurityError") outcome = 4
      else outcome = 6
      if (code >= 7 && code <= 9) io.connect()
    }
    app.cloud_result(session, outcome)
  }

  return { join, act, flush, offline: () => state(3) }
}
