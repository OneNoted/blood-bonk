import { DurableObject } from "cloudflare:workers"
import league from "./world.wasm"
import { beginPasskey, finishPasskey, cookie, sessionFor, establish, reply, refused } from "./accounts.js"

const encoder = new TextEncoder()
const paths = new Set(["/live", "/join", "/save", "/profile", "/link", "/login", "/verify", "/signout"])

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!paths.has(url.pathname)) return refused(404)
    if (request.headers.get("Origin") !== url.origin) return refused(403)
    if (url.pathname === "/live") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return refused(426)
    } else {
      if (request.method !== "POST") return refused(405)
      const length = Number(request.headers.get("Content-Length") ?? 0)
      if (length > 24576 || (["/save", "/profile", "/verify"].includes(url.pathname) && !length)) return refused(413)
    }
    return env.WORLD.getByName("lobby").fetch(request)
  },
}

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const wasm = this.wasm = new WebAssembly.Instance(league).exports
    this.board = wasm.blood_alloc(wasm.board_size(), 8)
    this.profile = wasm.blood_alloc(wasm.profile_size(), 8)
    this.out = wasm.blood_alloc(wasm.news_size(), 8)
    this.card = wasm.blood_alloc(wasm.card_size(), 8)
    this.text = wasm.blood_alloc(wasm.archive_limit(), 8)
    this.buffer = wasm.blood_alloc(wasm.save_bytes(), 8)
    this.db = ctx.storage.kv
    const previous = this.db.get("board")
    if (previous?.byteLength === 256) {
      this.bytes(this.buffer, 256).set(new Uint8Array(previous))
      wasm.upgrade(this.board, this.buffer)
      this.persistBoard()
    } else if (previous?.byteLength === wasm.board_size()) {
      this.bytes(this.board, wasm.board_size()).set(new Uint8Array(previous))
    }
    this.lastSend = 0
  }

  bytes(ptr, length) {
    return new Uint8Array(this.wasm.memory.buffer, ptr, length)
  }

  persistBoard() {
    this.db.put("board", this.bytes(this.board, this.wasm.board_size()).slice().buffer)
  }

  player(account) {
    const data = this.bytes(this.profile, this.wasm.profile_size())
    data.fill(0)
    const old = this.db.get(account)
    if (old) data.set(new Uint8Array(old))
    return data
  }

  ensurePlayer(account) {
    const data = this.player(account)
    const wasm = this.wasm
    let id = wasm.player_id(this.profile) >>> 0
    if (!id) {
      let seed
      do {
        seed = wasm.profile_seed(crypto.getRandomValues(new Uint32Array(1))[0])
      } while (this.db.get("id:" + seed))
      const flags = wasm.open(this.board, this.profile, this.out, seed, Date.now() / 1000, Math.max(1, this.online()), 0, true)
      if (flags & 2) this.persistBoard()
      this.db.put(account, data.slice().buffer)
      id = wasm.player_id(this.profile) >>> 0
    }
    if (!this.db.get("id:" + id)) this.db.put("id:" + id, true)
    return id
  }

  online() {
    const players = new Set()
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState === WebSocket.OPEN) players.add(this.ctx.getTags(socket)[0])
    }
    return players.size
  }

  details(account) {
    const snapshot = this.db.get("save:" + account)
    return {
      id: this.ensurePlayer(account),
      linked: !!this.db.get("linked:" + account),
      rev: snapshot?.rev ?? 0,
      data: snapshot?.data,
    }
  }

  save(account, input) {
    const { id, rev, data } = input
    const key = "save:" + account
    const current = this.db.get(key)
    const wasm = this.wasm
    if (typeof id !== "number" || typeof rev !== "number" || typeof data !== "string") return refused()
    const result = wasm.revision(id, this.ensurePlayer(account), rev, current?.rev ?? 0, current?.data === data)
    if (result === 200) return reply({ rev: current.rev })
    if (result === 409) return reply(this.details(account), 409)
    if (result) return refused(result)
    const { read, written } = encoder.encodeInto(data, this.bytes(this.text, wasm.archive_limit()))
    if (read !== data.length || !wasm.unpack(this.text, written, this.buffer, wasm.save_bytes())) return refused()
    const version = wasm.receive_save(this.buffer, this.buffer, current?.version ?? 0)
    if (!version) return refused()
    const snapshot = { rev: rev + 1, data, version }
    if (current) this.db.put("backup:" + account, current)
    this.db.put(key, snapshot)
    return reply({ rev: snapshot.rev })
  }

  rename(account, body) {
    const wasm = this.wasm
    if (body.byteLength !== wasm.card_size()) return refused()
    const profile = this.player(account)
    this.bytes(this.card, body.byteLength).set(new Uint8Array(body))
    if (!wasm.rename(this.board, this.profile, this.card)) return refused()
    this.db.put(account, profile.slice().buffer)
    this.persistBoard()
    this.update(null, account, 0, false)
    return reply({ ok: true })
  }

  async fetch(request) {
    const url = new URL(request.url)
    const path = url.pathname
    const sid = cookie(request)
    const account = sessionFor(this.db, sid)
    const linked = (path === "/link" || path === "/signout") && account && this.db.get("linked:" + account)
    const denied = this.wasm.access(path === "/join", !!account, path === "/link", path === "/signout", !!linked)
    if (denied) return refused(denied)
    if (path === "/join") {
      if (account) return reply({ ...this.details(account), fresh: false })
      const owner = sid && this.db.get(sid) && !this.db.get("moved:" + sid) ? sid : crypto.randomUUID()
      if (owner === sid) this.db.put("moved:" + sid, true)
      return establish(this.db, owner, url, { ...this.details(owner), fresh: owner !== sid }, this.wasm)
    }
    if (path === "/live") {
      const [client, server] = Object.values(new WebSocketPair())
      server.serializeAttachment({ key: account, sid })
      this.ctx.acceptWebSocket(server, [account])
      this.update(server, account, 0, true)
      return new Response(null, { status: 101, webSocket: client })
    }
    if (path === "/save" || path === "/profile") {
      try {
        const input = path === "/save" ? await request.json() : await request.arrayBuffer()
        if (sessionFor(this.db, sid) !== account) return refused(401)
        return path === "/save" ? this.save(account, input) : this.rename(account, input)
      } catch { return refused() }
    }
    if (path === "/login" || path === "/link") {
      return beginPasskey(this.db, sid, account, path === "/link", url, this.ensurePlayer(account), this.wasm)
    }
    if (path === "/verify" || path === "/signout") {
      let next
      if (path === "/verify") {
        try {
          const result = await finishPasskey(this.db, sid, account, await request.json(), url)
          if (!result) return refused(401)
          next = result.account
        } catch { return refused(401) }
      } else {
        next = crypto.randomUUID()
      }
      for (const peer of this.ctx.getWebSockets(account)) {
        if (peer.deserializeAttachment().sid === sid) peer.close(1000, "Session changed")
      }
      return establish(this.db, next, url, this.details(next), this.wasm, sid)
    }
    return refused(404)
  }

  webSocketMessage(socket, message) {
    if (!(message instanceof ArrayBuffer) || message.byteLength !== 1) {
      socket.close(1003, "Unsupported message")
      return
    }
    const { key, sid } = socket.deserializeAttachment()
    if (!sid || sessionFor(this.db, sid) !== key) return socket.close(1000, "Session expired")
    this.update(socket, key, new Uint8Array(message)[0], false)
  }

  webSocketClose(socket, code) {
    if (socket.readyState !== WebSocket.CLOSED) socket.close(code === 1000 ? 1000 : 1001, "Disconnected")
    const remaining = this.ctx.getWebSockets().filter(peer => peer !== socket)
    if (remaining.length) this.update(null, remaining[0].deserializeAttachment().key, 0, false)
  }

  update(socket, key, value, hello) {
    const wasm = this.wasm
    const connected = this.online()
    const account = this.player(key)
    const now = Date.now()
    const changes = wasm.open(this.board, this.profile, this.out, 0, now / 1000, connected, value, hello)
    if (changes & 1) this.db.put(key, account.slice().buffer)
    if (changes & 2) this.persistBoard()
    const bytes = this.bytes(this.out, wasm.news_size())
    if (socket) socket.send(bytes.slice().buffer)
    const wait = wasm.announce(this.out, this.ctx.getWebSockets().length === 1, connected, !!socket, changes, now - this.lastSend)
    if (wait < 0) return
    this.queued = { frame: bytes.slice().buffer, socket }
    if (!wait) this.flush()
    else this.timer ??= setTimeout(() => this.flush(), wait)
  }

  flush() {
    clearTimeout(this.timer)
    this.timer = null
    if (!this.queued) return
    const { frame, socket } = this.queued
    this.queued = null
    this.lastSend = Date.now()
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== socket && peer.readyState === WebSocket.OPEN) peer.send(frame)
    }
  }
}
