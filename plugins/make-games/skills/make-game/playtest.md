# AI playtests

The playtest is a Playwright test that plays the real build. It catches what unit tests miss: the car that never moves, the jump that clips through the floor, the score that counts before the round starts.

## How it works

1. `playwright.config.js` builds the game and starts `vite preview` on its own port. It never reuses a running server.
2. Chromium runs headless with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`), so WebGL works on CI machines with no GPU.
3. The test waits for `window.__game.state.ready`, then drives `window.__game.setInput(...)` in a loop, reading `state` to decide what to do next.
4. It asserts on `state`, saves screenshots with `info.outputPath(...)`, and Playwright records a video of every test (`video: "on"`).

## What to test

- **The happy path**: an AI player can win.
- **The lose path**: doing nothing (or the wrong thing) ends the round.
- **Start state**: score 0, timers full, nothing broken before the first input. Bugs hide here.
- **Mode toggles and menus**: every button the user sees, by its accessible name.
- **No page errors**: collect `pageerror` events and expect none.

## Wait on game time, not wall-clock time

CI machines have no GPU, so the game may run at a few frames per second, and a fixed-step simulation with a per-frame cap then runs slower than real time. A test that holds a key for "6 seconds" passes on your laptop and fails in CI. Expose a game clock in `state` (a timer counting down or `elapsed`) and wait on it with `page.waitForFunction`, never with `waitForTimeout`.

## Run the physics without a browser

Keep the world, the vehicle and the race rules in modules that import only Three.js math and Rapier, never the renderer. Then a Node script can step the same simulation thousands of times faster than a browser: the demo's `scripts/sim-lap.mjs` drives three laps headless in about a second and prints every checkpoint, respawn and brick count. Use it to tune feel (grip, top speed, wall weight) before you open a browser, and to catch "the car gets beached on debris" bugs that only show up on lap two.

## Touch controls

Show on-screen controls on any device with a touch screen, not only on phones: check `(any-pointer: coarse)` and `navigator.maxTouchPoints`, and switch them on at the first touch too. A tablet with a keyboard case reports a fine pointer. Put steering on the left edge and the pedals on the right, give every button an accessible name, and test them with real touch events (`Input.dispatchTouchEvent` over CDP) in a tablet-sized viewport.

## Writing an AI player

Prefer a small loop over fixed scripts: read positions from `window.__game`, steer toward the next goal, repeat every 50 ms. The template's coin collector is the pattern. For anything fast, put the AI inside the game's fixed step instead (the demo's `autopilot`), so it decides once per physics step however slow the machine renders; the same driver can then run the attract mode on your landing page. Expose whatever the AI needs to "see" (`playerPosition()`, `enemies()`) on `window.__game`; keep it read-only.

## Reading a failure

Open the screenshot and the video in `test-results/`. If the numbers did not change after a fix, suspect a stale build or server first.

## Clips

`kit/record-clip.mjs <url> <out.webm> <seconds> <plan>` records the built game at 1080×1920 (vertical, for short videos).

- `<url>`: run `npm run build && npm run preview` first, then pass the preview URL.
- `<plan>`: a preset (`forward`, `wander`) or a JSON file of steps such as `[{"ms": 1500, "input": {"forward": 1}}, {"ms": 800, "input": {"forward": 1, "steer": 1}}]`.

Put the best moment in the first two seconds. Record a few takes and let the user pick.
