<div align="center">

<img src="docs/media/logo.svg" width="96" alt="make-games-ai logo: a white brick car on orange, knocking bricks loose">

# make-games-ai

**Make browser games with Claude Code, the way studios do.**
Grey boxes first. An AI that plays every build. Free art that fits.

**[Play the demo and read the method →](https://rwxce.github.io/make-games-ai/)**

<img src="docs/media/site.png" width="100%" alt="The make-games-ai site: headline 'Your game starts as grey boxes. That's the point.' next to the playable Brick Rush demo, a brick car smashing through a wall of coloured bricks">

</div>

## What it is

A Claude Code plugin with two skills: `make-game`, the method below, and `rig-modular-characters` for full character production. You describe a game; Claude builds it in your browser in six check-ins, and you approve each one:

1. **Describe it.** What you control, how you win, how you lose. Saved to `GAME.md`.
2. **Grey boxes.** A playable level with plain shapes, from a Three.js + Rapier + Vite starter.
3. **Make it fun.** Tune speed, timing and feel while changes are cheap.
4. **An AI plays it.** Playwright drives the controls through `window.__game`, checks the score and saves screenshots and video. A broken build never reaches you.
5. **Art that fits.** Free Kenney or Quaternius models, scaled to the player. Blender MCP for anything no pack has.
6. **Polish and film.** Bloom and post-processing, smaller models, and vertical clips of the AI playing.

| Grey boxes | With art |
|---|---|
| <img src="docs/media/greybox.png" alt="Brick Rush in grey-box mode: grey car, grey ground, toppled grey bricks"> | <img src="docs/media/art.png" alt="Brick Rush with art: orange brick car, purple night ground, colourful bricks flying"> |

Both screenshots were taken by the playtest itself, in CI-style headless Chromium. The car in the art pass was modelled by Claude in Blender through Blender MCP (`site/public/models/brick-car.glb`, 222 KB, about 4,700 triangles); the grey-box car is the same size, so the physics never changes.

## Install

In Claude Code:

```
/plugin marketplace add rwxce/make-games-ai
/plugin install make-games@make-games-ai
```

Then ask: *"Make me a game where a car smashes a brick wall."*

You need Node 22+ and npm or pnpm. The first playtest installs Playwright's Chromium once.

## The stack

| Library | Job |
|---|---|
| [Three.js](https://threejs.org/) | Draws the 3D world |
| [Rapier](https://rapier.rs/) | Physics |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Glow and screen effects |
| [Vite](https://vite.dev/) | Instant reload and static builds |
| [Playwright](https://playwright.dev/) | AI playtests and clips |
| [meshoptimizer](https://meshoptimizer.org/) | Smaller models (optional) |
| [Transformers.js](https://huggingface.co/docs/transformers.js) | On-device AI models (optional) |

Details, versions and gotchas: [`stack.md`](plugins/make-games/skills/make-game/stack.md).

## What's in the repo

```
plugins/make-games/skills/make-game/
  SKILL.md        the six-step method Claude follows
  stack.md        libraries, pinned versions, physics gotchas
  greybox.md      grey-box rules and the fun checklist
  playtest.md     AI playtests and clip recording
  assets.md       Kenney / Quaternius licenses, scaling models to the player
  blender-mcp.md  missing models with Blender's official MCP server
  characters.md   animated characters, from a capsule to a 100 m giant
  unreal.md       the Unreal Engine route with Epic's official plugin
  template/       the starter Claude copies (passes its own playtest)
  kit/            scale-fit.js, record-clip.mjs
plugins/make-games/skills/rig-modular-characters/
                  full character production (Meng To, MIT, vendored unchanged)
demo/             Brick Rush, the demo on the site
site/             the GitHub Pages site
tests/            the demo's playtests
```

## Develop

```bash
pnpm install
pnpm dev               # site + demo with hot reload
pnpm playtest          # build, then let the AI play the demo
pnpm check:template    # fresh copy of the starter: install, build, playtest
```

CI runs both checks on every pull request; merging to `main` publishes the site.

## Licenses

Code: MIT. The demo uses no third-party art; the Blender car is part of this repo under the same license. Art packs are never bundled: Kenney is CC0; Quaternius uses the [Quaternius Asset License](https://quaternius.com/license.html), which allows use in games but not redistributing the models. See [THIRD_PARTY.md](THIRD_PARTY.md).

Part of [rwxce](https://rwxce.github.io/rwxce/), small tools built on the side.
