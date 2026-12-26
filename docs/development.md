# Under the microscope

[Blood Bonk!](../README.md) · [Play](https://blood.notes.supply/) · [Lab manual](lab-manual.md)

## Local development

Install Git, [mise](https://mise.jdx.dev/), the latest [Blood release](https://github.com/anomalyco/blood#get-started), Clang and [LLD](https://lld.llvm.org/WebAssembly.html). Put `blood`, `clang` and `wasm-ld` on your path. Review [mise.toml](../mise.toml), then run these commands from the repository root.

```sh
mise trust
mise install
mise run dev
```

Open [localhost:8787](http://localhost:8787/). Use localhost for passkey testing. To change the port, run `PORT=8793 mise run dev`.

The first build fetches Blood’s [motion](https://github.com/anomalyco/blood/tree/HEAD/pkg/motion) package and installs the npm dependencies. Builds use [package.lock](../package.lock) and [package-lock.json](../package-lock.json). Wrangler runs the Worker and Durable Object locally. You can play and test without Cloudflare credentials.

| Command | What it does |
| --- | --- |
| `mise run check` | Check Blood and run the native tests |
| `mise run build` | Compile both WebAssembly modules and assemble the release in `dist/release` |
| `mise run test` | Run native and WebAssembly tests, including all four save formats |
| `mise run e2e` | Play two labs against a temporary local Worker, with touch controls, passkeys, save conflicts and live rankings |
| `mise run balance` | Simulate uninterrupted shifts at different input rates |
| `mise run cover` | Draw the share card and README animation from Blood sprites with ImageMagick 7 |

The browser suite uses `/usr/bin/chromium`. Override it with `CHROMIUM=/path/to/chrome mise run e2e`. The pacing model buys gear, researches upgrades, completes orders and answers Kit. It skips side activities, prestige and network rewards.

To upgrade an existing Blood installation, run `blood update`. On a compiler upgrade, run `blood pkg update` and review any changes to the lockfile.

## Where things live

| Path | Contents |
| --- | --- |
| [src/game](../src/game) | Simulation, saves, migrations, music and the consequences of [giving Kit custody](../src/game/reviews.blood) |
| [src/art](../src/art) | Pixel renderer, sprites, the San Francisco skyline and [Globert](../src/art/globert.blood) |
| [src/ui](../src/ui) | Screens, controls, navigation and input handling |
| [src/online](../src/online) | Lab files, cloud save reconciliation, blood drive protocol and player cards |
| [wasm](../wasm) | Browser exports, Worker scoring and rate limits, and a separate build for developer tools |
| [src/testing](../src/testing) | Simulated shifts, save fixtures and gameplay tests for both layouts |
| [web](../web) | Browser bindings for canvas, input, audio, storage and networking |
| [worker](../worker) | Cloudflare Durable Object, SQLite persistence and [SimpleWebAuthn](https://simplewebauthn.dev/) passkeys |

The two production [Blood](https://github.com/anomalyco/blood) entry points are [client.start](../wasm/client/entry.blood) and [league.open](../wasm/league/league.blood). Both read the same [save format](../src/online/archive.blood) and use the same [validation rules](../src/game/save.blood). Blood decides which saves to keep and when to ask about a conflict. JavaScript calls the browser and Cloudflare APIs for local storage, files, passkeys, sockets and database access.

The [compatibility fixtures](../tests/fixtures) include all four save formats, a fictional lab profile, a two-player board and a welcome packet from the original Worker. Keep them unchanged when testing a new compiler. The tests exercise old data in the new code and compare the resulting bytes.

The [record reader and writer](../src/game/record_io.blood) use Blood’s compile-time field information to preserve the original little-endian layout. They skip padding, reject invalid flags and check the version before reading the rest of the lab. If you change a saved field, keep the old layout and add a migration. The browser and Worker exchange the same checksummed JSON that players can export as a `.bonk` file.

## Host a separate lab

[Anomaly's Thermite](https://github.com/anomalyco/thermite) hashes the compiled release and calls Wrangler. `mise run plan` builds the assets first. `mise run deploy` also runs the test suite before calling Thermite so compilation and tests can take longer than the plugin’s 30-second limit. The pinned Thermite download targets Linux x86-64. Thermite truncates long environment values, so the deploy task limits paths of 4,096 bytes or more to Node and system utilities. The stage state and account ID stay in the local `.thermite` directory. Keep that directory private.

Start with the **preview** stage. It creates a separate Worker on workers.dev, with its own player database and no custom domain. Sign in with Wrangler or supply a Cloudflare API token in the environment. Set `CLOUDFLARE_ACCOUNT_ID` in your shell to the ID of the intended account.

```sh
mise run setup
.build/tm/thermite lock
.build/tm/thermite stage new preview
printf '%s' "${CLOUDFLARE_ACCOUNT_ID:?Set your Cloudflare account ID}" | .build/tm/thermite secret set cloudflare-account-id --stage preview
STAGE=preview mise run plan
```

Review the plan, then run `STAGE=preview mise run deploy` to publish. Use `STAGE=preview mise run status` to inspect the result. For an existing stage, skip `stage new`.

**Production is the default stage.** This checkout points at `blood.notes.supply`. For your own domain, change the route in [wrangler.jsonc](../wrangler.jsonc), the share and canonical URLs in [web/index.html](../web/index.html), and the corresponding expectations in [browser.mjs](../tests/browser.mjs) and [live.mjs](../tests/live.mjs). Create a separate `production` stage and set its account ID using the same steps before running `mise run plan` and `mise run deploy`.

After deployment, `mise run live` compares published assets with the local release and opens an unranked guest lab on the configured production site.

## Credits

Globert’s bounce uses Blood’s [motion](https://github.com/anomalyco/blood/tree/HEAD/pkg/motion) springs. Earlier versions used a sampler adapted from [Hex](https://github.com/anomalyco/hex/blob/c0d3ba8d8d5f5c781ec75dcdb94eac534129ab1d/site/scripts/annotate/spring.blood). The [license notices](../assets/licenses) and Nunito’s font license ship in `licenses.txt`.

The dialogue, scenarios and portrayals are parody.
