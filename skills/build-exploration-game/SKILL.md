---
name: build-exploration-game
description: Build and test a Three.js exploration game with connected rooms, stairs, automatic doors, a mobile joystick, pursuit and persistent objectives. Use for spatial adventures or retrofitting touch and stealth into an existing browser game.
---

## Spatial contract

Start with a connected floor plan. Store ground height, blockers, openings and room IDs together. Derive meshes, minimap, collision and pursuit paths from those data. Check every mission from every walkable cell. Approach blocked consoles via a walkable neighbor. Connect both ends of each staircase and test the height continuously in both directions.

Give a moving door one local coordinate system. Attach its paint and labels to the moving leaf. Keep fixed signs on the frame. Test the narrowest passage against the actor radius, even during reversal. Add at least one escape loop where a pursuer can intercept a player.

## Fair pursuit

Separate sensing, pursuit, search and cooldown. Keep a last known position. Break sight with the same walls used for collision. Pause simulation in puzzle overlays, give a short escape window on return and preserve solved tasks on capture. Use footsteps, direction cues and captions so audio is optional.

## Production

- Use Blender background exports for stable authored meshes. Keep the rig origin at the feet and the forward convention consistent with Three.js. For a changing organic surface use a seeded CanvasTexture and a separate bump map. Dispose GPU resources if the scene remounts.
- Capture one pointer for the joystick. Reset on lost capture, blur or pause. Map keyboard and joystick to the same normalized movement. Unlock Web Audio on user input.
- Keep a versioned save with validation against the current floor plan. Restore after a reload at a stair landing. Test narrow portrait and short landscape screens with Chromium touch events and PC controls.
- Serve a production build below a path prefix. Check model and font requests. Keep links and assets relative for a portable game.

## Reproduce the reference

In the make-games-ai checkout run these commands from games/brisa.

```sh
npm ci
npx playwright install chromium
npm run dev -- --port 5173
# In another terminal in the same directory
npm test
GAME_URL=http://localhost:5173 node tools/touch.mjs
npm run build
# Optional model regeneration with Blender on PATH
blender --background --factory-startup --python tools/pilot.py
```

The generated dist/Brisa.html bundles fonts, scene and GLB for static hosting. Use the root project build to update the game catalog.

In Brisa use `node --experimental-strip-types tools/geometry.mjs` on Node 22.18+ for the graph and shutter regressions. Use `node tools/pursuit.mjs` with the local server running to check chase, stun, checkpoint and recovered records.
