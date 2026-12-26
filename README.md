<p align="center">
  <a href="https://blood.notes.supply/">
    <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcset="docs/bonk.gif">
      <img src="web/cover.png" width="800" alt="Blood Bonk! Globert, a very happy drop of blood, floats in a lab overlooking the Golden Gate Bridge.">
    </picture>
  </a>
</p>

<p align="center">
  <strong><a href="https://blood.notes.supply/">Play Blood Bonk!</a></strong>
  &nbsp; · &nbsp; <a href="docs/lab-manual.md">Lab manual</a>
  &nbsp; · &nbsp; <a href="docs/development.md">Under the microscope</a>
</p>

Blood Bonk! is a multiplayer incremental game about running a tiny blood lab in San Francisco. Your starting capital is one drop named **Globert**.

Bonk him. You now have two drops. Put “100% organic growth” in the pitch deck.

Buy a pipette. Race other labs up the leaderboard. Team up for five-minute blood drives. When the singularity arrives, give it a click.

Your first investor, Keith, offers a pint of runway for 7% of all future blood. He's a leech.

> **Kit Langton** · Who owns Keith?
>
> Your leech has two owners. The compiler says this is impossible. The leech says you and I need to sit down and work out Christmas.

<details>
  <summary>Give Kit custody</summary>

  “He just called me Dad. I'm taking the rest of the day.”

  **Leeches ×4**
</details>

<details>
  <summary>Hire a mediator</summary>

  “June gave Keith the house. I was still in it.”

  **Interns ×3**
</details>

## Lab results

[GitHub’s blood test](https://api.github.com/repos/OneNoted/blood-bonk/languages) came back **JavaScript**. We’ve asked for a second opinion.

The language bar skips `.blood` files. The [game](src/game), [pixel art](src/art), [UI](src/ui), [multiplayer rules](wasm/league) and [gameplay tests](src/testing) are all written in [Blood](https://github.com/anomalyco/blood). The official Blood compiler builds the game and the leaderboard as separate WebAssembly modules. JavaScript connects the modules to the browser and Cloudflare.

Even [the picture at the top](src/art/cover.blood) is written in Blood.

## Run your own lab

Bring Git, [mise](https://mise.jdx.dev/), the latest [Blood](https://github.com/anomalyco/blood#get-started), Clang and [LLVM’s linker](https://lld.llvm.org/WebAssembly.html) (`wasm-ld`). We’ll supply the leeches.

```sh
git clone https://github.com/OneNoted/blood-bonk.git
cd blood-bonk
mise trust
mise install
mise run dev
```

Open [localhost:8787](http://localhost:8787/). Local play works without a Cloudflare account.
