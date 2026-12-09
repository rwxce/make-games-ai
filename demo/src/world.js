import * as THREE from "three";
import { ROAD_HALF, TERRAIN } from "./track.js";

export const BRICK = [1.2, 0.6, 0.6];
export const WALL = { cols: 9, rows: 3 };
export const RAMP = { length: 8, height: 1.4, width: 6 };

const yawOf = (tangent) => Math.atan2(tangent.x, tangent.z);
const yawQuat = (yaw) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

export function buildPhysics(RAPIER, world, course) {
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(TERRAIN.cells, TERRAIN.cells, course.heights, { x: TERRAIN.size, y: 1, z: TERRAIN.size }).setFriction(0.9),
  );

  const { wall, ramp } = course.features;
  const rampYaw = yawOf(ramp.tangent);
  const rampQuat = yawQuat(rampYaw);
  const { length: L, height: H, width: W } = RAMP;
  const wedge = new Float32Array([
    -W / 2, 0, -L / 2, W / 2, 0, -L / 2, -W / 2, 0, L / 2, W / 2, 0, L / 2, -W / 2, H, L / 2, W / 2, H, L / 2,
  ]);
  world.createCollider(
    RAPIER.ColliderDesc.convexHull(wedge).setTranslation(ramp.p.x, ramp.p.y - 0.05, ramp.p.z).setRotation(rampQuat).setFriction(0.9),
  );

  const [bw, bh, bd] = BRICK;
  const wallQuat = yawQuat(yawOf(wall.tangent));
  const bricks = [];
  for (let row = 0; row < WALL.rows; row++) {
    for (let col = 0; col < WALL.cols - (row % 2); col++) {
      const offset = (col - (WALL.cols - 1) / 2) * bw + (row % 2 ? bw / 2 : 0);
      const home = new THREE.Vector3(wall.p.x + wall.side.x * offset, wall.p.y + bh / 2 + row * bh + 0.02, wall.p.z + wall.side.z * offset);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(home.x, home.y, home.z).setRotation(wallQuat).setCanSleep(true));
      world.createCollider(RAPIER.ColliderDesc.cuboid(bw / 2, bh / 2, bd / 2).setDensity(18).setFriction(0.8), body);
      body.sleep();
      bricks.push({ body, home, tint: (row * 3 + col) % 5 });
    }
  }

  for (const tree of course.props.trees) {
    if (!tree.nearRoad) continue;
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.5 * tree.scale, 0.35 * tree.scale).setTranslation(tree.x, tree.y + 1.5 * tree.scale, tree.z));
  }

  const boosts = course.features.boosts.map((s) => ({ p: s.p, tangent: s.tangent, cooldown: 0 }));
  return { bricks, boosts, rampQuat, wallQuat };
}

export function isBrickDown({ body, home }) {
  const t = body.translation();
  const q = body.rotation();
  const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
  return upY < 0.8 || Math.hypot(t.x - home.x, t.y - home.y, t.z - home.z) > 0.6;
}

export function applyBoosts(boosts, car, dt) {
  const p = car.body.translation();
  let hit = false;
  for (const b of boosts) {
    b.cooldown = Math.max(0, b.cooldown - dt);
    const dx = p.x - b.p.x;
    const dz = p.z - b.p.z;
    const along = dx * b.tangent.x + dz * b.tangent.z;
    const across = Math.abs(dx * b.tangent.z - dz * b.tangent.x);
    if (b.cooldown === 0 && Math.abs(along) < 2 && across < ROAD_HALF * 0.55 && Math.abs(p.y - b.p.y) < 2) {
      const push = car.body.mass() * 7;
      car.body.applyImpulse({ x: b.tangent.x * push, y: 0, z: b.tangent.z * push }, true);
      b.cooldown = 1.5;
      hit = true;
    }
  }
  return hit;
}

export function rebuildWall(bricks, wallQuat) {
  for (const { body, home } of bricks) {
    body.setTranslation(home, false);
    body.setRotation(wallQuat, false);
    body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    body.sleep();
  }
}

// Rebuilding the wall drops bricks back in place; wait until no car is close enough to be hit by one.
export function wallIsClear(physics, course, cars, radius = 14) {
  const { p } = course.features.wall;
  return cars.every((car) => {
    const t = car.body.translation();
    return Math.hypot(t.x - p.x, t.z - p.z) > radius;
  });
}
