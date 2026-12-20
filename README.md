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

You run a blood lab in San Francisco. You have one drop. His name is **Globert**.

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

## Run your own lab

Blood Bonk! is a multiplayer incremental game written in [Blood](https://github.com/anomalyco/blood). [Transfusion](https://github.com/AfkaraLP/transfusion) compiles both the game and its multiplayer rules to WebAssembly.

With Git, Make, Rust, Cargo and Node.js 22+ with npm installed, run

```sh
git clone https://github.com/OneNoted/blood-bonk.git
cd blood-bonk
make dev
```

Open [localhost:8787](http://localhost:8787/). The first build fetches the compiler. Local play works without a Cloudflare account.

Even [the picture at the top](src/art/cover.blood) is written in Blood.
