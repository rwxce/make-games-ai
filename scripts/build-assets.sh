#!/usr/bin/env bash
# Rebuilds Brick Rally's art assets from assets-src/:
#   site/public/textures/{asphalt,sand,grass,rock}_{albedo,orm,normal}.ktx2
#   site/public/models/brick-car.glb      (gltfpack, quantized, no decoder needed)
#   site/public/models/brick-car-lod.glb  (gltfpack, ~25% triangles, for rivals)
#
# macOS only (Material Maker ships a .dmg; KTX-Software a .pkg). Material Maker
# renders on the GPU, so run this from a logged-in desktop session: its window
# flashes up for a few seconds per run. `--headless` exports nothing.
#
# Usage: scripts/build-assets.sh [textures|car|all]   (default: all)
# Downloads are cached in $ASSET_CACHE (default: $TMPDIR/brick-rally-assets).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/assets-src"
CACHE="${ASSET_CACHE:-${TMPDIR:-/tmp}/brick-rally-assets}"
WHAT="${1:-all}"

# --- Pinned tools -----------------------------------------------------------
# Material Maker 1.8 (MIT), https://github.com/RodZill4/material-maker/releases/tag/1.8
MM_VERSION="1.8"
MM_URL="https://github.com/RodZill4/material-maker/releases/download/1.8/material_maker_1_8.dmg"
MM_SHA256="2549aa9c18b71550355b752e03a1afd5a199dc7f56eafb371c06b721182ef3d8"
# KTX-Software 4.4.2 (Apache-2.0), https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2
KTX_VERSION="4.4.2"
case "$(uname -m)" in
  arm64) KTX_ARCH="arm64"; KTX_SHA256="500bd8f9d63358c3f3a0d83b724c8574436a72c37dc0e4bad90ec1ca38032c3c" ;;
  x86_64) KTX_ARCH="x86_64"; KTX_SHA256="efecc685ab891a6e119a9fdc8cbe038e135f9a367eb2f5d8a059553f947f1fea" ;;
  *) echo "unsupported arch $(uname -m)" >&2; exit 1 ;;
esac
KTX_URL="https://github.com/KhronosGroup/KTX-Software/releases/download/v$KTX_VERSION/KTX-Software-$KTX_VERSION-Darwin-$KTX_ARCH.pkg"
# gltfpack 1.3.0 (MIT, meshoptimizer), run from npm without adding a dependency.
GLTFPACK="gltfpack@1.3.0"

TEX_OUT="$ROOT/site/public/textures"
MODEL_OUT="$ROOT/site/public/models"
MATERIALS=(asphalt sand grass rock)

fetch() { # url sha256 dest
  if [ ! -f "$3" ] || ! echo "$2  $3" | shasum -a 256 -c --status; then
    mkdir -p "$(dirname "$3")"
    curl -fL --retry 3 -o "$3.part" "$1"
    echo "$2  $3.part" | shasum -a 256 -c --quiet
    mv "$3.part" "$3"
  fi
}

material_maker() {
  local app="$CACHE/mm-$MM_VERSION/Material Maker.app"
  if [ ! -x "$app/Contents/MacOS/Material Maker" ]; then
    fetch "$MM_URL" "$MM_SHA256" "$CACHE/dl/mm-$MM_VERSION/material_maker_1_8.dmg"
    local mnt; mnt="$(mktemp -d)"
    hdiutil attach -nobrowse -readonly -mountpoint "$mnt" "$CACHE/dl/mm-$MM_VERSION/material_maker_1_8.dmg" >/dev/null
    mkdir -p "$CACHE/mm-$MM_VERSION"
    cp -R "$mnt/Material Maker.app" "$CACHE/mm-$MM_VERSION/"
    hdiutil detach "$mnt" >/dev/null
  fi
  MM="$app/Contents/MacOS/Material Maker"
}

ktx_tools() {
  local dir="$CACHE/ktx-$KTX_VERSION-$KTX_ARCH"
  if [ ! -x "$dir/bin/ktx" ]; then
    fetch "$KTX_URL" "$KTX_SHA256" "$CACHE/dl/ktx-$KTX_VERSION/KTX-Software-$KTX_VERSION-Darwin-$KTX_ARCH.pkg"
    rm -rf "$CACHE/ktx-expand"
    pkgutil --expand-full "$CACHE/dl/ktx-$KTX_VERSION/KTX-Software-$KTX_VERSION-Darwin-$KTX_ARCH.pkg" "$CACHE/ktx-expand"
    mkdir -p "$dir"
    # bin/ and lib/ side by side: the tools find libktx through @executable_path/../lib.
    cp -R "$CACHE/ktx-expand/KTX-Software-$KTX_VERSION-Darwin-$KTX_ARCH-tools.pkg/Payload/usr/local/bin" "$dir/"
    cp -R "$CACHE/ktx-expand/KTX-Software-$KTX_VERSION-Darwin-$KTX_ARCH-library.pkg/Payload/usr/local/lib" "$dir/"
    rm -rf "$CACHE/ktx-expand"
  fi
  KTX="$dir/bin/ktx"
}

textures() {
  material_maker
  ktx_tools
  local work; work="$(mktemp -d)"
  mkdir -p "$work/512" "$work/256" "$TEX_OUT"
  local ptex=(); for m in "${MATERIALS[@]}"; do ptex+=("$SRC/$m.ptex"); done
  # Material Maker 1.8 CLI. "Godot/Godot 4 ORM" writes <name>_albedo.png (sRGB),
  # <name>_orm.png (R=AO, G=roughness, B=metallic) and <name>_normal.png (OpenGL, +Y).
  # --size is the output size in pixels (undocumented; parsed in start.gd).
  "$MM" --export-material --target "Godot/Godot 4 ORM" --size 512 -o "$work/512" "${ptex[@]}"
  "$MM" --export-material --target "Godot/Godot 4 ORM" --size 256 -o "$work/256" "${ptex[@]}"
  # bottom-left origin = rows flipped, so the textures map like TextureLoader PNGs
  # (flipY) on three's own geometry even though KTX2 textures have flipY = false.
  local common=(--generate-mipmap --convert-texcoord-origin bottom-left)
  for m in "${MATERIALS[@]}"; do
    "$KTX" create --format R8G8B8_SRGB --encode basis-lz --qlevel 128 "${common[@]}" \
      "$work/512/${m}_albedo.png" "$TEX_OUT/${m}_albedo.ktx2"
    "$KTX" create --format R8G8B8_UNORM --assign-tf linear --encode basis-lz --qlevel 128 "${common[@]}" \
      "$work/256/${m}_orm.png" "$TEX_OUT/${m}_orm.ktx2"
    "$KTX" create --format R8G8B8_UNORM --assign-tf linear --normalize \
      --encode uastc --uastc-quality 2 --uastc-rdo --uastc-rdo-l 4 --zstd 20 "${common[@]}" \
      "$work/256/${m}_normal.png" "$TEX_OUT/${m}_normal.ktx2"
  done
  for f in "$TEX_OUT"/*.ktx2; do "$KTX" validate "$f" >/dev/null; done
  rm -rf "$work"
  # The Basis transcoder is not copied: three's KTX2Loader imports its own and Vite bundles it.
}

car() {
  # assets-src/brick-car.src.glb is the uncompressed Blender export.
  # -kn keeps named nodes (WheelFL/FR/RL/RR, Hub*, Tyre*, body parts) with their
  #     transforms; each mesh moves onto an unnamed child carrying the dequantization transform.
  # -km keeps the BC_* materials unmerged.
  # No -c: output uses only KHR_mesh_quantization, which GLTFLoader reads natively.
  npx -y "$GLTFPACK" -i "$SRC/brick-car.src.glb" -o "$MODEL_OUT/brick-car.glb" -kn -km
  # Rival LOD: 25% target, permissive (-sp) so bevels across hard-normal seams can collapse.
  npx -y "$GLTFPACK" -i "$SRC/brick-car.src.glb" -o "$MODEL_OUT/brick-car-lod.glb" -kn -km -si 0.25 -sp -se 0.03
}

case "$WHAT" in
  textures) textures ;;
  car) car ;;
  all) textures; car ;;
  *) echo "usage: $0 [textures|car|all]" >&2; exit 1 ;;
esac
node "$SRC/verify-assets.mjs"
