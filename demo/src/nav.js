// Recast navmesh of the road (+ curbs) with fallen bricks as temporary obstacles. Rivals ask it for a way
// round bricks lying on the road; the rest of the time they follow the centre line (race.js autopilot).
// Loaded lazily: the game runs without it until it is ready.
import { ROAD_HALF } from "./track.js";
import { BRICK, isBrickDown } from "./world.js";

// Recast does not pad box obstacles by the agent radius, so each brick grows by the car's half-width.
export const AGENT_RADIUS = 1.0;
const CURB = 0.7;
const CONFIG = {
  cs: 0.3,
  ch: 0.2,
  walkableRadius: Math.ceil(AGENT_RADIUS / 0.3),
  walkableHeight: Math.ceil(1.5 / 0.2),
  walkableClimb: Math.ceil(0.4 / 0.2),
  walkableSlopeAngle: 35,
  tileSize: 48,
  expectedLayersPerTile: 4,
  maxObstacles: 128,
};

export function roadRibbon(course, half = ROAD_HALF + CURB, lift = 0.07) {
  const { samples, count } = course;
  const positions = new Float32Array((count + 1) * 6);
  const indices = new Uint32Array(count * 6);
  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    positions.set([s.p.x - s.side.x * half, s.p.y + lift, s.p.z - s.side.z * half, s.p.x + s.side.x * half, s.p.y + lift, s.p.z + s.side.z * half], i * 6);
    if (i < count) {
      const a = i * 2;
      indices.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], i * 6);
    }
  }
  return { positions, indices };
}

const defaultWasm = async () => (await import("@recast-navigation/wasm/wasm")).default();

export async function createNav(course, { loadWasm = defaultWasm } = {}) {
  const [{ init, NavMeshQuery }, { generateTileCache }] = await Promise.all([import("recast-navigation"), import("recast-navigation/generators")]);
  const t0 = performance.now();
  await init(loadWasm);
  const wasmMs = performance.now() - t0;
  const { positions, indices } = roadRibbon(course);
  const t1 = performance.now();
  const built = generateTileCache(positions, indices, CONFIG);
  const buildMs = performance.now() - t1;
  if (!built.success) throw new Error(`navmesh failed: ${built.error}`);
  const { tileCache, navMesh } = built;
  const query = new NavMeshQuery(navMesh);
  const halfExtents = { x: 3, y: 4, z: 3 };
  const obstacles = new Map();

  const settle = () => {
    for (let n = 0; n < 50; n++) if (tileCache.update(navMesh).upToDate) break;
  };

  // Long axis of the brick projected on the ground; Detour boxes turn about Y like three's rotation.y.
  function footprint(body) {
    const q = body.rotation();
    const ax = { x: 1 - 2 * (q.y * q.y + q.z * q.z), z: 2 * (q.x * q.z - q.w * q.y) };
    const flat = Math.hypot(ax.x, ax.z);
    const yaw = Math.atan2(-ax.z, ax.x);
    const long = (BRICK[0] / 2) * flat + (BRICK[1] / 2) * (1 - flat);
    return { yaw, half: { x: long + AGENT_RADIUS, y: 0.8, z: BRICK[2] / 2 + AGENT_RADIUS } };
  }

  // Adds bricks that lie still on the road, drops the ones that moved away or were rebuilt into the wall.
  function syncBricks(bricks) {
    let changed = false;
    for (const brick of bricks) {
      const t = brick.body.translation();
      const v = brick.body.linvel();
      const near = course.nearest(t.x, t.z, 2);
      const onRoad = isBrickDown(brick) && near && near.distance < ROAD_HALF + CURB + 0.6 && t.y > course.samples[near.index].p.y - 1;
      const still = brick.body.isSleeping() || Math.hypot(v.x, v.y, v.z) < 0.4;
      const current = obstacles.get(brick);
      if (current && (!onRoad || Math.hypot(t.x - current.x, t.z - current.z) > 0.5)) {
        tileCache.removeObstacle(current.obstacle);
        obstacles.delete(brick);
        changed = true;
      }
      if (onRoad && still && !obstacles.has(brick)) {
        const { yaw, half } = footprint(brick.body);
        const { success, obstacle } = tileCache.addBoxObstacle({ x: t.x, y: t.y, z: t.z }, half, yaw);
        if (success) {
          obstacles.set(brick, { obstacle, x: t.x, z: t.z, index: near.index });
          changed = true;
        }
      }
    }
    if (changed) settle();
    return changed;
  }

  function clear() {
    for (const { obstacle } of obstacles.values()) tileCache.removeObstacle(obstacle);
    obstacles.clear();
    settle();
  }

  // Track indices of the obstacles, so a rival only plans a detour when one lies ahead of it.
  const ahead = (fromIndex, samples) => {
    for (const o of obstacles.values()) {
      const d = (o.index - fromIndex + course.count) % course.count;
      if (d > 0 && d < samples) return o;
    }
    return null;
  };

  function path(from, to) {
    const start = query.findClosestPoint(from, { halfExtents });
    const end = query.findClosestPoint(to, { halfExtents });
    if (!start.success || !end.success) return null;
    const result = query.computePath(start.point, end.point, { halfExtents });
    return result.success && result.path.length > 1 ? result.path : null;
  }

  return {
    wasmMs, buildMs, syncBricks, clear, ahead, path,
    get obstacleCount() {
      return obstacles.size;
    },
    destroy() {
      query.destroy();
      tileCache.destroy();
      navMesh.destroy();
    },
  };
}
