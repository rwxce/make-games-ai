# The Godot route

Godot is a free, MIT-licensed engine for Windows, macOS and Linux. Pick it when the user wants a bigger 3D world than the browser holds comfortably: streamed terrain, destructible ground, many enemies. This is a guide, not a template; you build the project with the user in the editor and in GDScript. The method stays the same: grey boxes, fun, then art. The web playtest and clip kit do not apply; Godot has its own headless test loop (below).

Facts checked on 2026-12-09 against the official docs and repositories linked in each section. Godot's current stable release is **4.7.2**; use it unless the user already has a project.

## Setup

1. Download Godot 4.7.x (standard build, not .NET unless the user wants C#) from [godotengine.org/download](https://godotengine.org/download).
2. New project → renderer **Forward+** for desktop. Pick **Compatibility** from day one if the game must run on the web (see "Web export").
3. Put the `godot` binary on the PATH so you can run it from the terminal (`godot --version`).
4. Add plugins into `addons/` of the user's project only when a feature below needs them. Each one is a native GDExtension: check that it ships a binary for every platform the user targets.

## Pick tools by feature

| Feature | Use | Comes with Godot? |
|---|---|---|
| Physics | Jolt | Yes, default for new 3D projects since 4.6 |
| Enemies that find their way | `NavigationRegion3D` + `NavigationAgent3D` | Yes (Recast inside) |
| Big open world | Terrain3D | No, plugin |
| Ground you can dig or blow up | Voxel Tools | No, plugin |
| Noise for terrain and spawns | `FastNoiseLite` (or FastNoise2, alpha) | `FastNoiseLite` yes |
| Explosions, fire, smoke | EffekseerForGodot4 | No, plugin |
| Textures | Material Maker | No, separate app |
| Lighter meshes | Automatic mesh LOD (meshoptimizer) | Yes; `gltfpack` optional |

### Physics: Jolt

New 3D projects use Jolt by default since Godot 4.6; projects made before keep their engine. Check **Project Settings → Physics → 3D → Physics Engine**. Use `RigidBody3D` for things that get pushed, `CharacterBody3D` with `move_and_slide()` for the player, `VehicleBody3D` for wheeled vehicles. Step-dependent logic goes in `_physics_process`, not `_process`.

Sources: [Using Jolt Physics](https://docs.godotengine.org/en/stable/tutorials/physics/using_jolt_physics.html), [Godot 4.6 release notes](https://godotengine.org/releases/4.6/).

### Enemies: NavigationRegion3D and NavigationAgent3D

Add a `NavigationRegion3D` over the level, bake its `NavigationMesh`, and give each enemy a `NavigationAgent3D`: set `target_position`, then each physics frame move toward `get_next_path_position()`. Turn on `avoidance_enabled` so enemies do not stack. Re-bake with `bake_navigation_mesh()` when the level changes.

Godot's navmesh baker is Recast: Godot vendors `thirdparty/recastnavigation` (Zlib) and `modules/navigation_3d/3d/nav_mesh_generator_3d.cpp` calls it (`rcRasterizeTriangles`, `rcBuildCompactHeightfield`…). The user-facing docs do not name it, so you need no extra library and no extra licence notice beyond Godot's own.

Sources: [Using navigation meshes](https://docs.godotengine.org/en/stable/tutorials/navigation/navigation_using_navigationmeshes.html), [Godot COPYRIGHT.txt](https://github.com/godotengine/godot/blob/master/COPYRIGHT.txt).

### Big open world: Terrain3D

[Terrain3D](https://github.com/TokisanGames/Terrain3D) (MIT) is an editable, streamed heightmap terrain with texture painting and foliage instancing. Current release **v1.1.0-stable** (2026-10-30) supports Godot 4.5–4.8; v1.0.2 was the release that added Godot 4.6. Install from the editor's AssetLib tab or unzip the release into `addons/`, then follow the [installation guide](https://terrain3d.readthedocs.io/en/1.1/docs/installation.html). Read [Changes between 1.0 and 1.1](https://github.com/TokisanGames/Terrain3D/discussions/756) before upgrading an old project.

Grey-box tip: start with a flat region and a few sculpted hills; paint textures only after the level is fun.

### Ground you can dig or blow up: Voxel Tools

[Voxel Tools](https://github.com/Zylann/godot_voxel) (MIT) does blocky or smooth voxel terrain you can edit at runtime (`VoxelTool.do_sphere()` for a crater). Two editions:

- **GDExtension** (use this): unzip into the project, works with an official Godot build. The docs say Godot 4.4.1 or later; the current release, *Voxel Tools GDExtension 1.7*, is built for **Godot 4.5+**. It is newer and less tested than the module, and it does **not** include FastNoise2. Prebuilt binaries cover Windows, Linux and macOS (x86_64, arm64), iOS and Android. **No web binary.**
- **Module**: a custom Godot build with the voxel module compiled in (v1.7 is based on the 4.7 branch). It includes FastNoise2 but means using their editor build and export templates.

Sources: [Getting Voxel Tools](https://voxel-tools.readthedocs.io/en/latest/getting_the_module/), [releases](https://github.com/Zylann/godot_voxel/releases).

### Noise: FastNoiseLite first

`FastNoiseLite` is built into Godot (a `Noise` resource): use it for heightmaps, cave masks, spawn scatter. Assign it to a `NoiseTexture2D` to preview it in the inspector.

[godot_fast_noise_2](https://github.com/Zylann/godot_fast_noise_2) (MIT) brings SIMD FastNoise2 as a GDExtension for Godot 4.4+, but its only release is **v0.1-alpha** (2024-12) and the README marks it work in progress, with unresolved Linux ARM64 and macOS builds. Offer it only if `FastNoiseLite` is measurably too slow.

Sources: [FastNoiseLite class](https://docs.godotengine.org/en/stable/classes/class_fastnoiselite.html).

### Effects: EffekseerForGodot4

[EffekseerForGodot4](https://github.com/effekseer/EffekseerForGodot4) (MIT) plays particle effects made in the free [Effekseer](https://effekseer.github.io) editor: explosions, fire, smoke, sparks. Latest stable plugin **1.80.5.1** (2026-07-10, fixes a script error in Godot 4.7); 1.80.7 is a pre-release. Use the Effekseer editor of the same version as the plugin. Docs: [Help for Godot](https://effekseer.github.io/Help_Godot/v4/index.html).

Godot's own `GPUParticles3D` is enough for dust and sparks; reach for Effekseer when the user wants authored, layered effects.

Not verified: web export support of the plugin, and the licence of Effekseer's bundled sample effects. Make your own effects, or check the sample's terms before shipping one.

### Textures: Material Maker

[Material Maker](https://github.com/RodZill4/material-maker) (MIT, built on Godot) makes procedural PBR textures with nodes and paints 3D models. Export albedo, normal, roughness, metallic and AO maps and plug them into a `StandardMaterial3D` (or Terrain3D's texture slots). See `assets.md`.

### Lighter meshes: automatic LOD

Godot generates LODs on import for glTF, `.blend`, Collada and FBX scenes, using meshoptimizer behind the scenes; OBJ is not automatic by default. Nothing to install. Use `gltfpack` (`stack.md`) only to shrink files before import, not for LODs.

Source: [Mesh level of detail](https://docs.godotengine.org/en/stable/tutorials/3d/mesh_lod.html).

### Not a fit here

- **ozz-animation**: Godot already blends and retargets animation with `AnimationTree` and `AnimationPlayer`.
- **The Forge**: a separate rendering framework, an alternative to Godot rather than something to add to it.

## Working

1. **Grey boxes**: `CSGBox3D`, `CSGCylinder3D` and `MeshInstance3D` primitives in greys, with simple collision shapes. No plugins yet unless the core mechanic needs one (digging needs Voxel Tools from day one).
2. **Make it fun**: keep tunables as `@export` variables at the top of each script so the user can tune them in the inspector.
3. **Art**: Kenney and Quaternius packs as `.glb` (licences in `assets.md`), textures from Material Maker, missing pieces from Blender MCP (`blender-mcp.md`). Packs come in different scales: fit each model next to the player before you commit it.

## Playtest: one headless test per rule

Godot runs without a window: `godot --headless --path . -s res://tests/run_tests.gd`. The script extends `SceneTree` (or `MainLoop`), loads the main scene, drives input with `Input.action_press()` / `Input.parse_input_event()`, steps frames, asserts on game state, and calls `quit(1)` on failure so the exit code is red.

Write one test per rule in `GAME.md` (reach the goal, lose on purpose, the edge cases), and add one for every bug the user reports. Run them after every step, same as the web route. Expose the game state on an autoload (e.g. `Game.state`) so tests read numbers, never pixels.

Source: [Command line tutorial](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html).

## Optional: godot-mcp

[godot-mcp](https://github.com/Coding-Solo/godot-mcp) (MIT, community, not by the Godot project) lets your agent launch the editor, run the project, read debug output and create scenes or nodes. Not tested by this skill. Offer it only if the user asks, and say this first:

- It runs Godot with its own GDScript operations script (`--script`) and runs the user's project, so any code in the project executes.
- Its path check (`validatePath`) only rejects `..`; absolute paths anywhere on the disk are accepted.
- It depends on `@modelcontextprotocol/sdk@0.6.0`, an old SDK, and on `axios` and `fs-extra` with `^` ranges, so installs are not reproducible.

If the user still wants it, pin the version: the server command is `npx @coding-solo/godot-mcp@0.1.1`, added the way your tool adds MCP servers (for example `claude mcp add godot -- npx @coding-solo/godot-mcp@0.1.1` in Claude Code, `codex mcp add godot -- npx @coding-solo/godot-mcp@0.1.1` in Codex, or an `mcpServers` entry in Cursor). [`INSTALL.md`](https://github.com/rwxce/make-games-ai/blob/main/INSTALL.md) lists each tool's MCP docs. The headless tests above work without it.

## Optional: web export, with a warning

Godot 4 exports to the web only with the **Compatibility** renderer (WebGL 2); Forward+ and Mobile do not run there. Plugins load only if **Extensions Support** is on in the export preset, which needs cross-origin isolation headers on the host, and each GDExtension must ship a web build:

- Terrain3D includes a web build, but its docs call web exports very experimental.
- Voxel Tools GDExtension ships no web binary.
- EffekseerForGodot4 on the web: not verified.

If the browser is the main target, the browser route (`SKILL.md`) is the better fit.

Source: [Exporting for the web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html).

## Licences

| Piece | Licence |
|---|---|
| Godot (includes Jolt, Recast, meshoptimizer, FastNoiseLite) | MIT; bundled third-party code under its own permissive licences, listed in Godot's `COPYRIGHT.txt` |
| Terrain3D | MIT |
| Voxel Tools | MIT |
| godot_fast_noise_2 | MIT |
| EffekseerForGodot4, Effekseer | MIT |
| Material Maker | MIT |
| godot-mcp | MIT |

Ship Godot's licence notice with the game (credits screen or `CREDITS.md`), plus each plugin's notice: see [Complying with licenses](https://docs.godotengine.org/en/stable/about/complying_with_licenses.html).
