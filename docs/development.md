# Under the microscope

[Blood Bonk!](../README.md) · [Play](https://blood.notes.supply/) · [Lab manual](lab-manual.md)

## Local development

Install Git, [mise](https://mise.jdx.dev/) and a native linker for Rust. On Linux, the usual build essentials package supplies the linker. Review [mise.toml](../mise.toml), then run these commands from the repository root.

```sh
mise trust
mise install
mise run dev
```

Open [localhost:8787](http://localhost:8787/). Use localhost for passkey testing. To change the port, run `PORT=8793 mise run dev`.

The first build fetches the [Transfusion](https://github.com/AfkaraLP/transfusion) revision pinned in [mise.toml](../mise.toml), builds it with Cargo and installs the npm lockfile. Wrangler runs the Worker and Durable Object locally. You can play and test without Cloudflare credentials.

| Command | What it does |
| --- | --- |
| `mise run check` | Check Blood and run the native tests |
| `mise run build` | Compile both WebAssembly modules and assemble the release in `dist/release` |
| `mise run test` | Run native and WebAssembly tests, including all four save formats |
| `mise run e2e` | Play two labs against a temporary local Worker, with touch controls, passkeys, save conflicts and live rankings |
| `mise run balance` | Simulate uninterrupted shifts at different input rates |
| `mise run cover` | Draw the share card and README animation from Blood sprites with ImageMagick 7 |

The browser suite uses `/usr/bin/chromium`. Override it with `CHROMIUM=/path/to/chrome mise run e2e`. The pacing model buys gear, researches upgrades, completes orders and answers Kit. It skips side activities, prestige and network rewards.

## Where things live

| Path | Contents |
| --- | --- |
| [src/game](../src/game) | Simulation, saves, migrations, music and the consequences of [giving Kit custody](../src/game/reviews.blood) |
| [src/art](../src/art) | Pixel renderer, sprites, the San Francisco skyline and [Globert](../src/art/globert.blood) |
| [src/ui](../src/ui) | Screens, controls, navigation and input handling |
| [src/online](../src/online) | Blood drives, scoring, rate limits, protocol and player cards |
| [src/testing](../src/testing) | Simulated shifts, save fixtures and gameplay tests for both layouts |
| [web](../web) | Browser bindings for canvas, input, audio, storage and networking |
| [worker](../worker) | Cloudflare Durable Object, SQLite persistence and [SimpleWebAuthn](https://simplewebauthn.dev/) passkeys |

The two [Blood](https://github.com/anomalyco/blood) entry points are [game.start](../src/game/entry.blood) and [league.open](../src/online/league.blood). Both read the same [save format](../src/online/archive.blood) and use the same [validation rules](../src/game/save.blood). Blood decides which saves to keep and when to ask about a conflict. JavaScript calls the browser and Cloudflare APIs for local storage, files, passkeys, sockets and database access.

## Host a separate lab

[Anomaly's Thermite](https://github.com/anomalyco/thermite) tracks the build and calls Wrangler. The pinned Thermite download targets Linux x86-64. The stage state and account ID stay in the local `.thermite` directory. Keep that directory private.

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

The [spring sampler](../src/hex/spring.blood) adapts [Hex](https://github.com/anomalyco/hex/blob/c0d3ba8d8d5f5c781ec75dcdb94eac534129ab1d/site/scripts/annotate/spring.blood) to 64-bit floats. Its [MIT notice](../src/hex/LICENSE) ships with the Transfusion and Nunito notices in the release.

The dialogue, scenarios and portrayals are parody.
