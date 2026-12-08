import * as THREE from "three";

export const WHEELS = [
  { x: 1.02, z: 1.1, front: true, node: "WheelFL" },
  { x: -1.02, z: 1.1, front: true, node: "WheelFR" },
  { x: 1.02, z: -1.1, front: false, node: "WheelRL" },
  { x: -1.02, z: -1.1, front: false, node: "WheelRR" },
];
export const WHEEL_RADIUS = 0.45;
const REST = 0.32;
const MASS = 900;
const TOP_SPEED = 38;
const ENGINE = 3200;
const BRAKE = 28;
const GRIP = 3;
const DRIFT_GRIP = 0.4;
const SLIP = 5;
const DRIFT_RATE = 2.1;
const STEER_RATE = 3.5;
const STEER_RETURN = 7;
const DRIFT_HOLD = 30;
const UPRIGHT = 40;
const ROLL_DAMP = 5;
const INERTIA = 1000;

export function createVehicle(RAPIER, world, pose) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pose.position.x, pose.position.y, pose.position.z)
      .setRotation(pose.rotation)
      .setCanSleep(false)
      .setLinearDamping(0.08)
      .setAngularDamping(0.6)
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(0.8, 0.25, 1.55, 0.15)
      .setTranslation(0, 0.2, 0)
      .setFriction(0.2)
      .setMassProperties(MASS, { x: 0, y: -0.45, z: 0 }, { x: 1200, y: 1150, z: 420 }, { x: 0, y: 0, z: 0, w: 1 }),
    body,
  );

  const controller = world.createVehicleController(body);
  controller.indexUpAxis = 1;
  controller.setIndexForwardAxis = 2;
  WHEELS.forEach((w, i) => {
    controller.addWheel({ x: w.x, y: 0, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, WHEEL_RADIUS);
    controller.setWheelSuspensionStiffness(i, 38);
    controller.setWheelSuspensionCompression(i, 4.4);
    controller.setWheelSuspensionRelaxation(i, 3.2);
    controller.setWheelMaxSuspensionTravel(i, 0.35);
    controller.setWheelMaxSuspensionForce(i, 60000);
    controller.setWheelFrictionSlip(i, SLIP);
    controller.setWheelSideFrictionStiffness(i, GRIP);
  });

  let steerInput = 0;
  const forward = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3();
  const righting = new THREE.Vector3();

  function stabilize(dt, wheelsDown) {
    const r = body.rotation();
    quat.set(r.x, r.y, r.z, r.w);
    up.set(0, 1, 0).applyQuaternion(quat);
    righting.set(-up.z, 0, up.x);
    const w = body.angvel();
    const spring = (wheelsDown ? UPRIGHT : UPRIGHT * 0.5) * dt;
    const damp = (wheelsDown ? ROLL_DAMP : ROLL_DAMP * 0.4) * dt;
    body.applyTorqueImpulse({
      x: (righting.x * spring - w.x * damp) * INERTIA,
      y: 0,
      z: (righting.z * spring - w.z * damp) * INERTIA,
    }, true);
  }

  function speedAlong() {
    const r = body.rotation();
    quat.set(r.x, r.y, r.z, r.w);
    forward.set(0, 0, 1).applyQuaternion(quat);
    const v = body.linvel();
    return v.x * forward.x + v.y * forward.y + v.z * forward.z;
  }

  function update(input, dt) {
    const along = speedAlong();
    const speed = Math.abs(along);
    const steerLimit = THREE.MathUtils.lerp(0.5, 0.17, Math.min(1, speed / TOP_SPEED));
    const target = THREE.MathUtils.clamp(input.steer, -1, 1);
    const rate = (Math.sign(target) !== Math.sign(steerInput) ? STEER_RETURN : STEER_RATE) * dt;
    steerInput += THREE.MathUtils.clamp(target - steerInput, -rate, rate);
    const steer = steerInput * steerLimit;
    const reversing = input.forward < 0 && along < 1.5;
    const braking = input.forward < 0 && along > 1.5;
    const throttle = braking ? 0 : input.forward;
    const underTop = throttle > 0 ? along < TOP_SPEED : along > -TOP_SPEED / 3;
    const drifting = input.drift && speed > 6;
    const force = underTop ? throttle * ENGINE * (reversing ? 0.6 : 1) : 0;
    WHEELS.forEach((w, i) => {
      controller.setWheelSteering(i, w.front ? steer : 0);
      controller.setWheelEngineForce(i, force);
      const handbrake = drifting && !w.front;
      controller.setWheelBrake(i, braking ? BRAKE : handbrake ? 0 : throttle ? 0 : 1.2);
      controller.setWheelSideFrictionStiffness(i, handbrake ? DRIFT_GRIP : GRIP);
    });
    controller.updateVehicle(dt);
    const down = grounded() > 0;
    if (drifting && down) {
      const yawError = steerInput * DRIFT_RATE - body.angvel().y;
      body.applyTorqueImpulse({ x: 0, y: yawError * DRIFT_HOLD * INERTIA * dt, z: 0 }, true);
    }
    stabilize(dt, down);
    return along;
  }

  function grounded() {
    let n = 0;
    for (let i = 0; i < WHEELS.length; i++) if (controller.wheelIsInContact(i)) n++;
    return n;
  }

  function place(next) {
    body.setTranslation(next.position, true);
    body.setRotation(next.rotation, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    steerInput = 0;
  }

  return { body, controller, update, grounded, place, speedAlong, forward };
}
