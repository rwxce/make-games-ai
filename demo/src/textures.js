import * as THREE from "three";

function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function tileNoise(size, cell, seed) {
  const random = rng(seed);
  const n = Math.ceil(size / cell);
  const grid = Array.from({ length: n * n }, random);
  const at = (x, y) => grid[((y + n) % n) * n + ((x + n) % n)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = x / cell;
      const gy = y / cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      out[y * size + x] = top + (bottom - top) * sy;
    }
  }
  return out;
}

function fbm(size, seed, cells = [64, 32, 16, 8, 4], weights = [0.4, 0.25, 0.15, 0.12, 0.08]) {
  const layers = cells.map((c, i) => tileNoise(size, c, seed + i * 97));
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = layers.reduce((sum, layer, k) => sum + layer[i] * weights[k], 0);
  return out;
}

function toTexture(size, paint, { srgb = true, repeat = [1, 1] } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, g, b] = paint(i % size, Math.floor(i / size), i);
    image.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function normalFrom(height, size, strength) {
  return toTexture(size, (x, y) => {
    const h = (dx, dy) => height[((y + dy + size) % size) * size + ((x + dx + size) % size)];
    const nx = (h(-1, 0) - h(1, 0)) * strength;
    const ny = (h(0, -1) - h(0, 1)) * strength;
    const len = Math.hypot(nx, ny, 1);
    return [((nx / len) * 0.5 + 0.5) * 255, ((ny / len) * 0.5 + 0.5) * 255, ((1 / len) * 0.5 + 0.5) * 255];
  }, { srgb: false });
}

export function makeTextures() {
  const S = 256;

  const grain = fbm(S, 11, [32, 8, 2, 1], [0.35, 0.3, 0.2, 0.15]);
  const wear = tileNoise(S, 64, 5);
  const asphalt = toTexture(S, (x, y, i) => {
    const lane = Math.exp(-(((x / S - 0.32) * 9) ** 2)) + Math.exp(-(((x / S - 0.68) * 9) ** 2));
    const stone = grain[i] > 0.72 ? 0.18 : 0;
    const v = 0.78 + (grain[i] - 0.5) * 0.45 + stone - lane * 0.16 * (0.6 + wear[i]);
    return [v * 255, v * 255, v * 255];
  });
  const asphaltNormal = normalFrom(grain, S, 3.5);

  const blades = fbm(S, 23, [16, 4, 2, 1], [0.3, 0.3, 0.25, 0.15]);
  const patches = tileNoise(S, 128, 9);
  const grass = toTexture(S, (x, y, i) => {
    const v = 0.82 + (blades[i] - 0.5) * 0.5 + (patches[i] - 0.5) * 0.2;
    const warm = (patches[i] - 0.5) * 0.12;
    return [Math.min(255, (v + warm) * 255), Math.min(255, v * 255), Math.min(255, (v - warm) * 255)];
  });
  const grassNormal = normalFrom(blades, S, 2.2);

  const barkNoise = new Float32Array(S * S);
  const streaks = tileNoise(S, 8, 31);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) barkNoise[y * S + x] = streaks[(Math.floor(y / 12) * 12 % S) * S + x] * 0.7 + streaks[y * S + x] * 0.3;
  const bark = toTexture(S, (x, y, i) => {
    const v = 0.7 + (barkNoise[i] - 0.5) * 0.7;
    return [v * 255, v * 255, v * 255];
  });
  const barkNormal = normalFrom(barkNoise, S, 4);

  const stoneHeight = fbm(S, 41);
  const rock = toTexture(S, (x, y, i) => {
    const v = 0.75 + (stoneHeight[i] - 0.5) * 0.6;
    return [v * 255, v * 255, v * 255];
  });
  const rockNormal = normalFrom(stoneHeight, S, 5);

  const waves = fbm(S, 53, [64, 32, 16], [0.5, 0.3, 0.2]);
  const waterNormal = normalFrom(waves, S, 6);
  waterNormal.repeat.set(40, 40);

  return { asphalt, asphaltNormal, grass, grassNormal, bark, barkNormal, rock, rockNormal, waterNormal };
}
