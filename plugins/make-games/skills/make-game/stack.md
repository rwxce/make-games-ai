# The stack

Seven free libraries, all in the browser. Versions are the ones the template pins; bump them deliberately, to a release at least 7 days old.

| Library | Version | Job | Add it when |
|---|---|---|---|
| [Three.js](https://threejs.org/docs/) | `three@0.187.0` | Draws the 3D world (WebGL) | Always |
| [Rapier](https://rapier.rs/docs/user_guides/javascript/getting_started_js) | `@dimforge/rapier3d-compat@0.21.0` | Rigid-body physics: collisions, stacking, ragdolls, vehicles | Things collide, fall or get pushed |
| [postprocessing](https://github.com/pmndrs/postprocessing) | `postprocessing@6.39.6` | Bloom, vignette and other screen effects in one pass | Polish step |
| [Vite](https://vite.dev/guide/) | `vite@8.4.0` | Dev server with instant reload, static build | Always |
| [Playwright](https://playwright.dev/docs/intro) | `@playwright/test@1.65.1` | AI playtests, screenshots, video clips | Always |
| [meshoptimizer](https://meshoptimizer.org/) | `gltfpack` CLI | Shrinks glTF models (geometry and texture compression) | A model is over ~1 MB |
| [Transformers.js](https://huggingface.co/docs/transformers.js) | `@huggingface/transformers@4.3.2` | Runs AI models on the player's device (image, text, depth) | A mechanic needs it, e.g. photo → game piece |

## Notes

- **Rapier `-compat`** embeds its WASM as base64, so it works with any bundler and no plugin; the cost is ~1.8 MB gzipped. Call `await RAPIER.init()` once before creating a world.
- **Physics step** at a fixed 1/60 s with an accumulator; render every animation frame. Copy body transforms to meshes after stepping.
- **A box car slides.** A dynamic box pushed along the ground fights friction harder than you think. Give the chassis zero friction (`setFrictionCombineRule(Min)`) and add grip with a sideways impulse, or use Rapier's `DynamicRayCastVehicleController` for real wheels.
- **Grounded checks** use a downward ray (`world.castRay`) excluding the player's own body, never a fixed height: ramps and stairs break height checks.
- **postprocessing** needs `EffectComposer` + `RenderPass` + one `EffectPass` holding all effects. Turn the pass off in grey-box mode.
- **gltfpack**: `npx gltfpack -i in.glb -o out.glb -cc` (add `-tc` for texture compression; then load with `MeshoptDecoder` and `KTX2Loader`).
- **Transformers.js** downloads model weights at runtime (tens of MB); load them only after a player action, show progress, and cache.
