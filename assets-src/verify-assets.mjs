// Checks the built assets without a browser:
// - every KTX2 texture transcodes with the same basis_transcoder three's KTX2Loader uses
//   (three/examples/jsm/libs/basis/), all mip levels, to RGBA32;
// - brick-car.glb and brick-car-lod.glb still have WheelFL/FR/RL/RR as translation-only
//   nodes with meshes under them, and use no extension that needs a decoder.
// Usage: node assets-src/verify-assets.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'site/public');
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
let failed = false;
const fail = (msg) => { console.error(`FAIL ${msg}`); failed = true; };

// --- Textures -----------------------------------------------------------------
const basisDir = fileURLToPath(new URL('../node_modules/three/examples/jsm/libs/basis/', import.meta.url));
// The transcoder is a classic script (it defines a global BASIS); the repo is "type": "module", so evaluate it directly.
const BASIS = new Function('require', '__dirname', `${readFileSync(join(basisDir, 'basis_transcoder.js'), 'utf8')}\nreturn BASIS;`)(
  createRequire(import.meta.url), basisDir);
const basis = await BASIS({ wasmBinary: readFileSync(join(basisDir, 'basis_transcoder.wasm')) });
basis.initializeBasis();
const RGBA32 = 13; // basis transcoder_texture_format cTFRGBA32

const texDir = join(pub, 'textures');
let texTotal = 0;
for (const name of readdirSync(texDir).filter((f) => f.endsWith('.ktx2')).sort()) {
  const bytes = readFileSync(join(texDir, name));
  texTotal += bytes.length;
  const file = new basis.KTX2File(new Uint8Array(bytes));
  try {
    if (!file.isValid()) { fail(`${name}: not a valid KTX2`); continue; }
    const w = file.getWidth(), h = file.getHeight(), levels = file.getLevels();
    const kind = file.isUASTC() ? 'UASTC' : 'ETC1S';
    // KTX2Loader picks the colour space from the DFD transfer function (2 = sRGB, 1 = linear).
    const srgb = bytes[bytes.readUInt32LE(48) + 14] === 2;
    if (!file.startTranscoding()) { fail(`${name}: startTranscoding failed`); continue; }
    for (let mip = 0; mip < levels; mip++) {
      const dst = new Uint8Array(file.getImageTranscodedSizeInBytes(mip, 0, 0, RGBA32));
      if (!file.transcodeImage(dst, mip, 0, 0, RGBA32, 0, -1, -1)) fail(`${name}: mip ${mip} transcode failed`);
    }
    const expectSrgb = name.includes('_albedo');
    if (srgb !== expectSrgb) fail(`${name}: transfer function ${srgb ? 'sRGB' : 'linear'}, expected ${expectSrgb ? 'sRGB' : 'linear'}`);
    if (levels !== Math.log2(Math.max(w, h)) + 1) fail(`${name}: ${levels} mip levels for ${w}x${h}`);
    console.log(`ok ${name.padEnd(22)} ${w}x${h} ${kind} ${srgb ? 'sRGB  ' : 'linear'} ${levels} mips ${kb(bytes.length)}`);
  } finally {
    file.close();
    file.delete();
  }
}
console.log(`textures total ${kb(texTotal)}`);

// --- Car models ---------------------------------------------------------------
const WHEELS = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'];
const DECODER_EXTENSIONS = ['EXT_meshopt_compression', 'KHR_draco_mesh_compression', 'KHR_texture_basisu'];
function readGlb(path) {
  const b = readFileSync(path);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path} is not a glb`);
  return { size: b.length, json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) };
}
for (const name of ['brick-car.glb', 'brick-car-lod.glb']) {
  const path = join(pub, 'models', name);
  try { statSync(path); } catch { fail(`${name} missing`); continue; }
  const { size, json } = readGlb(path);
  const tris = (n) => {
    const node = json.nodes[n];
    let t = 0;
    if (node.mesh !== undefined) for (const p of json.meshes[node.mesh].primitives) t += json.accessors[p.indices ?? p.attributes.POSITION].count / 3;
    for (const c of node.children ?? []) t += tris(c);
    return t;
  };
  const total = json.scenes[json.scene ?? 0].nodes.reduce((s, n) => s + tris(n), 0);
  const needs = (json.extensionsRequired ?? []).filter((e) => DECODER_EXTENSIONS.includes(e));
  if (needs.length) fail(`${name}: needs a decoder for ${needs.join(', ')}`);
  const wheelInfo = [];
  for (const w of WHEELS) {
    const i = json.nodes.findIndex((n) => n.name === w);
    if (i < 0) { fail(`${name}: node ${w} missing`); continue; }
    const n = json.nodes[i];
    if (n.matrix || n.rotation || n.scale) fail(`${name}: ${w} has rotation/scale/matrix; steering code expects translation only`);
    if (tris(i) === 0) fail(`${name}: ${w} has no mesh under it`);
    wheelInfo.push(`${w}@${(n.translation ?? [0, 0, 0]).map((v) => v.toFixed(2)).join(',')} (${tris(i)} tris)`);
  }
  console.log(`ok ${name.padEnd(18)} ${kb(size)} ${total} triangles, extensions required: ${(json.extensionsRequired ?? []).join(', ') || 'none'}`);
  console.log(`   ${wheelInfo.join('  ')}`);
}

if (failed) process.exit(1);
