# Third-party software

Installed from npm at the pinned versions in `package.json`; not vendored in this repository.

| Package | License |
|---|---|
| three | MIT |
| @dimforge/rapier3d-compat | Apache-2.0 |
| postprocessing | Zlib |
| Lenis | MIT |
| vite | MIT |
| @playwright/test | Apache-2.0 |

Fonts on the site (Space Grotesk, JetBrains Mono) load from Google Fonts under the SIL Open Font License.

No third-party 3D models, textures or sounds are included.

## Vendored skill

`plugins/make-games/skills/rig-modular-characters/` is copied unchanged from [MengTo/Skills](https://github.com/MengTo/Skills/tree/01f34ac1041b4a528c9128e99d4daf31133fb646/agent-skills/3d/rig-modular-characters) at commit `01f34ac`, under the MIT License, Copyright (c) 2026 Meng To. Its `LICENSE` file is kept next to it. The motion sources it cites (CMU, Flare, 0 A.D., Quaternius) carry their own terms, listed in its `MOVEMENT.md` and `REFERENCES.md`.
