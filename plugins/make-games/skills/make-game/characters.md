# Characters, from a capsule to a 100 m giant

A character is three things: a physics body, a skinned mesh, and animation clips. Build them in that order, and keep each one swappable without touching the others.

## Pick the cheapest route that works

| Route | Use it when | Cost |
|---|---|---|
| **Grey-box capsule** | Always first. Rules and feel before any model. | Free, minutes |
| **A rigged pack** | Kenney (CC0) or Quaternius characters fit the style. Check the license in `assets.md`. | Free, an hour |
| **Rig it in Blender MCP** | You have a model with no skeleton, or a pack character needs changes. Rigify metarig, generate, bind with automatic weights, export GLB. | Free, an afternoon |
| **Full production** | A hero character with separate face, hair, armor, cloth and a large move library. Follow the `rig-modular-characters` skill. | Paid generation and render time |

The full-production skill uses paid services (Tripo for meshes, RunPod for 4K renders). Before any paid call, tell the user what it costs and wait for a yes. Never start one on your own.

## The body is physics, the mesh is a passenger

- The player is a Rapier capsule: dynamic with rotations locked, or kinematic with a character controller. The model is a visual child that follows it every frame.
- Use in-place clips. Move the capsule with physics, then set the walk clip's `timeScale` to `speed / clipSpeed` (the speed the clip was authored at) so the feet stop sliding.
- Scale the model with `kit/scale-fit.js` (`fitToHeight(model, metres)`). One unit is one metre, always. Scale the model, never the world.

## Animation in Three.js

```js
const gltf = await new GLTFLoader().loadAsync("./models/hero.glb");
const hero = SkeletonUtils.clone(gltf.scene);
const mixer = new THREE.AnimationMixer(hero);
const clip = (name) => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name));
const idle = clip("Idle").play();
const run = clip("Run");
idle.crossFadeTo(run.reset().play(), 0.25, false);
mixer.update(frameSeconds);
```

- Use `SkeletonUtils.clone` (from `three/addons/utils/SkeletonUtils.js`) for every extra copy. A plain `clone()` shares the skeleton, so every copy moves together.
- Call `mixer.update` once per rendered frame, after physics.
- Keep one skinned mesh per character, at most four bone influences per vertex, and under about 100 bones on phones.

## Giants: 10 m to 100 m and beyond

Big characters fail in five predictable ways.

1. **Physics explodes.** A 100 m dynamic body with a huge mass flings everything it touches. Make the giant kinematic (`kinematicPositionBased`), move it from animation, and attach sensor colliders to the feet and hands. Each step, copy them from the bones' world positions. Smaller things stay dynamic and get pushed.
2. **The far plane clips it.** Set the camera `far` to cover the giant from where the player stands (often 2,000 to 5,000). Turn on `logarithmicDepthBuffer: true` in the renderer so distant surfaces don't flicker.
3. **Shadows vanish.** One shadow camera can't cover a 100 m body and a 1 m player at once. Use cascaded shadows (`three/addons/csm/CSM.js`), or give the giant its own low-resolution shadow and keep the sharp one near the player.
4. **It looks small.** Scale is read from references and motion, not from the number.
   - Put human-sized things near its feet: trees, cars, doors.
   - Slow it down. Stride frequency falls with the square root of leg length, so a 100 m walker at 50× human size plays its walk at about 1/7 speed (`timeScale ≈ 1 / Math.sqrt(scale)`).
   - Keep the camera low with a wide FOV, and add haze: fog that starts closer than the giant's height.
5. **It has no weight.** Detect a footfall when a foot bone crosses the ground going down. On each footfall:
   - shake the camera, falling off with distance;
   - spawn a dust ring;
   - apply a radial impulse to dynamic bodies nearby;
   - optionally, play the sound late by distance divided by 343 m/s.

Use `THREE.LOD` with two or three simplified meshes (`gltfpack -si 0.25`), because a giant is visible from across the map.

## Test it like any other mechanic

Expose what the AI player needs on `window.__game`: footfall count, the giant's position, whether the player is inside a stomp radius. Then assert real outcomes. For example: after ten game seconds of walking, at least three crates are knocked over, and the player standing at the stomp point loses a life. Wait on game time, never wall-clock time (`playtest.md`).

## Licenses

- Kenney: CC0. Quaternius: see `assets.md`.
- Mixamo characters and animations need an Adobe account. Read Adobe's Mixamo terms before shipping, and don't commit the raw downloads to a public repository.
- Motion-capture libraries such as CMU have their own notices. `rig-modular-characters/MOVEMENT.md` shows how to record them per clip.
