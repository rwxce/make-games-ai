# Asset sources

Everything under `site/public/textures/`, plus `brick-car.glb` and `brick-car-lod.glb`, is built from this folder by `scripts/build-assets.sh` (macOS). The script downloads pinned tools and checks their SHA-256: Material Maker 1.8, KTX-Software 4.4.2 and gltfpack 1.3.0 (through `npx`, not added as a dependency).

| File | What it is |
|---|---|
| `asphalt.ptex`, `sand.ptex`, `grass.ptex`, `rock.ptex` | Material Maker graphs, written for this project by `gen-ptex.mjs`. They use only built-in nodes with integer noise scales, so every map tiles. |
| `gen-ptex.mjs` | Writes the four `.ptex` files. Edit it and run `node assets-src/gen-ptex.mjs`, or open a `.ptex` in Material Maker and save over it. |
| `brick-car.src.glb` | The uncompressed Blender export of the car. gltfpack reads it. |
| `verify-assets.mjs` | Transcodes every KTX2 with three's Basis transcoder and checks that the car files keep `WheelFL/FR/RL/RR`. |

```sh
scripts/build-assets.sh            # textures + car, then verify
scripts/build-assets.sh textures   # textures only
scripts/build-assets.sh car        # car only
node assets-src/verify-assets.mjs  # verify only
```

Material Maker renders on the GPU. Run the script from a logged-in desktop session: a window flashes up during each export, and `--headless` exports nothing.

## Textures

Each material has three maps in `site/public/textures/`:

| Map | Size | Encoding | Colour space | Channels |
|---|---|---|---|---|
| `<m>_albedo.ktx2` | 512 | ETC1S (BasisLZ) | sRGB | RGB = base colour |
| `<m>_orm.ktx2` | 256 | ETC1S (BasisLZ) | linear | R = ambient occlusion, G = roughness, B = metalness (always 0) |
| `<m>_normal.ktx2` | 256 | UASTC + RDO + Zstd | linear | tangent-space normal, OpenGL (+Y up), like three expects |

All maps carry full mip chains. Rows are stored bottom-up (`--convert-texcoord-origin bottom-left`), so on three's own geometry they map the way a PNG from `TextureLoader` would, even though KTX2 textures load with `flipY = false`. Keep `normalScale` at `(1, 1)`. On a glTF mesh, whose UVs start at the top left, the maps come out mirrored vertically. For tiling noise that only matters for the normal map: set `normalScale.y = -1` there.

```js
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
// KTX2Loader finds its Basis transcoder next to itself; Vite bundles it, no setTranscoderPath needed.
const ktx2 = new KTX2Loader().detectSupport(renderer);
const [map, orm, normalMap] = await Promise.all(
  ["albedo", "orm", "normal"].map((k) => ktx2.loadAsync(`./textures/asphalt_${k}.ktx2`)),
);
for (const t of [map, orm, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); }
const asphalt = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, aoMap: orm, metalness: 0 });
```

`aoMap` reads the red channel and `roughnessMap` the green, so one ORM texture fills both. `aoMap` uses the same `uv` attribute unless you set `aoMap.channel`.

## Car

- `brick-car.glb`: `gltfpack -kn -km`, with no `-c`. It needs only `KHR_mesh_quantization`, which `GLTFLoader` reads without a decoder.
- `brick-car-lod.glb`: the same, plus `-si 0.25 -sp -se 0.03`, which leaves about 26 % of the triangles for rival cars.

`-kn` keeps every named node with its transform, wheels included. Each mesh moves onto an unnamed child node that carries the dequantization scale and offset. `getObjectByName("Tyre")` therefore returns a group, not the mesh.
