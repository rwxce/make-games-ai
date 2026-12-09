// Writes the four Material Maker graphs (asphalt, sand, grass, rock) as .ptex JSON
// next to this file. The .ptex files are committed; re-run this only after editing it:
//   node assets-src/gen-ptex.mjs
// Node types are Material Maker 1.8 built-ins (nodes/*.mmg in the app bundle).
// Every noise uses integer scales so the result tiles seamlessly.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SIZE = 9; // 2^9 = 512 px

// Material node input ports (nodes/material.mmg).
const ALBEDO = 0, ROUGHNESS = 2, NORMAL = 4, AO = 5;
// Voronoi output ports.
const V_NODES = 0, V_BORDERS = 1;

function graph(name) {
  const nodes = [];
  const connections = [];
  let i = 0;
  const g = {
    node(type, parameters, nodeName) {
      const n = nodeName ?? `${type}_${i}`;
      // Material Maker seeds noises from the node position, so positions are fixed.
      nodes.push({ name: n, type, node_position: { x: 200 * (i % 6), y: 160 * Math.floor(i / 6) }, parameters });
      i++;
      return n;
    },
    link(from, fromPort, to, toPort) {
      connections.push({ from, from_port: fromPort, to, to_port: toPort });
    },
    toJSON() {
      return { connections, label: 'Graph', name, node_position: { x: 0, y: 0 }, nodes, parameters: {}, type: 'graph' };
    },
  };
  return g;
}

const c = (r, g, b) => ({ r, g, b, a: 1 });
function gradient(...stops) {
  return { interpolation: 1, type: 'Gradient', points: stops.map(([pos, col]) => ({ pos, ...col })) };
}
const grey = (v) => c(v, v, v);
const perlin = (s, iterations, persistence) => ({ scale_x: s, scale_y: s, iterations, persistence });
const voronoi = (s, intensity = 1) => ({ scale_x: s, scale_y: s, stretch_x: 1, stretch_y: 1, intensity, randomness: 1 });
const fbm = (noise, s, iterations, persistence) => ({ noise, scale_x: s, scale_y: s, folds: 0, iterations, persistence, offset: 0 });
const FBM_PERLIN = 1, FBM_CELLULAR = 3;

function material(g) {
  return g.node('material', {
    albedo_color: { ...c(1, 1, 1), type: 'Color' },
    metallic: 0, roughness: 1, emission_energy: 1, normal: 1, ao: 1,
    depth_scale: 0.5, flags_transparent: false, sss: 0, size: SIZE,
  }, 'Material');
}
function colorize(g, input, port, grad) {
  const n = g.node('colorize', { gradient: grad });
  g.link(input, port, n, 0);
  return n;
}
function blend(g, top, bottom, type, amount) {
  const n = g.node('blend', { blend_type: type, amount });
  g.link(top, 0, n, 0);
  g.link(bottom, 0, n, 1);
  return n;
}
function normalMap(g, height, strength) {
  const n = g.node('normal_map2', { buffer: 1, param2: 0, size: SIZE, strength });
  g.link(height, 0, n, 0);
  return n;
}
const NORMAL_BLEND = 0, MULTIPLY = 2, OVERLAY = 4;

// Asphalt: dark binder, fine grain, small aggregate stones, broad stains.
function asphalt() {
  const g = graph('asphalt');
  const m = material(g);
  const stones = g.node('voronoi', voronoi(40, 0.9));
  const grain = g.node('fbm2', fbm(FBM_PERLIN, 128, 3, 0.6));
  const stains = g.node('perlin', perlin(3, 6, 0.6));
  const height = blend(g, stones, grain, NORMAL_BLEND, 0.45);
  const base = colorize(g, height, 0, gradient([0, grey(0.14)], [0.5, grey(0.24)], [0.8, grey(0.33)], [1, grey(0.46)]));
  const stain = colorize(g, stains, 0, gradient([0, grey(0.75)], [1, grey(1)]));
  const albedo = blend(g, stain, base, MULTIPLY, 1);
  g.link(albedo, 0, m, ALBEDO);
  g.link(colorize(g, height, 0, gradient([0, grey(0.95)], [1, grey(0.78)])), 0, m, ROUGHNESS);
  g.link(colorize(g, stones, V_NODES, gradient([0, grey(0.72)], [0.5, grey(1)])), 0, m, AO);
  g.link(normalMap(g, height, 0.5), 0, m, NORMAL);
  return g;
}

// Sand: warm beige, wind ripples bent by low-frequency noise, fine grain.
function sand() {
  const g = graph('sand');
  const m = material(g);
  const ripples = g.node('noise_anisotropic', { scale_x: 6, scale_y: 48, smoothness: 1, interpolation: 1 });
  const bend = g.node('perlin', perlin(3, 4, 0.5));
  const warp = g.node('warp', { mode: 0, amount: 0.25, eps: 0.05 });
  g.link(ripples, 0, warp, 0);
  g.link(bend, 0, warp, 1);
  const grain = g.node('fbm2', fbm(FBM_PERLIN, 160, 2, 0.5));
  const height = blend(g, grain, warp, NORMAL_BLEND, 0.35);
  const patches = g.node('perlin', perlin(4, 5, 0.55));
  const base = colorize(g, height, 0, gradient([0, c(0.55, 0.44, 0.29)], [1, c(0.82, 0.71, 0.52)]));
  const tint = colorize(g, patches, 0, gradient([0, c(0.85, 0.82, 0.78)], [1, grey(1)]));
  g.link(blend(g, tint, base, MULTIPLY, 1), 0, m, ALBEDO);
  g.link(colorize(g, grain, 0, gradient([0, grey(0.97)], [1, grey(0.88)])), 0, m, ROUGHNESS);
  g.link(colorize(g, warp, 0, gradient([0, grey(0.82)], [1, grey(1)])), 0, m, AO);
  g.link(normalMap(g, height, 0.4), 0, m, NORMAL);
  return g;
}

// Grass: fine blade grain over soft clumps, dry and dark patches.
function grass() {
  const g = graph('grass');
  const m = material(g);
  const blades = g.node('fbm2', fbm(FBM_PERLIN, 128, 3, 0.6));
  const clumps = g.node('fbm2', fbm(FBM_CELLULAR, 16, 3, 0.5));
  const height = blend(g, blades, clumps, NORMAL_BLEND, 0.6);
  const patches = g.node('perlin', perlin(3, 6, 0.6));
  const base = colorize(g, height, 0, gradient([0, c(0.07, 0.15, 0.04)], [0.5, c(0.2, 0.38, 0.1)], [1, c(0.4, 0.58, 0.2)]));
  const dry = colorize(g, patches, 0, gradient([0.25, c(0.66, 0.72, 0.52)], [0.75, grey(1)]));
  g.link(blend(g, dry, base, MULTIPLY, 1), 0, m, ALBEDO);
  g.link(colorize(g, height, 0, gradient([0, grey(0.98)], [1, grey(0.84)])), 0, m, ROUGHNESS);
  g.link(colorize(g, height, 0, gradient([0, grey(0.6)], [0.6, grey(1)])), 0, m, AO);
  g.link(normalMap(g, height, 0.45), 0, m, NORMAL);
  return g;
}

// Rock: cracked slabs (warped voronoi borders) with layered surface detail.
function rock() {
  const g = graph('rock');
  const m = material(g);
  const cells = g.node('voronoi', voronoi(5, 0.8));
  const bend = g.node('perlin', perlin(4, 3, 0.65));
  const cracks = g.node('warp', { mode: 0, amount: 0.25, eps: 0.05 });
  g.link(cells, V_BORDERS, cracks, 0);
  g.link(bend, 0, cracks, 1);
  const detail = g.node('fbm2', fbm(FBM_PERLIN, 8, 7, 0.62));
  const crackMask = colorize(g, cracks, 0, gradient([0, grey(0)], [0.12, grey(1)]));
  const height = blend(g, detail, crackMask, MULTIPLY, 0.75);
  const stone = colorize(g, detail, 0, gradient(
    [0, c(0.24, 0.22, 0.2)], [0.45, c(0.42, 0.39, 0.35)], [0.7, c(0.52, 0.5, 0.46)], [1, c(0.36, 0.33, 0.29)]));
  const crackShade = colorize(g, crackMask, 0, gradient([0, grey(0.35)], [1, grey(1)]));
  g.link(blend(g, crackShade, stone, MULTIPLY, 1), 0, m, ALBEDO);
  g.link(colorize(g, height, 0, gradient([0, grey(0.95)], [1, grey(0.68)])), 0, m, ROUGHNESS);
  g.link(colorize(g, crackMask, 0, gradient([0, grey(0.45)], [1, grey(1)])), 0, m, AO);
  g.link(normalMap(g, height, 1.0), 0, m, NORMAL);
  return g;
}

for (const g of [asphalt(), sand(), grass(), rock()]) {
  const json = g.toJSON();
  writeFileSync(join(here, `${json.name}.ptex`), JSON.stringify(json, null, '\t') + '\n');
  console.log(`wrote assets-src/${json.name}.ptex (${json.nodes.length} nodes)`);
}
