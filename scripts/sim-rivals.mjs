// Three laps with the player on autopilot and three rivals, Recast avoiding fallen bricks.
// `node scripts/sim-rivals.mjs --no-nav` runs the same race without the navmesh, for comparison.
import { readFileSync } from "node:fs";
import RAPIER from "@dimforge/rapier3d-compat";
import { createNav } from "../demo/src/nav.js";
import { autopilot, createRace, createStuckWatch } from "../demo/src/race.js";
import { createRivals } from "../demo/src/rivals.js";
import { buildCourse, GRID, spawnPose } from "../demo/src/track.js";
import { createVehicle } from "../demo/src/vehicle.js";
import { applyBoosts, buildPhysics, isBrickDown, rebuildWall, wallIsClear } from "../demo/src/world.js";

const useNav = !process.argv.includes("--no-nav");
await RAPIER.init();
const course = buildCourse();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const physics = buildPhysics(RAPIER, world, course);
const slot = GRID[3];
const car = createVehicle(RAPIER, world, spawnPose(course, slot.index, slot.offset));
const player = createRace(course, slot);
const stuck = createStuckWatch();
const rivals = createRivals(RAPIER, world, course);
const wasmBinary = readFileSync(new URL("../node_modules/@recast-navigation/wasm/dist/recast-navigation.wasm.wasm", import.meta.url));
const nav = useNav ? await createNav(course, { loadWasm: async () => (await import("@recast-navigation/wasm/wasm")).default({ wasmBinary }) }) : null;
if (nav) console.log(`navmesh: wasm ${nav.wasmMs.toFixed(0)} ms, road-only tile cache ${nav.buildMs.toFixed(0)} ms`);

const dt = 1 / 60;
const cars = () => [car, ...rivals.list.map((r) => r.car)];
let pendingRebuild = false;
let hits = 0;
let maxObstacles = 0;
const lastHit = new Map();
const log = [];
for (let i = 0; i < 260 * 60; i++) {
  const t = i * dt;
  const p = car.body.translation();
  const input = player.race.finished ? { forward: 0, steer: 0, drift: false } : autopilot(course, player.race, p, car.forward, car.speedAlong());
  car.update(input, dt);
  applyBoosts(physics.boosts, car, dt);
  rivals.beforeStep(nav, dt);
  for (const r of rivals.list) applyBoosts(r.boosts ?? (r.boosts = physics.boosts.map((b) => ({ ...b, cooldown: 0 }))), r.car, dt);
  world.step();
  const event = player.update(car.body.translation(), dt);
  if (event === "lap") pendingRebuild = true;
  if (pendingRebuild && wallIsClear(physics, course, cars())) {
    rebuildWall(physics.bricks, physics.wallQuat);
    nav?.clear();
    pendingRebuild = false;
  }
  if (!player.race.finished && stuck(car, input, dt)) car.place(player.respawnPose());
  rivals.afterStep(dt);
  if (nav && i % 15 === 0) {
    nav.syncBricks(physics.bricks);
    maxObstacles = Math.max(maxObstacles, nav.obstacleCount);
  }
  // A rival running into a brick that was already lying on the road.
  for (const [k, r] of rivals.list.entries()) {
    const c = r.car.body.translation();
    const f = r.car.forward;
    for (const [b, brick] of physics.bricks.entries()) {
      if (!isBrickDown(brick) || !brick.wasResting) continue;
      const bt = brick.body.translation();
      const dx = bt.x - c.x, dz = bt.z - c.z;
      const lz = dx * f.x + dz * f.z, lx = dx * f.z - dz * f.x;
      const key = `${k}:${b}`;
      if (Math.abs(lx) < 1.4 && Math.abs(lz) < 2.1 && Math.abs(bt.y - c.y) < 1.5 && t - (lastHit.get(key) ?? -9) > 3) {
        hits++;
        lastHit.set(key, t);
      }
    }
    if (process.env.DEBUG && i % 60 === 0 && Math.abs(r.car.speedAlong()) < 5 && !r.race.finished && t > 6) log.push(`${t.toFixed(1)}s ${r.name} SLOW idx=${r.race.trackIndex} next=${r.race.nextGate} path=${r.path ? r.path.length : 0} off=${(course.nearest(c.x, c.z, 3)?.distance ?? 99).toFixed(1)} v=${r.car.speedAlong().toFixed(1)} steer=${r.steer.toFixed(2)} wheels=${r.car.grounded()}`);
    if (r.event === "lap" || r.event === "finish") log.push(`${t.toFixed(1)}s ${r.name} ${r.event} lap=${r.race.lap} respawns=${r.respawns} detours=${r.detours}`);
  }
  for (const brick of physics.bricks) {
    const v = brick.body.linvel();
    brick.wasResting = isBrickDown(brick) && (brick.body.isSleeping() || Math.hypot(v.x, v.y, v.z) < 0.4);
  }
  if (event === "lap" || event === "finish") log.push(`${t.toFixed(1)}s player ${event}`);
  if (player.race.finished && rivals.list.every((r) => r.race.finished)) break;
}
const order = [{ name: "player", progress: player.progress() }, ...rivals.list.map((r) => ({ name: r.name, progress: r.progress() }))]
  .sort((a, b) => b.progress - a.progress).map((x) => x.name);
console.log(log.join("\n"));
const summary = {
  nav: useNav,
  finished: rivals.list.map((r) => `${r.name}:${r.race.finished ? r.race.finishTime.toFixed(1) + "s" : "no"}`),
  respawns: rivals.list.map((r) => r.respawns),
  detours: rivals.list.map((r) => r.detours),
  hitsOnFallenBricks: hits,
  maxObstacles,
  order,
  player: player.race.finished ? player.race.finishTime.toFixed(1) : "no",
};
console.log(JSON.stringify(summary));
// Controlled check: three bricks lying across one rival's line on the sea-front straight.
async function scenario(withNav) {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const ph = buildPhysics(RAPIER, w, course);
  const solo = createRivals(RAPIER, w, course, 1);
  const r = solo.list[0];
  r.car.place(spawnPose(course, 1900, 0));
  r.race.trackIndex = 1900;
  r.race.nextGate = 0;
  const spots = [[2120, 0], [2150, 1.6], [2180, -1.4]];
  const used = ph.bricks.slice(0, spots.length);
  used.forEach((b, k) => {
    const s = course.samples[spots[k][0]];
    const x = s.p.x + s.side.x * spots[k][1], z = s.p.z + s.side.z * spots[k][1];
    b.body.setTranslation({ x, y: s.p.y + 0.4, z }, true);
    b.home = { x, y: s.p.y + 30, z }; // counts as "down" (far from its wall slot)
  });
  for (let i = 0; i < 120; i++) w.step();
  const rest = used.map((b) => ({ ...b.body.translation() }));
  const n = withNav ? nav : null;
  n?.clear();
  n?.syncBricks(used);
  const obstacles = n?.obstacleCount ?? 0;
  for (let i = 0; i < 12 * 60; i++) {
    solo.beforeStep(n, dt);
    w.step();
    solo.afterStep(dt);
  }
  n?.clear();
  const moved = used.filter((b, k) => { const t = b.body.translation(); return Math.hypot(t.x - rest[k].x, t.z - rest[k].z) > 0.25; }).length;
  return { withNav, obstacles, bricksHit: moved, detours: r.detours, respawns: r.respawns, passed: r.race.trackIndex > 2200 || r.race.trackIndex < 400 };
}
const avoid = nav ? [await scenario(true), await scenario(false)] : [];
if (avoid.length) console.log("bricks on the straight:", JSON.stringify(avoid));

const failures = [
  avoid.length && !(avoid[0].bricksHit < avoid[1].bricksHit || (avoid[0].bricksHit === 0 && avoid[1].bricksHit === 0)) && "with the navmesh the rival should hit fewer lying bricks than without",
  avoid.length && avoid[0].bricksHit > 0 && "with the navmesh the rival should not touch the bricks lying on the straight",
  avoid.length && !avoid[0].passed && "the rival should get past the bricks",
  rivals.list.some((r) => !r.race.finished) && "every rival should finish three laps",
  rivals.list.some((r) => r.respawns > 2) && "a rival needed more than two respawns (stuck)",
  useNav && rivals.list.every((r) => r.detours === 0) && "no rival ever planned a detour round a fallen brick",
].filter(Boolean);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
