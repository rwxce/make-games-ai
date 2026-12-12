<div align="center">

<img src="docs/media/logo.svg" width="96" alt="make-games-ai logo: a white brick car on orange, knocking bricks loose">

# make-games-ai

**Make browser games with your coding agent, the way studios do.**
Grey boxes first. An AI that plays every build. Free art that fits.

**[Play the demo and read the method →](https://rwxce.github.io/make-games-ai/)**

<img src="docs/media/site.png" width="100%" alt="The make-games-ai site: headline 'Your game starts as grey boxes. That's the point.' over the playable Brick Rally demo, a brick car racing round a sunset island">

</div>

## [Play the games](https://rwxce.github.io/make-games-ai/#games)

| Game | Source | Focus |
| --- | --- | --- |
| [Brick Rally](https://rwxce.github.io/make-games-ai/play.html) | [demo](demo/src) | Vehicle handling, Rapier, rival racing |
| [Brisa](https://rwxce.github.io/make-games-ai/brisa/) | [games/brisa](games/brisa) | Three.js, TypeScript, Web Audio, Blender, joystick, navigation and suspense |

Run `pnpm install --frozen-lockfile` and `npm ci --prefix games/brisa` before `pnpm dev` or `pnpm build:site`. The catalog links directly to the two static builds on GitHub Pages. Run `pnpm build:brisa` to refresh only the adventure. See [production and test commands](skills/build-exploration-game/SKILL.md).

Try asking your agent to “Build a derelict research vessel with three decks, two escape routes and a pursuer that loses sight around corners.”

## What it is

Three [Agent Skills](https://agentskills.io/) for any coding agent that reads `SKILL.md` folders (Claude Code, Codex CLI, Cursor, OpenCode and others): `make-game`, the method below, `build-exploration-game` for adventures, and `rig-modular-characters` for full character production. You describe a game; your agent builds it in your browser in six check-ins, and you approve each one:

1. **Describe it.** What you control, how you win, how you lose. Saved to `GAME.md`.
2. **Grey boxes.** A playable level with plain shapes, from a Three.js + Rapier + Vite starter.
3. **Make it fun.** Tune speed, timing and feel while changes are cheap.
4. **An AI plays it.** Playwright drives the controls through `window.__game`, checks the score and saves screenshots and video. A broken build never reaches you.
5. **Art that fits.** Free Kenney or Quaternius models, scaled to the player. Blender MCP for anything no pack has.
6. **Polish and film.** Bloom and post-processing, smaller models, and vertical clips of the AI playing.

| Grey boxes | With art |
|---|---|
| <img src="docs/media/greybox.png" alt="Brick Rally in grey-box mode: grey car, grey hills, grey trees and road"> | <img src="docs/media/art.png" alt="Brick Rally with art: orange brick car on a dark road with red and white curbs, pine trees and a sunset sky"> |

Both screenshots were taken by the playtest itself, in CI-style headless Chromium, while the autopilot drove. The demo is a three-lap rally against three rivals round a 1.16 km island track: Rapier's ray-cast vehicle (four wheels on springs, handbrake drift), a heightfield island shaped around the road, a brick wall to smash, a jump and boost pads. Rivals drive the same car with the autopilot and use a Recast navmesh to steer round fallen bricks; Effekseer plays the wall burst; the ground textures are Material Maker graphs shipped as KTX2. All of that loads after the first frame. The sound is synthesized in the browser with the Web Audio API, no audio files: an engine that revs through the gears, rivals you hear pass, tyre squeal, the wall crashing, turbo, splashes, the reverse gear whine, 5-4-3-2-1-GO and a looping chiptune track (M mutes; hold the speaker button for music and effects volume). On a tablet or phone, on-screen keys appear on both sides. The car in the art pass was modelled by an AI agent (Claude) in Blender through Blender MCP (`site/public/models/brick-car.glb`, 82 KB after gltfpack; rivals use a 34 KB LOD), with each wheel its own node so it spins and steers; the grey-box car is the same size, so the physics never changes.

## Install

Paste this into your coding agent (Claude Code, Codex CLI, Cursor, OpenCode, or any agent that reads `SKILL.md` folders):

```
Install the make-games skill by following https://github.com/rwxce/make-games-ai/blob/main/INSTALL.md
```

[`INSTALL.md`](INSTALL.md) is written for the agent: it asks one question (every project, or only this repository), picks your tool's skills folder, copies the three skill folders and nothing else, and never runs a script from this repo. Then ask: *"Make me a rally game round an island."*

You need Node 22+ and pnpm (or npm). The first playtest installs Playwright's Chromium, about 150 MB, once. Blender MCP and godot-mcp are optional; `INSTALL.md` shows how to connect them to each agent, with the security warning first.

Claude Code alternative: `/plugin marketplace add rwxce/make-games-ai`, then `/plugin install make-games@make-games-ai`.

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
| [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) | Navmesh pathfinding for enemies and rivals (optional) |
| [EffekseerForWebGL](https://github.com/effekseer/EffekseerForWebGL) | Explosions, fire and smoke from the Effekseer editor (optional) |

Details, versions and gotchas: [`stack.md`](skills/make-game/stack.md).

## Other routes

Want a full engine instead of the browser? The same method works in two engines, as guides rather than starters:

- **Godot** ([`godot.md`](skills/make-game/godot.md)): free and open source. Tools picked by feature: Jolt physics (built in), navmesh enemies (built in, Recast inside), Terrain3D for big worlds, Voxel Tools for ground you can dig, Effekseer for effects, Material Maker for textures. Playtests run headless, one GDScript test per rule.
- **Unreal Engine** ([`unreal.md`](skills/make-game/unreal.md)): the Arena Shooter template and Unreal's built-in MCP server, which any MCP client can use (Epic's companion skills are packaged for Claude Code).

## What's in the repo

```
INSTALL.md        install steps for any coding agent (the agent reads them)
skills/make-game/
  SKILL.md        the six-step method the agent follows
  stack.md        libraries, pinned versions, physics gotchas
  greybox.md      grey-box rules and the fun checklist
  playtest.md     AI playtests and clip recording
  assets.md       Kenney / Quaternius licenses, Material Maker textures, scaling models
  blender-mcp.md  missing models with Blender's official MCP server
  characters.md   animated characters, from a capsule to a 100 m giant
  godot.md        the Godot route: tools by feature, headless playtests
  unreal.md       the Unreal Engine route through Unreal's MCP server
  template/       the starter the agent copies (passes its own playtest)
  kit/            scale-fit.js, record-clip.mjs
skills/rig-modular-characters/
                  full character production (Meng To, MIT, vendored unchanged)
.claude-plugin/   optional Claude Code plugin manifest (points at skills/)
demo/             Brick Rally, the demo on the site
scripts/sim-lap.mjs  three laps of the demo's physics, headless, in about a second
site/             the GitHub Pages site
tests/            the demo's playtests
```

## Develop

```bash
pnpm install
npm ci --prefix games/brisa
pnpm dev               # site + demo with hot reload
pnpm sim               # three laps of the physics, headless, in about a second
pnpm playtest          # build, then let the AI play the demo
pnpm check:template    # fresh copy of the starter: install, build, playtest
```

CI runs all three on every pull request; merging to `main` publishes the site.

## Licenses

Code: MIT. The demo uses no third-party art; the Blender car is part of this repo under the same license. Art packs are never bundled: Kenney is CC0; Quaternius uses the [Quaternius Asset License](https://quaternius.com/license.html), which allows use in games but not redistributing the models. See [THIRD_PARTY.md](THIRD_PARTY.md).

Part of [rwxce](https://rwxce.github.io/rwxce/), small tools built on the side.
