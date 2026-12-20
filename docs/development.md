# Under the microscope

[Blood Bonk!](../README.md) · [Play](https://blood.notes.supply/) · [Lab manual](lab-manual.md)

## Local development

Install Git, GNU Make, Bash, a current stable Rust toolchain with Cargo, and Node.js 22 or newer with npm. From the repository root, run `make dev` and open [localhost:8787](http://localhost:8787/). Use localhost for passkey testing.

The first build fetches the [Transfusion](https://github.com/AfkaraLP/transfusion) revision pinned in the [Makefile](../Makefile), builds it with Cargo and installs the npm lockfile. Wrangler runs the Worker and Durable Object locally. You can play and test without Cloudflare credentials.

| Command | What it does |
| --- | --- |
| `make check` | Check Blood and run the native tests |
| `make build` | Compile both WebAssembly modules and assemble the release in `dist/release` |
| `make test` | Run native and WebAssembly tests, including migration of the first three save formats |
| `make e2e` | Play two labs against a temporary local Worker, with touch controls, passkeys, save conflicts and live rankings |
| `make balance` | Simulate uninterrupted shifts at different input rates |
| `make cover` | Draw the share card and README animation from Blood sprites with ImageMagick 7 |

The browser suite uses `/usr/bin/chromium`. Override it with `CHROMIUM=/path/to/chrome make e2e`. The pacing model buys gear, researches upgrades, completes orders and answers Kit. It skips side activities, prestige and network rewards.

## Where things live

| Path | Contents |
| --- | --- |
| [src/game](../src/game) | Simulation, saves, migrations, music and the consequences of [giving Kit custody](../src/game/reviews.blood) |
| [src/art](../src/art) | Pixel renderer, sprites, the San Francisco skyline and [Globert](../src/art/globert.blood) |
| [src/ui](../src/ui) | Screens, controls, captions and input handling |
| [src/online](../src/online) | Blood drives, scoring, rate limits, protocol and player cards |
| [web](../web) | Browser bindings for canvas, input, audio, storage and networking |
| [worker](../worker) | Cloudflare Durable Object, SQLite persistence and [SimpleWebAuthn](https://simplewebauthn.dev/) passkeys |

The two [Blood](https://github.com/anomalyco/blood) entry points are [game.start](../src/game/entry.blood) and [league.open](../src/online/league.blood). They share the [save validator](../src/game/save.blood).

## Host a separate lab

[Anomaly's Thermite](https://github.com/anomalyco/thermite) tracks the build and calls Wrangler. The pinned Thermite download targets Linux x86-64. The stage state and account ID stay in the local `.thermite` directory. Keep that directory private.

Start with the **preview** stage. It creates a separate Worker on workers.dev, with its own player database and no custom domain. Sign in with Wrangler or supply a Cloudflare API token in the environment. Set `CLOUDFLARE_ACCOUNT_ID` in your shell to the ID of the intended account.

```sh
make setup
.build/tm/thermite lock
.build/tm/thermite stage new preview
printf '%s' "${CLOUDFLARE_ACCOUNT_ID:?Set your Cloudflare account ID}" | .build/tm/thermite secret set cloudflare-account-id --stage preview
make plan STAGE=preview
```

Review the plan, then run `make deploy STAGE=preview` to publish. Use `make status STAGE=preview` to inspect the result. For an existing stage, skip `stage new`.

**Production is the default stage.** This checkout points at `blood.notes.supply`. For your own domain, change the route in [wrangler.jsonc](../wrangler.jsonc), the share and canonical URLs in [web/index.html](../web/index.html), and the corresponding expectations in [browser.mjs](../tests/browser.mjs) and [live.mjs](../tests/live.mjs). Create a separate `production` stage and set its account ID using the same steps before running `make plan` and `make deploy`.

After deployment, `node tests/live.mjs` compares published assets with the local release and opens an unranked guest lab on the configured production site.

## Credits

The [spring sampler](../src/hex/spring.blood) adapts [Hex](https://github.com/anomalyco/hex/blob/c0d3ba8d8d5f5c781ec75dcdb94eac534129ab1d/site/scripts/annotate/spring.blood) to 64-bit floats. Its [MIT notice](../src/hex/LICENSE) ships with the Transfusion and Nunito notices in the release.

The dialogue, scenarios and portrayals are parody. The voice notes use locally rendered [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) stock voices. The game makes no voice API calls and never records players.
