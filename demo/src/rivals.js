// Rival cars: the same Rapier vehicle as the player, driven by race.js's autopilot with their own corner
// speed (aggression) and lane. When the navmesh knows about a fallen brick ahead, a rival steers along the
// Recast path round it instead of the centre line, with extra smoothing because Recast paths hug edges.
import { autopilot, createRace, createStuckWatch } from "./race.js";
import { GRID, ROAD_HALF, spawnPose } from "./track.js";
import { createVehicle } from "./vehicle.js";

export const RIVALS = [
  { name: "Nova", color: 0xff4d6d, aggression: 1.06, lane: -1.4 },
  { name: "Bolt", color: 0x00bbf9, aggression: 1.0, lane: 1.4 },
  { name: "Juno", color: 0x9b5de5, aggression: 0.95, lane: 0 },
];

const LOOK_SAMPLES = 90; // plan a detour when a brick lies within 45 m
const PAST_SAMPLES = 24; // aim 12 m past it
const REPLAN = 0.2;
const DETOUR_TOP = 19;
const ROAD_EDGE = ROAD_HALF + 0.7;

export function createRivals(RAPIER, world, course, count = RIVALS.length) {
  const rivals = RIVALS.slice(0, count).map((style, i) => {
    const slot = GRID[i];
    const car = createVehicle(RAPIER, world, spawnPose(course, slot.index, slot.offset));
    const { race, update, respawnPose, reset, progress } = createRace(course, slot);
    return { ...style, slot, car, race, updateRace: update, respawnPose, reset, progress, stuck: createStuckWatch(), steer: 0, path: null, replan: 0, respawns: 0, detours: 0 };
  });

  function drive(r, nav, dt) {
    const p = r.car.body.translation();
    const along = r.car.speedAlong();
    r.replan -= dt;
    if (nav && r.replan <= 0) {
      r.replan = REPLAN;
      const brick = nav.obstacleCount ? nav.ahead(r.race.trackIndex, LOOK_SAMPLES) : null;
      const hadPath = !!r.path;
      r.path = null;
      const onRoad = (course.nearest(p.x, p.z, 2)?.distance ?? 99) < ROAD_EDGE;
      if (brick && onRoad) {
        const goal = course.samples[(brick.index + PAST_SAMPLES) % course.count];
        const lane = r.lane * 0.5;
        const to = { x: goal.p.x + goal.side.x * lane, y: goal.p.y + 0.07, z: goal.p.z + goal.side.z * lane };
        const path = nav.path({ x: p.x, y: p.y, z: p.z }, to);
        // A partial path means the bricks block the whole road: just drive through them.
        const end = path?.at(-1);
        r.path = end && Math.hypot(end.x - to.x, end.z - to.z) < 3 ? path : null;
        if (r.path && !hadPath) r.detours += 1;
      }
    }
    let target = null;
    if (r.path) {
      target = r.path.find((c) => Math.hypot(c.x - p.x, c.z - p.z) > 3.5) ?? null;
      if (!target) r.path = null;
    }
    const input = autopilot(course, r.race, p, r.car.forward, along, { aggression: r.aggression, lane: r.lane, target });
    if (target && along > DETOUR_TOP) input.forward = -1;
    r.steer += (input.steer - r.steer) * (1 - Math.exp(-dt * (target ? 6 : 14)));
    input.steer = r.steer;
    return input;
  }

  return {
    list: rivals,
    // Before world.step(): steering, throttle.
    beforeStep(nav, dt, hold = false) {
      for (const r of rivals) {
        r.input = hold || r.race.finished ? { forward: 0, steer: 0, drift: false } : drive(r, nav, dt);
        if (r.race.finished && !hold) r.input = { forward: r.car.speedAlong() > 6 ? -1 : 0, steer: 0, drift: false };
        r.car.update(r.input, dt);
      }
    },
    // After world.step(): checkpoints and getting unstuck. Returns the events per rival.
    afterStep(dt, running = true) {
      for (const r of rivals) {
        if (!running) continue;
        r.event = r.updateRace(r.car.body.translation(), dt);
        if (!r.race.finished && r.stuck(r.car, r.input, dt)) {
          r.car.place(r.respawnPose());
          r.respawns += 1;
          r.path = null;
          r.steer = 0;
        }
      }
    },
    restart() {
      for (const r of rivals) {
        r.reset();
        r.stuck.reset();
        r.car.place(spawnPose(course, r.slot.index, r.slot.offset));
        Object.assign(r, { steer: 0, path: null, replan: 0, respawns: 0, detours: 0, event: null });
      }
    },
  };
}
