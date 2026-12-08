import { GATES, ROAD_HALF, spawnPose } from "./track.js";

export const LAPS = 3;

export function createRace(course) {
  const race = { lap: 1, nextGate: 1, elapsed: 0, lapStart: 0, lastLap: 0, bestLap: 0, finished: false, checkpoint: 0, trackIndex: 6 };

  function update(position, dt) {
    if (race.finished) return null;
    race.elapsed += dt;
    const near = course.nearest(position.x, position.z, 2);
    if (near) race.trackIndex = near.index;
    const gate = course.gates[race.nextGate];
    const d = Math.hypot(position.x - gate.p.x, position.z - gate.p.z);
    if (d > ROAD_HALF + 4) return null;
    race.checkpoint = race.nextGate;
    if (race.nextGate === 0) {
      race.lastLap = race.elapsed - race.lapStart;
      race.bestLap = race.bestLap ? Math.min(race.bestLap, race.lastLap) : race.lastLap;
      race.lapStart = race.elapsed;
      if (race.lap === LAPS) {
        race.finished = true;
        return "finish";
      }
      race.lap += 1;
      race.nextGate = 1;
      return "lap";
    }
    race.nextGate = (race.nextGate + 1) % GATES;
    return "gate";
  }

  function respawnPose() {
    const index = race.checkpoint === 0 ? 6 : course.gates[race.checkpoint].index;
    return spawnPose(course, index);
  }

  return { race, update, respawnPose };
}

export function autopilot(course, race, position, forward, speed) {
  const look = Math.round((8 + speed * 0.55) / 0.5);
  const target = course.samples[(race.trackIndex + look) % course.count].p;
  const tx = target.x - position.x;
  const tz = target.z - position.z;
  const angle = Math.atan2(forward.x * tz - forward.z * tx, forward.x * tx + forward.z * tz);
  const ahead = course.samples[(race.trackIndex + look * 2) % course.count].tangent;
  const bend = Math.abs(Math.atan2(forward.x * ahead.z - forward.z * ahead.x, forward.x * ahead.x + forward.z * ahead.z));
  const limit = bend > 0.9 ? 15 : bend > 0.5 ? 20 : 30;
  return { steer: Math.max(-1, Math.min(1, -angle * 2.2)), forward: speed > limit ? -1 : 1, drift: false };
}

export function createStuckWatch() {
  let stuckFor = 0;
  return (car, input, dt) => {
    const q = car.body.rotation();
    const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    const slow = Math.abs(car.speedAlong()) < 1.2 && input.forward !== 0;
    stuckFor = upY < 0.3 || slow ? stuckFor + dt : 0;
    if (stuckFor > 2.5 || car.body.translation().y < -1.5) {
      stuckFor = 0;
      return true;
    }
    return false;
  };
}
