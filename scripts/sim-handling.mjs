import RAPIER from "@dimforge/rapier3d-compat";
import { createVehicle } from "../demo/src/vehicle.js";
await RAPIER.init();
function run(script) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(2000, 0.5, 2000).setTranslation(0, -0.5, 0));
  const car = createVehicle(RAPIER, world, { position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  const out = {};
  for (let i = 0; i < script.frames; i++) {
    const t = i / 60;
    car.update(script.input(t), 1 / 60);
    world.step();
    script.sample?.(t, car, out);
  }
  return out;
}
const accel = run({ frames: 600, input: () => ({ forward: 1, steer: 0, drift: false }), sample: (t, car, o) => { const v = car.speedAlong(); if (!o.t60 && v * 3.6 >= 60) o.t60 = t.toFixed(2); if (!o.t100 && v * 3.6 >= 100) o.t100 = t.toFixed(2); o.top = Math.round(v * 3.6); } });
function corner(drift) {
  return run({ frames: 480, input: (t) => ({ forward: 1, steer: t > 4 ? 1 : 0, drift: drift && t > 4 && t < 5.5 }), sample: (t, car, o) => {
    if (t < 4) return;
    const w = car.body.angvel(); const v = car.body.linvel(); const f = car.forward; const speed = Math.hypot(v.x, v.z);
    const slip = speed > 2 ? Math.acos(Math.min(1, Math.abs(v.x * f.x + v.z * f.z) / speed)) * 57.3 : 0;
    o.maxYaw = Math.max(o.maxYaw ?? 0, Math.abs(w.y) * 57.3 | 0); o.maxSlip = Math.max(o.maxSlip ?? 0, slip | 0); o.kmhEnd = Math.round(speed * 3.6);
  } });
}
const turn = corner(false);
const drift = corner(true);
console.log(JSON.stringify({ accel, turn, drift }));
const failures = [
  accel.top < 125 && "top speed should pass 125 km/h",
  !(accel.t100 < 3) && "0-100 km/h should take under 3 s",
  (turn.maxYaw < 50 || turn.maxYaw > 75) && "full steer at top speed should turn between 50 and 75 deg/s",
  drift.maxYaw < turn.maxYaw * 1.6 && "the drift should turn much tighter than plain steering",
  drift.maxSlip < 12 && "the drift should slide the tail at least 12 deg",
  drift.maxSlip > 45 && "the drift should not spin the car",
].filter(Boolean);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
