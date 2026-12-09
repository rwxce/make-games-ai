# Art that fits

## Where to get it

| Source | License | What it allows |
|---|---|---|
| [Kenney](https://kenney.nl/assets) | CC0 (public domain) | Anything, commercial included, no credit required |
| [Quaternius](https://quaternius.com/) | [Quaternius Asset License](https://quaternius.com/license.html) (since August 2026; older downloads keep the license they came with) | Use in personal, educational and commercial games, no credit required. **Not allowed**: reselling or redistributing the models themselves as assets or packs, even modified |

Rules that follow:

- Download packs into the user's own game (`public/models/`). Never commit them into a template, a starter kit or an asset collection someone else will download.
- Prefer `.glb` (glTF binary). Convert FBX/OBJ in Blender if needed.
- Keep a `CREDITS.md` anyway: it records where each model came from and under which license.

## Textures: Material Maker

[Material Maker](https://github.com/RodZill4/material-maker) (MIT, free; [itch.io](https://rodzilla.itch.io/material-maker), Steam, Homebrew `brew install material-maker`) builds tileable PBR textures from nodes: asphalt, sand, grass, rock. Export albedo, normal, roughness and AO maps at 1024 px or less, then:

- **Browser**: load them into `MeshStandardMaterial` (`map`, `normalMap`, `roughnessMap`, `aoMap`) with `wrapS`/`wrapT = RepeatWrapping`, and compress them to KTX2 for the web (`gltfpack -tc` or `toktx`).
- **Godot**: plug the maps into a `StandardMaterial3D` or Terrain3D's texture slots (`godot.md`).

Note each texture's source in `CREDITS.md`, like the models.

## Swapping boxes for models

1. Load with `GLTFLoader` from `three/addons/loaders/GLTFLoader.js`.
2. Fit the model with `kit/scale-fit.js`:
   - `fitToHeight(model, 1.8)` for a person, `fitToHeight(car, 1.4)` for a car's height;
   - `fitToReference(prop, playerMesh, 0.5)` for "half as tall as the player".
3. Add the model as a child of the grey-box mesh and hide the box material (`box.material.visible = false`). The physics collider does not change.
4. Re-run the playtest: models must not change the rules.

## Common problems

| Symptom | Cause | Fix |
|---|---|---|
| Car as big as a house | Packs use different units | `fitToReference` against the player |
| Model floats or sinks | Origin is not at the base | `fitToHeight` grounds it (`groundIt: true`) |
| Model faces backwards | Pack forward axis is +Z or −Z | Rotate the model child by π, not the body |
| Pure black model | No lights reach `MeshStandardMaterial` | Add a hemisphere light; check normals in Blender |
| Slow first load | Big textures | `gltfpack -cc -tc` (see `stack.md`) |
