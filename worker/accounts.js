import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server"

export const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } })

export const refused = (code = 400) => reply({ ok: false }, code)

export function cookie(request) {
  return request.headers.get("Cookie")?.match(/(?:^|;\s*)bonk-lab=([0-9a-f-]{36})(?:;|$)/)?.[1]
}

const lifetime = 365 * 24 * 60 * 60

export function sessionFor(db, key) {
  const identity = key && db.get("session:" + key)
  if (identity?.expires > Date.now()) return identity.account
  if (identity) db.delete("session:" + key)
  return null
}

export function establish(db, account, url, data, previous) {
  const sid = crypto.randomUUID()
  const secure = url.protocol === "https:" ? "; Secure" : ""
  db.put("session:" + sid, { account, expires: Date.now() + lifetime * 1000 })
  if (previous) db.delete("session:" + previous)
  const response = reply(data)
  response.headers.set("Set-Cookie", `bonk-lab=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${lifetime}${secure}`)
  return response
}

export async function beginPasskey(db, session, account, registration, url, labId) {
  const rpID = url.hostname
  if (registration && db.get("linked:" + account)) return refused(409)
  const options = registration
    ? await generateRegistrationOptions({
      rpName: "Blood Bonk",
      rpID,
      userName: "Lab " + labId,
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
      attestationType: "none",
    })
    : await generateAuthenticationOptions({ rpID, userVerification: "required", allowCredentials: [] })
  db.put("challenge:" + session, {
    challenge: options.challenge,
    account,
    registration,
    expires: Date.now() + 120000,
  })
  return reply(options)
}

export async function finishPasskey(db, session, account, response, url) {
  const pending = db.get("challenge:" + session)
  db.delete("challenge:" + session)
  if (!pending || pending.expires < Date.now() || pending.account !== account) return null
  const verify = {
    response,
    expectedChallenge: pending.challenge,
    expectedOrigin: url.origin,
    expectedRPID: url.hostname,
    requireUserVerification: true,
  }
  if (pending.registration) {
    const result = await verifyRegistrationResponse(verify)
    if (!result.verified || sessionFor(db, session) !== account) return null
    const { credential } = result.registrationInfo
    if (db.get("key:" + credential.id) || db.get("linked:" + account)) return null
    db.put("key:" + credential.id, { account, credential })
    db.put("linked:" + account, true)
    return { account, registration: true }
  }
  if (typeof response.id !== "string" || response.id.length > 1024) return null
  const record = db.get("key:" + response.id)
  if (!record) return null
  const result = await verifyAuthenticationResponse({ ...verify, credential: record.credential })
  if (!result.verified || sessionFor(db, session) !== account) return null
  const { newCounter } = result.authenticationInfo
  const current = db.get("key:" + response.id)
  if (!current || (current.credential.counter && newCounter <= current.credential.counter)) return null
  current.credential.counter = newCounter
  db.put("key:" + response.id, current)
  return { account: record.account, registration: false }
}
