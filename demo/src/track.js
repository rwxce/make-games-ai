import * as THREE from "three";

export const TERRAIN = { size: 380, cells: 190 };
export const ROAD_HALF = 5.5;
export const GATES = 10;
export const WATER_LEVEL = 0;
// The shore, scaled with the terrain (was 96–128 m on the 280 m island).
export const COAST = [130, 174];

// ~1.16 km: a long straight along the south shore, wide sweepers, one hairpin (north-east).
const CONTROL = [
  [-70, -110], [0, -114], [70, -108], [106, -80], [116, -36], [104, 8], [70, 28], [30, 22], [10, -8], [-10, -44],
  [-42, -62], [-74, -42], [-74, 0], [-46, 26], [-8, 46], [30, 66], [68, 72], [92, 94], [72, 114], [30, 108],
  [-12, 98], [-56, 88], [-94, 62], [-114, 20], [-114, -30], [-102, -80],
];

function elevationAt(t) {
  const a = t * Math.PI * 2;
  return 6.5 + 2.8 * Math.sin(a * 3 + 0.4) + 1.5 * Math.sin(a * 5 + 1.7);
}

function hills(x, z) {
  const base = 6 + 4.2 * Math.sin(x * 0.043) * Math.cos(z * 0.05) + 2.6 * Math.sin(x * 0.11 + z * 0.07) + 1.3 * Math.sin(z * 0.19 - x * 0.13);
  const r = Math.hypot(x, z);
  const coast = 1 - THREE.MathUtils.smoothstep(r, COAST[0], COAST[1]);
  return base * coast - 7 * (1 - coast);
}

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildCourse() {
  const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  const count = Math.round(curve.getLength() / 0.5);
  const samples = [];
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    tangent.y = 0;
    tangent.normalize();
    p.y = elevationAt(t);
    samples.push({ t, p, tangent, side: new THREE.Vector3(tangent.z, 0, -tangent.x) });
  }

  const cell = 8;
  const buckets = new Map();
  samples.forEach((s, i) => {
    const key = `${Math.floor(s.p.x / cell)},${Math.floor(s.p.z / cell)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  });

  function nearest(x, z, radius = 3) {
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let best = -1;
    let bestD = Infinity;
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (const i of buckets.get(`${cx + dx},${cz + dz}`) ?? []) {
          const s = samples[i];
          const d = (s.p.x - x) ** 2 + (s.p.z - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    return best < 0 ? null : { index: best, distance: Math.sqrt(bestD) };
  }

  function heightAt(x, z) {
    const wild = hills(x, z);
    const near = nearest(x, z);
    if (!near) return wild;
    const road = samples[near.index].p.y;
    const blend = THREE.MathUtils.smoothstep(near.distance, ROAD_HALF + 1.5, ROAD_HALF + 16);
    return road + (wild - road) * blend;
  }

  const { size, cells } = TERRAIN;
  const n = cells + 1;
  const heights = new Float32Array(n * n);
  const step = size / cells;
  for (let ix = 0; ix < n; ix++) {
    for (let iz = 0; iz < n; iz++) {
      heights[ix * n + iz] = heightAt(-size / 2 + ix * step, -size / 2 + iz * step);
    }
  }

  const gates = Array.from({ length: GATES }, (_, k) => {
    const s = samples[Math.round((k / GATES) * count) % count];
    return { index: samples.indexOf(s), p: s.p.clone(), tangent: s.tangent.clone(), side: s.side.clone() };
  });

  const at = (fraction) => samples[Math.round(fraction * count) % count];
  const features = {
    wall: at(0.555),
    ramp: at(0.735),
    boosts: [at(0.05), at(0.2), at(0.88)],
  };

  const random = mulberry32(7);
  const props = { trees: [], rocks: [] };
  for (let tries = 0; tries < 12000 && props.trees.length < 560; tries++) {
    const x = (random() - 0.5) * 320;
    const z = (random() - 0.5) * 320;
    const near = nearest(x, z, 4);
    if (near && near.distance < ROAD_HALF + 5) continue;
    const y = heightAt(x, z);
    if (y < WATER_LEVEL + 1.2) continue;
    props.trees.push({ x, y, z, scale: 0.8 + random() * 0.9, spin: random() * Math.PI * 2, tint: random(), nearRoad: !near || near.distance < 26 });
  }
  for (let tries = 0; tries < 6000 && props.rocks.length < 160; tries++) {
    const x = (random() - 0.5) * 340;
    const z = (random() - 0.5) * 340;
    const near = nearest(x, z, 4);
    if (near && near.distance < ROAD_HALF + 3) continue;
    const y = heightAt(x, z);
    if (y < WATER_LEVEL - 1) continue;
    props.rocks.push({ x, y, z, scale: 0.5 + random() * 1.6, spin: random() * Math.PI * 2 });
  }

  return { curve, samples, count, nearest, heightAt, heights, gates, features, props };
}

// Starting grid: rivals ahead in two columns, the player on the last slot (index into this list).
export const GRID = [
  { index: 46, offset: -2.6 },
  { index: 36, offset: 2.6 },
  { index: 26, offset: -2.6 },
  { index: 16, offset: 2.6 },
];
export const PLAYER_SLOT = GRID.length - 1;

export function spawnPose(course, index = GRID[PLAYER_SLOT].index, offset = GRID[PLAYER_SLOT].offset) {
  const s = course.samples[index % course.count];
  const yaw = Math.atan2(s.tangent.x, s.tangent.z);
  return { position: { x: s.p.x + s.side.x * offset, y: s.p.y + 1.2, z: s.p.z + s.side.z * offset }, rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw) };
}
