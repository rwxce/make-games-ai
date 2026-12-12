# BRISA · The Seventh Pulse

A single-player, original sci-fi mystery in Catalan. Six sleepers aboard an orbital vessel. Seven heartbeats.

## Play

Run `npm ci` and `npm run dev -- --host`. Open the URL printed by Vite on a computer or phone on the same trusted network. Use a WebGL 2 browser. Alternatively run `npm run build` and open `dist/Brisa.html` in a desktop browser. This standalone edition embeds the model and fonts.

Move with WASD or the arrow keys, sprint with Shift, and use E near the marked station or an amber log tablet. M opens the log and Escape pauses. On touchscreens drag the left joystick and tap the interaction button. Tap the map to view the log. Browser storage saves mission state, position and recovered logs independently from the first edition.

## Deck plan

- B, habitation. Wake in cryosleep, cross the mess and follow the aft stairs down.
- C, engineering. Route power across nine tiles. Take the cargo hold and medical stairs back to B.
- B, medical. Check the infirmary and balance the water supply in hydroponics.
- A, command. Take the forward stairs, tune the radio and plot a course at the bridge.

Recover all four optional records for the alternate ending. Headphones are recommended. Ambient sound starts on the first input. Reduced motion skips the jump and softens light changes.

## Development

- Three.js and TypeScript with Vite. The plan in src/decks.ts controls the chart, walkable area, route and architecture. Web Audio synthesizes the engine hum, footfalls and knocks.
- Rebuild the astronaut from the root with `blender --background --factory-startup --python tools/pilot.py`. The shipped GLB is ready to use.
- Run `npx playwright install chromium` then `npm test` with Vite running on port 5173. Override GAME_URL to test another build. The test drives the joystick with a pointer, reloads the save, uses the keyboard, traverses the three stairways and solves all four consoles.

## The pursuer

Restoring the reactor wakes a masked creature. It follows walkable passages, opens doors, investigates the last sighting and searches nearby galleries. Break sight around bends, use the second passage through medical or the radio bypass and watch the distance indicator. Press Space or tap Pols within seven metres for a four-second stun followed by a recharge. Consoles suspend the chase. Getting caught restores the last objective and keeps the records.

The shell and skin use seeded surface color and bump textures. Each shutter owns its stripes and chevrons. Its aperture drives physical passage in both directions. Run these checks from the game directory with Node 22.18+ and the local server running.

```sh
node --experimental-strip-types tools/geometry.mjs
node tools/pursuit.mjs
node tools/touch.mjs
```
