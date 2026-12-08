import RAPIER from "@dimforge/rapier3d-compat";
import { buildCourse, spawnPose } from "../demo/src/track.js";
import { createVehicle } from "../demo/src/vehicle.js";
import { autopilot, createRace, createStuckWatch } from "../demo/src/race.js";
import { applyBoosts, buildPhysics } from "../demo/src/world.js";

await RAPIER.init();
const course = buildCourse();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const physics = buildPhysics(RAPIER, world, course);
const car = createVehicle(RAPIER, world, spawnPose(course));
const { race, update, respawnPose } = createRace(course);
const stuck = createStuckWatch();
const dt = 1 / 60;
let flips = 0, tilted = false, maxTilt = 0;
let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let steer = 0;
for (let i = 0; i < 90 * 60; i++) {
  const p = car.body.translation();
  const along = car.speedAlong();
  const ai = autopilot(course, race, p, car.forward, along);
  if (i % 50 === 0) steer = rnd() < 0.5 ? -1 : 1;
  const wild = Math.floor(i / 300) % 2 === 1;
  const input = wild ? { forward: 1, steer, drift: rnd() < 0.3 } : { ...ai, forward: 1 };
  car.update(input, dt);
  applyBoosts(physics.boosts, car, dt);
  world.step();
  update(car.body.translation(), dt);
  const q = car.body.rotation();
  const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
  maxTilt = Math.max(maxTilt, Math.acos(Math.max(-1, Math.min(1, upY))) * 57.3);
  if (upY < 0.5 && !tilted) { flips++; tilted = true; }
  if (upY > 0.9) tilted = false;
  if (stuck(car, input, dt)) car.place(respawnPose());
}
console.log(JSON.stringify({ flips, maxTilt: Math.round(maxTilt) }));
if (flips > 1) {
  console.error("the car should stay on its wheels through reckless zig-zags");
  process.exit(1);
}
