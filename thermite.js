const accountId = thermite.secret("cloudflare-account-id")
const build = thermite.plugin("thermite:build", {})
const command = thermite.plugin("thermite:command", {})
const name = thermite.stage === "production" ? "blood-bonk" : "blood-bonk-" + thermite.stage

const game = build.Build("release", {
  command: ["mise", "run", "release"],
  inherit: ["HOME", "BLOOD_TOOLCHAIN", "BLOOD_JOBS", "BLOOD_JOBSERVER_SLOTS", "MISE_JOBS", "TMPDIR"],
  inputs: [
    thermite.asset(".build/blood-version"),
    thermite.asset("src"),
    thermite.asset("wasm"),
    thermite.asset("assets/licenses"),
    thermite.asset("workspace.blood"),
    thermite.asset("package.blood"),
    thermite.asset("package.lock"),
    thermite.asset("package-lock.json"),
    thermite.asset("web"),
    thermite.asset("worker"),
    thermite.asset("tests"),
    thermite.asset("mise.toml"),
    thermite.asset("package.json"),
  ],
  output: "dist/release",
})

const deploy = ["node_modules/.bin/wrangler", "deploy", "--name", name]
deploy.push("--env", thermite.stage === "production" ? "" : "preview")

const worker = command.Command("worker", {
  run: deploy,
  inherit: ["HOME", "TMPDIR", "CLOUDFLARE_API_TOKEN"],
  env: { CLOUDFLARE_ACCOUNT_ID: accountId, WRANGLER_SEND_METRICS: "false" },
  triggers: [game.hash, thermite.asset("wrangler.jsonc").hash],
})

return { name, release: game.hash, deployment: worker.stdout }
