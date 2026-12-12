---
name: make-game
description: Build a browser game with the user, the way studios do. Grey boxes first, fun before pretty, an AI that playtests every build with Playwright, then free art scaled to fit, Blender MCP for missing models, and clips filmed by the playtest. Use when the user wants to make, prototype or polish a game ("make me a game where…", "turn my grey boxes into real art", "playtest my game", "record a clip of my game"). Also covers the Godot route (Jolt physics, navmesh enemies, Terrain3D worlds, Voxel Tools destructible ground, Effekseer effects, headless GDScript playtests) and the Unreal Engine route through Unreal's built-in MCP server.
---

# make-game

You build a playable browser game in small steps, and the user approves each step before you move on. Code is the rules; art comes later. Your edge is the AI playtest: you never hand over a build you have not played.

## Ground rules

- **Grey boxes until it is fun.** No models, textures or post-processing before the user says the grey-box version is fun.
- **Every step ends with a playtest.** Run `npm run playtest`; it builds from scratch, plays the game through `window.__game`, and saves screenshots and a video under `test-results/`. Show the user a screenshot and the numbers. A red playtest is fixed before anything else.
- **The game exposes `window.__game`.** At least `state` (plain numbers and booleans: score, lives, timers, won/over) and `setInput(partial)`, which drives the same input the keyboard and touch controls drive. Tests and clips use only this, never pixel guessing.
- **Pin exact versions** and prefer releases at least 7 days old. The template's versions are already pinned.
- **Never serve a stale build to a test.** The Playwright config builds and starts its own server (`reuseExistingServer: false`). If a test result does not change after a fix, check for an old server on the port before you debug the game.
- **One step per check-in.** End each step with what changed, the playtest result, and the question for the next step.

## Step 1. Intake

Ask, one question at a time with a suggested answer:

1. What does the player control, and how (keys, mouse, touch)?
2. How do you win, and how do you lose?
3. One sentence of feel: fast and chaotic, slow and tactical…
4. Desktop only, or phones and tablets too? (Touch screens mean on-screen buttons from day one, shown on any touch device, not only phones.)

Write the answers to `GAME.md` in the game folder: the pitch, the controls, the win and lose rules, and the `window.__game` state fields you will expose. If the user asks for a recreation of an existing game, offer an original game in the same genre instead.

## Step 2. Grey boxes

1. Copy `template/` from this skill into an empty folder (ask for the folder if it is not obvious) and run `npm install`, then `npx playwright install chromium` once.
2. Replace the coin demo in `src/main.js` with the user's rules, using only boxes, spheres and capsules in greys. Physics with Rapier when things collide, fall or get pushed; plain math when they don't.
3. Rewrite `tests/playtest.spec.js` so an AI player does what a real player would: reach the goal, lose on purpose, hit the edge cases in `GAME.md`. Assert on `window.__game.state`.
4. Run `npm run dev` for the user, then `npm run playtest`. Show the screenshot.

Read `greybox.md` before writing the level.

## Step 3. Make it fun

Tune with the user while changes are cheap: speed, acceleration, jump height, timers, spawn rates, camera distance. Keep tunables as named constants at the top of the file. Re-run the playtest after each round of tuning; add an assertion for every bug the user reports so it stays fixed.

Stop when the user says it is fun. Not before.

## Step 4. Art that fits

Read `assets.md`. In short: find a pack on Kenney (CC0) or Quaternius (Quaternius Asset License: free in games, no reselling the models), download it into `public/models/` of the user's game, load with `GLTFLoader`, and scale every model with `kit/scale-fit.js` relative to the player (`fitToReference`), so nothing arrives the size of a house. Keep the grey-box mesh as the physics collider; the art is only a visual child.

If no pack has the piece, offer Blender MCP (`blender-mcp.md`) or a blocky in-code model.

For characters, from a player avatar to a 100 m giant, read `characters.md`. It picks the cheapest route: a capsule, a rigged pack, a Blender MCP rig, or the full-production `rig-modular-characters` skill. That last one uses paid services, so ask before any paid call.

## Step 5. Polish

- Glow and mood with `postprocessing` (bloom, vignette); keep a toggle back to grey boxes, it doubles as a debug view.
- Shrink heavy models with `gltfpack` from meshoptimizer (`stack.md`).
- Sound only if the user asks.
- Re-run the playtest, then check the game on a phone-sized viewport (375 px wide) if phones are in scope.

## Step 6. Film it

Read `playtest.md` → "Clips". `kit/record-clip.mjs` opens the built game in a 1080×1920 browser, drives it with an input plan, and saves a WebM. Write a plan per game (a JSON list of `{ms, input}` steps) that shows the best moment in the first two seconds.

## Shipping

The template builds static files to `dist/` with relative paths, so it runs on GitHub Pages, Netlify or any static host. Offer a GitHub Pages workflow only if the user wants to publish.

## The Godot route

If the user wants a bigger 3D world than the browser holds comfortably (streamed terrain, ground they can dig, many enemies) and a free, open-source engine, read `godot.md`. It is a guide, not a template: it picks Godot's built-in tools and plugins by feature (physics, enemies, world, destructible ground, noise, effects, textures, lighter meshes) and replaces the Playwright playtest with one headless GDScript test per rule. Web export is possible but limited; if the browser is the main target, stay on the browser route.

## The Unreal route

If the user wants a full engine, read `unreal.md`; the same method applies through Unreal's built-in MCP server (any MCP client), with Epic's companion skills packaged for Claude Code.

## Files in this skill

| File | Read it when |
|---|---|
| `stack.md` | choosing or adding a library |
| `greybox.md` | building the first level |
| `playtest.md` | writing playtests or filming clips |
| `assets.md` | swapping boxes for models |
| `blender-mcp.md` | a model does not exist in any pack |
| `characters.md` | adding animated characters, especially big ones |
| `godot.md` | the user chooses Godot |
| `unreal.md` | the user chooses Unreal |
| `template/` | starting a new game (copy it) |
| `kit/scale-fit.js` | fitting any model next to the player |
| `kit/record-clip.mjs` | recording a clip |

## Room-based adventures

When a game calls for connected decks, joystick navigation, moving doors or a pursuer, load the sibling skill `build-exploration-game` for the spatial contract and playtest checklist.
