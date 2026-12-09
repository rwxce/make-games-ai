import RAPIER from "@dimforge/rapier3d-compat";
import { buildCourse, spawnPose } from "../demo/src/track.js";
import { createVehicle } from "../demo/src/vehicle.js";
import { autopilot, createRace, createStuckWatch } from "../demo/src/race.js";
import { applyBoosts, buildPhysics, isBrickDown, rebuildWall } from "../demo/src/world.js";

await RAPIER.init();
const t0 = performance.now();
const course = buildCourse();
const built = performance.now() - t0;
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const physics = buildPhysics(RAPIER, world, course);
const car = createVehicle(RAPIER, world, spawnPose(course));
const { race, update, respawnPose } = createRace(course);
const stuck = createStuckWatch();
let respawns = 0;
const dt = 1 / 60;
const seconds = Number(process.argv[2] ?? 200);
const log = [];
let maxSpeed = 0;
let maxY = 0;
for (let i = 0; i < seconds * 60; i++) {
  const p = car.body.translation();
  const along = car.speedAlong();
  maxSpeed = Math.max(maxSpeed, along);
  const input = autopilot(course, race, p, car.forward, along);
  car.update(input, dt);
  if (applyBoosts(physics.boosts, car, dt)) log.push(`${race.elapsed.toFixed(1)}s boost`);
  world.step();
  if (p.y > maxY) maxY = p.y;
  const event = update(car.body.translation(), dt);
  if (stuck(car, input, dt)) { car.place(respawnPose()); respawns++; log.push(`${race.elapsed.toFixed(1)}s RESPAWN at gate ${race.checkpoint}`); }
  if (event === "lap") rebuildWall(physics.bricks, physics.wallQuat);
  if (event) log.push(`${race.elapsed.toFixed(1)}s ${event} gate=${race.checkpoint} lap=${race.lap}`);
  if (event === "finish") break;
  if (i % 600 === 0) log.push(`  t=${(i / 60).toFixed(0)} pos=${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} v=${along.toFixed(1)} wheels=${car.grounded()} idx=${race.trackIndex}`);
}
console.log(`course built in ${built.toFixed(0)} ms, samples=${course.count}, trees=${course.props.trees.length}`);
console.log(log.join("\n"));
console.log(`bricks down ${physics.bricks.filter(isBrickDown).length}/${physics.bricks.length}, max y ${maxY.toFixed(1)}`);
console.log(`respawns ${respawns}`);
console.log(`max speed ${maxSpeed.toFixed(1)} m/s, best lap ${race.bestLap.toFixed(1)} s, finished=${race.finished}`);
if (!race.finished || respawns > 2) {
  console.error("the autopilot should finish three laps with at most two respawns");
  process.exit(1);
}
