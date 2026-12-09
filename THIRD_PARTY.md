# Third-party software

Installed from npm at the pinned versions in `package.json`; not vendored in this repository.

| Package | License |
|---|---|
| three | MIT |
| @dimforge/rapier3d-compat | Apache-2.0 |
| postprocessing | Zlib |
| Lenis | MIT |
| recast-navigation, @recast-navigation/wasm (Recast & Detour) | MIT (Recast/Detour: zlib) |
| vite | MIT |
| @playwright/test | Apache-2.0 |

Fonts on the site (Space Grotesk, JetBrains Mono) load from Google Fonts under the SIL Open Font License.

## Vendored in `site/public/effekseer/`

[EffekseerForWebGL](https://github.com/effekseer/EffekseerForWebGL) 1.80.8 is not published on npm. `scripts/fetch-effekseer.sh` downloads the official release zip (`EffekseerForWebGL1.80.8.zip`), checks its SHA-256 and copies:

- `effekseer.min.js`, `effekseer.wasm`: the runtime, MIT License, Copyright (c) Effekseer Project (the licence header is kept in `effekseer.min.js`).
- `block.efk` (+ `Model/block.efkmodel`, `Texture/stonewallnormal_mini.png`, downscaled to 128 px) and `Simple_Ring_Shape1.efk`: sample effects from the same MIT-licensed download. The demo plays `block` when the brick wall bursts and `Simple_Ring_Shape1` (tinted yellow) on a turbo pad.

MIT License text: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The turbo flame, drift smoke and water splashes are this project's own three.js particles.

## Build-time tools (not redistributed)

`scripts/build-assets.sh` downloads these at pinned versions with checked SHA-256 to rebuild `site/public/textures/` and the car models:

| Tool | Version | License |
|---|---|---|
| [Material Maker](https://github.com/RodZill4/material-maker) | 1.8 | MIT |
| [KTX-Software](https://github.com/KhronosGroup/KTX-Software) | 4.4.2 | Apache-2.0 |
| [gltfpack](https://github.com/zeux/meshoptimizer) (meshoptimizer) | 1.3.0 | MIT |

The Basis Universal transcoder (Apache-2.0, Binomial LLC) that decodes the KTX2 textures ships inside three.js and is bundled from there.

The ground textures come from this project's own Material Maker graphs (`assets-src/*.ptex`); the car is this project's own Blender model. No other third-party 3D models, textures or sounds are included.

## Sound and music

None of it is third-party, and there are no audio files: `demo/src/audio.js` synthesizes every sound at runtime with the browser's Web Audio API (oscillators, filtered noise, a step sequencer for the music). The music track, its melody and the effects are this project's own work under the repository's licence. No samples (Kenney or otherwise) are included.

## Vendored skill

`skills/rig-modular-characters/` is copied unchanged from [MengTo/Skills](https://github.com/MengTo/Skills/tree/01f34ac1041b4a528c9128e99d4daf31133fb646/agent-skills/3d/rig-modular-characters) at commit `01f34ac`, under the MIT License, Copyright (c) 2026 Meng To. Its `LICENSE` file is kept next to it. The motion sources it cites (CMU, Flare, 0 A.D., Quaternius) carry their own terms, listed in its `MOVEMENT.md` and `REFERENCES.md`.
