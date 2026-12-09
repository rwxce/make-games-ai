import { GATES, GRID, PLAYER_SLOT, ROAD_HALF, spawnPose } from "./track.js";

export const LAPS = 3;
export const COUNTDOWN = 5; // 5-4-3-2-1: time to find the pedals on a phone
const GATE_WINDOW = 40; // samples (20 m) past a gate line

export function createRace(course, slot = GRID[PLAYER_SLOT]) {
  const race = {
    lap: 1, nextGate: 1, elapsed: 0, lapStart: 0, lastLap: 0, bestLap: 0, finished: false, finishTime: 0,
    checkpoint: 0, trackIndex: slot.index, splits: [], bestSplits: [], lastSplit: null,
  };

  function reset() {
    Object.assign(race, {
      lap: 1, nextGate: 1, elapsed: 0, lapStart: 0, lastLap: 0, finished: false, finishTime: 0,
      checkpoint: 0, trackIndex: slot.index, splits: [], lastSplit: null,
    });
  }

  function split(gate) {
    const time = race.elapsed - race.lapStart;
    const index = gate === 0 ? GATES - 1 : gate - 1;
    race.splits[index] = time;
    const ref = race.bestSplits[index];
    race.lastSplit = { gate, time, delta: ref ? time - ref : null, at: race.elapsed };
  }

  function update(position, dt) {
    if (race.finished) return null;
    race.elapsed += dt;
    const near = course.nearest(position.x, position.z, 2);
    if (near) race.trackIndex = near.index;
    const gate = course.gates[race.nextGate];
    const d = Math.hypot(position.x - gate.p.x, position.z - gate.p.z);
    // Through the gate, or just past its line while still near the road (a car knocked wide still counts).
    const past = near && near.distance < ROAD_HALF + 6 && (near.index - gate.index + course.count) % course.count < GATE_WINDOW;
    if (d > ROAD_HALF + 4 && !past) return null;
    race.checkpoint = race.nextGate;
    split(race.nextGate);
    if (race.nextGate === 0) {
      race.lastLap = race.elapsed - race.lapStart;
      if (!race.bestLap || race.lastLap < race.bestLap) {
        race.bestLap = race.lastLap;
        race.bestSplits = [...race.splits];
      }
      race.lapStart = race.elapsed;
      race.splits = [];
      if (race.lap === LAPS) {
        race.finished = true;
        race.finishTime = race.elapsed;
        return "finish";
      }
      race.lap += 1;
      race.nextGate = 1;
      return "lap";
    }
    race.nextGate = (race.nextGate + 1) % GATES;
    return "gate";
  }

  // Distance raced in track samples, for the running order.
  function progress() {
    let index = race.trackIndex;
    const { count } = course;
    if (race.nextGate === 1 && index > count * 0.75) index -= count;
    if (race.nextGate === 0 && index < count * 0.25) index += count;
    return (race.lap - 1 + (race.finished ? 1 : 0)) * count + index + (race.finished ? 1e6 - race.finishTime : 0);
  }

  function respawnPose() {
    if (race.checkpoint === 0) return spawnPose(course, slot.index, slot.offset);
    return spawnPose(course, course.gates[race.checkpoint].index, 0);
  }

  return { race, update, respawnPose, reset, progress };
}

const LIMITS = [15, 20, 30];

// Follows the centre line (plus a lane offset). `target` overrides the point to aim at (rivals use it to go
// round fallen bricks); `aggression` scales the corner speeds.
export function autopilot(course, race, position, forward, speed, { aggression = 1, lane = 0, target = null } = {}) {
  const look = Math.round((8 + speed * 0.55) / 0.5);
  const aim = course.samples[(race.trackIndex + look) % course.count];
  const ahead = course.samples[(race.trackIndex + look * 2) % course.count].tangent;
  const bend = Math.abs(Math.atan2(forward.x * ahead.z - forward.z * ahead.x, forward.x * ahead.x + forward.z * ahead.z));
  // Lanes only on the straights: in a bend everyone takes the centre line.
  const offset = lane * Math.max(0, 1 - bend * 2.5);
  const tx = (target ? target.x : aim.p.x + aim.side.x * offset) - position.x;
  const tz = (target ? target.z : aim.p.z + aim.side.z * offset) - position.z;
  const angle = Math.atan2(forward.x * tz - forward.z * tx, forward.x * tx + forward.z * tz);
  // Aggression is mostly straight-line speed; corner speeds barely change, or rivals fly off the road.
  const limit = bend > 0.9 ? LIMITS[0] * Math.min(aggression, 1.03) : bend > 0.5 ? LIMITS[1] * Math.min(aggression, 1.03) : LIMITS[2] * aggression;
  return { steer: Math.max(-1, Math.min(1, -angle * 2.2)), forward: speed > limit ? -1 : 1, drift: false };
}

export function createStuckWatch() {
  let stuckFor = 0;
  const watch = (car, input, dt) => {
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
  watch.reset = () => (stuckFor = 0);
  return watch;
}
