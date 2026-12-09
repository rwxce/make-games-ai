#!/bin/sh
# Vendors EffekseerForWebGL 1.80.8 (MIT, not published on npm) into site/public/effekseer/.
# Downloads the official release zip, checks its SHA256, and copies the runtime plus the few
# sample effects the demo plays (they ship in the same MIT-licensed download).
set -eu
cd "$(dirname "$0")/.."
SHA=cf52e634f7db0c46d925561341170b0c44cfb33b3299c852ee72018e18fce57e
URL=https://github.com/effekseer/Effekseer/releases/download/1808/EffekseerForWebGL1.80.8.zip
OUT=site/public/effekseer
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL -o "$TMP/efk.zip" "$URL"
echo "$SHA  $TMP/efk.zip" | shasum -a 256 -c -
unzip -q "$TMP/efk.zip" -d "$TMP/x"
rm -rf "$OUT"
mkdir -p "$OUT/Texture" "$OUT/Model"
# Simple_Ring_Shape2.efk (the flame ring) never finishes loading in 1.80.8, so the turbo flame is our own.
cp "$TMP/x/effekseer.min.js" "$TMP/x/effekseer.wasm" "$OUT/"
R="$TMP/x/Resources"
cp "$R/block.efk" "$R/Simple_Ring_Shape1.efk" "$OUT/"
cp "$R/Model/block.efkmodel" "$OUT/Model/"
# block.efk's normal map is 577 kB; a 128 px copy looks the same on flying debris (macOS sips).
if command -v sips >/dev/null; then
  sips -Z 128 "$R/Texture/stonewallnormal_mini.png" --out "$OUT/Texture/stonewallnormal_mini.png" >/dev/null
else
  cp "$R/Texture/stonewallnormal_mini.png" "$OUT/Texture/"
fi
ls "$TMP/x" | grep -i -E 'licen|readme' | while read -r f; do cp "$TMP/x/$f" "$OUT/"; done
du -sh "$OUT"
