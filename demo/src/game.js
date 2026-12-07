import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, VignetteEffect } from "postprocessing";

const ROUND_SECONDS = 45;
const WALL = { cols: 10, rows: 8, brick: [1.2, 0.6, 0.6] };
const ARENA = 60;
const TOP_SPEED = 20;
const ACCEL = 18;

const palettes = {
  greybox: {
    sky: 0x9a9a9a, ground: 0x7d7d7d, car: 0xb5b5b5, cabin: 0xcccccc, wheel: 0x555555,
    bricks: [0xbdbdbd], ramp: 0xa8a8a8, emissive: 0x000000,
  },
  art: {
    sky: 0x1b1033, ground: 0x2b1b4f, car: 0xff5a1f, cabin: 0xfff6ec, wheel: 0x1e0f08,
    bricks: [0xffc53d, 0xff7a45, 0xff4d6d, 0x9b5de5, 0x00bbf9], ramp: 0x3d2a6b, emissive: 0xff5a1f,
  },
};

function material(color, mode, glow = 0) {
  if (mode === "greybox") return new THREE.MeshLambertMaterial({ color });
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.45, metalness: 0.05,
    emissive: glow ? color : 0x000000, emissiveIntensity: glow,
  });
}

export async function createGame(canvas, options = {}) {
  await RAPIER.init();
  const mode = { current: options.mode ?? "art" };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
  scene.add(hemi, sun);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ intensity: 1.4, luminanceThreshold: 0.55, mipmapBlur: true });
  const effects = new EffectPass(camera, bloom, new VignetteEffect({ darkness: 0.55 }));
  composer.addPass(effects);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const links = [];
  const bricks = [];

  const ground = new THREE.Mesh(new THREE.BoxGeometry(ARENA, 1, ARENA));
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);
  world.createCollider(RAPIER.ColliderDesc.cuboid(ARENA / 2, 0.5, ARENA / 2).setTranslation(0, -0.5, 0).setFriction(1));

  const ramp = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 7));
  ramp.position.set(0, 0.55, -6);
  ramp.rotation.x = 0.22;
  ramp.castShadow = ramp.receiveShadow = true;
  scene.add(ramp);
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(3, 0.2, 3.5)
      .setTranslation(0, 0.55, -6)
      .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, 0))),
  );

  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 3.4));
  body.position.y = 0.1;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.6));
  cabin.position.set(0, 0.75, 0.2);
  const studs = [-0.35, 0.35].map((x) => {
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12));
    stud.position.set(x, 1.12, 0.2);
    return stud;
  });
  const wheels = [[-1.05, -0.25, 1.1], [1.05, -0.25, 1.1], [-1.05, -0.25, -1.1], [1.05, -0.25, -1.1]].map((p) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(...p);
    return wheel;
  });
  const greyCar = [body, cabin, ...studs, ...wheels];
  for (const m of greyCar) {
    m.castShadow = true;
    car.add(m);
  }
  const artCar = new THREE.Group();
  car.add(artCar);
  scene.add(car);
  new GLTFLoader()
    .loadAsync(options.carModel ?? "./models/brick-car.glb")
    .then((gltf) => {
      gltf.scene.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      artCar.add(gltf.scene);
      state.artCar = true;
      applyMode(mode.current);
    })
    .catch((error) => console.warn("brick-car.glb did not load; keeping the grey-box car", error));
  const carBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 14).setLinearDamping(0.6).setAngularDamping(4).setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(0.85, 0.4, 1.55, 0.2).setDensity(6).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
    carBody,
  );
  carBody.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), true);
  links.push({ mesh: car, body: carBody });

  const brickGeometry = new THREE.BoxGeometry(...WALL.brick);
  const [bw, bh, bd] = WALL.brick;
  for (let row = 0; row < WALL.rows; row++) {
    for (let col = 0; col < WALL.cols - (row % 2); col++) {
      const x = (col - (WALL.cols - 1) / 2) * bw + (row % 2 ? bw / 2 : 0);
      const y = bh / 2 + row * bh;
      for (const z of [-16, -17.2]) {
        const mesh = new THREE.Mesh(brickGeometry);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.tint = (row + col) % 5;
        scene.add(mesh);
        const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCanSleep(true));
        world.createCollider(RAPIER.ColliderDesc.cuboid(bw / 2, bh / 2, bd / 2).setDensity(0.6).setFriction(0.7), rb);
        rb.sleep();
        const brick = { mesh, body: rb, home: { x, y, z } };
        bricks.push(brick);
        links.push(brick);
      }
    }
  }

  function applyMode(next) {
    mode.current = next;
    const p = palettes[next];
    scene.background = new THREE.Color(p.sky);
    scene.fog = next === "art" ? new THREE.Fog(p.sky, 40, 110) : null;
    ground.material = material(p.ground, next);
    ramp.material = material(p.ramp, next);
    body.material = material(p.car, next, next === "art" ? 0.35 : 0);
    cabin.material = material(p.cabin, next);
    for (const s of studs) s.material = material(p.cabin, next);
    for (const w of wheels) w.material = material(p.wheel, next);
    const brickMats = p.bricks.map((c) => material(c, next, next === "art" ? 0.12 : 0));
    for (const b of bricks) b.mesh.material = brickMats[b.mesh.userData.tint % brickMats.length];
    const showArtCar = next === "art" && artCar.children.length > 0;
    artCar.visible = showArtCar;
    for (const m of greyCar) m.visible = !showArtCar;
    hemi.intensity = next === "art" ? 0.7 : 1.1;
    effects.enabled = next === "art";
  }
  applyMode(mode.current);

  const input = { forward: 0, steer: 0 };
  const keys = new Set();
  const keyInput = () => {
    input.forward = (keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0) - (keys.has("ArrowDown") || keys.has("KeyS") ? 1 : 0);
    input.steer = (keys.has("ArrowLeft") || keys.has("KeyA") ? 1 : 0) - (keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0);
  };
  const onKey = (e) => {
    if (!/^(Arrow|Key[WASD])/.test(e.code)) return;
    e.preventDefault();
    if (e.type === "keydown") keys.add(e.code);
    else keys.delete(e.code);
    keyInput();
  };
  if (options.keyboard !== false) {
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
  }

  const state = { ready: true, score: 0, bricksDown: 0, total: bricks.length, timeLeft: ROUND_SECONDS, over: false, speed: 0, mode: mode.current, artCar: false };
  const listeners = new Set();
  const forward = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const camTarget = new THREE.Vector3();
  const downRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  function drive(dt) {
    const r = carBody.rotation();
    quat.set(r.x, r.y, r.z, r.w);
    forward.set(0, 0, 1).applyQuaternion(quat);
    forward.y = 0;
    forward.normalize();
    const v = carBody.linvel();
    const speed = Math.hypot(v.x, v.z);
    const p = carBody.translation();
    downRay.origin = { x: p.x, y: p.y, z: p.z };
    const grounded = world.castRay(downRay, 1.1, true, undefined, undefined, undefined, carBody) !== null;
    const along0 = v.x * forward.x + v.z * forward.z;
    const underTop = input.forward > 0 ? along0 < TOP_SPEED : along0 > -TOP_SPEED / 2;
    if (grounded && input.forward && underTop) {
      const push = ACCEL * input.forward * dt * carBody.mass();
      carBody.applyImpulse({ x: forward.x * push, y: 0, z: forward.z * push }, true);
    }
    const along = v.x * forward.x + v.z * forward.z;
    const turn = input.steer * Math.min(1, speed / 4) * Math.sign(along || 1) * 2.4;
    const w = carBody.angvel();
    carBody.setAngvel({ x: w.x, y: grounded ? turn : w.y, z: w.z }, true);
    if (grounded) {
      const side = new THREE.Vector3(forward.z, 0, -forward.x);
      const slip = v.x * side.x + v.z * side.z;
      carBody.applyImpulse({ x: -side.x * slip * carBody.mass() * 0.08, y: 0, z: -side.z * slip * carBody.mass() * 0.08 }, true);
    }
    state.speed = speed;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 70 : 55;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let last = performance.now();
  let raf = 0;
  let running = true;
  const fixed = 1 / 60;
  let acc = 0;

  function step(now) {
    raf = requestAnimationFrame(step);
    if (!running) return;
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= fixed) {
      if (!state.over) {
        drive(fixed);
        world.step();
        state.timeLeft = Math.max(0, state.timeLeft - fixed);
        if (state.timeLeft === 0) state.over = true;
      }
      acc -= fixed;
    }
    for (const { mesh, body: rb } of links) {
      const t = rb.translation();
      const q = rb.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    const t = carBody.translation();
    if (t.y < -10) resetCar();
    camTarget.set(t.x - forward.x * 9, t.y + 5, t.z - forward.z * 9);
    camera.position.lerp(camTarget, 0.08);
    camera.lookAt(t.x + forward.x * 4, t.y + 0.5, t.z + forward.z * 4);
    state.bricksDown = bricks.filter(isDown).length;
    state.score = state.bricksDown * 10;
    state.mode = mode.current;
    for (const fn of listeners) fn(state);
    if (mode.current === "art") composer.render();
    else renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(step);

  function isDown({ body: rb, home }) {
    const t = rb.translation();
    const q = rb.rotation();
    const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    return upY < 0.8 || Math.hypot(t.x - home.x, t.y - home.y, t.z - home.z) > 0.6;
  }

  function resetCar() {
    carBody.setTranslation({ x: 0, y: 1, z: 14 }, true);
    carBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    carBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    carBody.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), true);
  }

  const io = new IntersectionObserver(([entry]) => {
    running = entry.isIntersecting && !document.hidden;
    last = performance.now();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", () => {
    running = !document.hidden;
    last = performance.now();
  });

  return {
    state,
    setInput(next) {
      Object.assign(input, next);
    },
    setMode(next) {
      applyMode(next);
      state.mode = next;
    },
    restart: () => location.reload(),
    resetCar,
    onUpdate(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      renderer.dispose();
    },
  };
}
