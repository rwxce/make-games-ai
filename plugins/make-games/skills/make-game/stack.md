# The stack

Nine free libraries, all in the browser. Three.js, Rapier, Vite and Playwright come in the template at these exact versions; add the others when the game needs them, at the version below. Bump any of them deliberately, to a release at least 7 days old.

| Library | Version | Job | Add it when |
|---|---|---|---|
| [Three.js](https://threejs.org/docs/) | `three@0.187.0` | Draws the 3D world (WebGL) | Always |
| [Rapier](https://rapier.rs/docs/user_guides/javascript/getting_started_js) | `@dimforge/rapier3d-compat@0.21.0` | Rigid-body physics: collisions, stacking, ragdolls, vehicles | Things collide, fall or get pushed |
| [postprocessing](https://github.com/pmndrs/postprocessing) | `postprocessing@6.39.6` | Bloom, vignette and other screen effects in one pass | Polish step |
| [Vite](https://vite.dev/guide/) | `vite@8.4.0` | Dev server with instant reload, static build | Always |
| [Playwright](https://playwright.dev/docs/intro) | `@playwright/test@1.65.1` | AI playtests, screenshots, video clips | Always |
| [meshoptimizer](https://meshoptimizer.org/) | `gltfpack` CLI | Shrinks glTF models (geometry and texture compression) | A model is over ~1 MB |
| [Transformers.js](https://huggingface.co/docs/transformers.js) | `@huggingface/transformers@4.3.2` | Runs AI models on the player's device (image, text, depth) | A mechanic needs it, e.g. photo → game piece |
| [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) | `recast-navigation@0.44.0` + `@recast-navigation/three@0.44.0` | Navmesh and pathfinding (Recast/Detour in WASM): crowds, obstacles that appear at runtime | Enemies or rivals must find their way round the level |
| [EffekseerForWebGL](https://github.com/effekseer/EffekseerForWebGL) | `1.80.8` release zip (not on npm) | Plays particle effects made in the free Effekseer editor: explosions, fire, smoke | Effects beyond what a few sprites can do |

## Notes

- **Rapier `-compat`** embeds its WASM as base64, so it works with any bundler and no plugin; the cost is ~1.8 MB gzipped. Call `await RAPIER.init()` once before creating a world.
- **Physics step** at a fixed 1/60 s with an accumulator; render every animation frame. Copy body transforms to meshes after stepping.
- **A box car slides.** A dynamic box pushed along the ground fights friction harder than you think. Give the chassis zero friction (`setFrictionCombineRule(Min)`) and add grip with a sideways impulse, or use Rapier's `DynamicRayCastVehicleController` for real wheels.
- **Grounded checks** use a downward ray (`world.castRay`) excluding the player's own body, never a fixed height: ramps and stairs break height checks.
- **postprocessing** needs `EffectComposer` + `RenderPass` + one `EffectPass` holding all effects. Turn the pass off in grey-box mode.
- **gltfpack**: `npx gltfpack -i in.glb -o out.glb -cc` (add `-tc` for texture compression; then load with `MeshoptDecoder` and `KTX2Loader`).
- **Transformers.js** downloads model weights at runtime (tens of MB); load them only after a player action, show progress, and cache.
- **recast-navigation** (MIT): `await init()` once (WASM), then build a navmesh from your level meshes with `threeToSoloNavMesh` (static) or `threeToTileCache` (when obstacles come and go, e.g. fallen bricks via `tileCache.addBoxObstacle`). Move agents with a `Crowd`. Build the navmesh from the grey-box colliders, not the art. `@recast-navigation/three` accepts any `three@0.x` as a peer. Tested in the Brick Rally demo (`demo/src/nav.js`) with `three@0.187.0`: load the split build with `init(async () => (await import("@recast-navigation/wasm/wasm")).default())` instead of the inlined default (~133 KB gzip of wasm), navmesh only the drivable surface (the whole terrain blocks the main thread for ~0.8 s on a slow phone), and grow each box obstacle by the agent radius: the tile cache does not pad obstacles.
- **EffekseerForWebGL** (MIT) is not published on npm by Effekseer; download `EffekseerForWebGL1.80.8.zip` from the [Effekseer 1.80.8 release](https://github.com/effekseer/Effekseer/releases/tag/1808) and copy `effekseer.min.js` (~165 KB) and `effekseer.wasm` (~1.4 MB) into `public/`. It is a classic script that defines a global `effekseer`: `effekseer.initRuntime('effekseer.wasm', …)`, `createContext()`, `context.init(renderer.getContext())`, then each frame `context.update()`, set the camera matrices, `context.draw()` and `renderer.resetState()`. Load it after the first player action. Tested in the Brick Rally demo (`demo/src/fx.js`) with `three@0.187.0`, Vite 8 and `postprocessing`: draw it in a pass between the `RenderPass` and the effects (it shares the scene's depth and gets bloom), with `setRestorationOfStatesFlag(false)` and `renderer.resetState()` after `draw()`. The zip's sample `.efk` files are covered by the download's MIT licence; `Simple_Ring_Shape2.efk` never finishes loading in 1.80.8. The samples are editor exports, so for anything else make your own effects in the Effekseer editor (same version).
- **Jolt instead of Rapier?** [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) (`jolt-physics`, MIT) is the WASM build of the engine Godot now uses by default. It is an alternative, not an addition: keep Rapier unless a specific Jolt feature is needed, and never run both.
