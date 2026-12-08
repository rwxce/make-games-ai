import * as THREE from "three";

export const TERRAIN = { size: 280, cells: 140 };
export const ROAD_HALF = 5.5;
export const GATES = 8;
export const WATER_LEVEL = 0;

const CONTROL = [
  [0, 64], [36, 60], [64, 36], [70, 2], [52, -30], [22, -44], [0, -62], [-34, -64],
  [-62, -40], [-66, -6], [-46, 14], [-22, 18], [-30, 42],
];

function elevationAt(t) {
  const a = t * Math.PI * 2;
  return 6.5 + 2.6 * Math.sin(a * 2 + 0.4) + 1.4 * Math.sin(a * 3 + 1.7);
}

function hills(x, z) {
  const base = 6 + 4.2 * Math.sin(x * 0.043) * Math.cos(z * 0.05) + 2.6 * Math.sin(x * 0.11 + z * 0.07) + 1.3 * Math.sin(z * 0.19 - x * 0.13);
  const r = Math.hypot(x, z);
  const coast = 1 - THREE.MathUtils.smoothstep(r, 96, 128);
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
    wall: at(0.31),
    ramp: at(0.565),
    boosts: [at(0.09), at(0.43), at(0.8)],
  };

  const random = mulberry32(7);
  const props = { trees: [], rocks: [] };
  for (let tries = 0; tries < 6000 && props.trees.length < 320; tries++) {
    const x = (random() - 0.5) * 230;
    const z = (random() - 0.5) * 230;
    const near = nearest(x, z, 4);
    if (near && near.distance < ROAD_HALF + 5) continue;
    const y = heightAt(x, z);
    if (y < WATER_LEVEL + 1.2) continue;
    props.trees.push({ x, y, z, scale: 0.8 + random() * 0.9, spin: random() * Math.PI * 2, tint: random(), nearRoad: !near || near.distance < 26 });
  }
  for (let tries = 0; tries < 3000 && props.rocks.length < 90; tries++) {
    const x = (random() - 0.5) * 250;
    const z = (random() - 0.5) * 250;
    const near = nearest(x, z, 4);
    if (near && near.distance < ROAD_HALF + 3) continue;
    const y = heightAt(x, z);
    if (y < WATER_LEVEL - 1) continue;
    props.rocks.push({ x, y, z, scale: 0.5 + random() * 1.6, spin: random() * Math.PI * 2 });
  }

  return { curve, samples, count, nearest, heightAt, heights, gates, features, props };
}

export function spawnPose(course, index = 6) {
  const s = course.samples[index % course.count];
  const yaw = Math.atan2(s.tangent.x, s.tangent.z);
  return { position: { x: s.p.x, y: s.p.y + 1.2, z: s.p.z }, rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw) };
}
