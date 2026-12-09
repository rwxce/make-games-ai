import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";

await RAPIER.init();

const canvas = document.getElementById("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9a9a9a);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(8, 16, 6);
scene.add(sun);

const grey = (shade) => new THREE.MeshLambertMaterial({ color: shade });
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const links = [];

function box(size, position, { dynamic = false, shade = 0xbbbbbb } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), grey(shade));
  scene.add(mesh);
  const body = world.createRigidBody(
    (dynamic ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed()).setTranslation(...position),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2), body);
  links.push({ mesh, body });
  return { mesh, body };
}

box([40, 1, 40], [0, -0.5, 0], { shade: 0x7d7d7d });
const player = box([1, 1, 1], [0, 1, 0], { dynamic: true, shade: 0xeeeeee });
player.body.lockRotations(true, true);

const coins = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), grey(0x555555));
  mesh.position.set(Math.cos(angle) * 8, 0.6, Math.sin(angle) * 8);
  scene.add(mesh);
  return mesh;
});

const state = { ready: true, score: 0, total: coins.length, won: false };
const input = { x: 0, z: 0 };
const keys = new Set();
const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
for (const type of ["keydown", "keyup"]) {
  addEventListener(type, (e) => {
    if (type === "keydown") keys.add(e.code);
    else keys.delete(e.code);
    input.x = axis("KeyD", "KeyA") || axis("ArrowRight", "ArrowLeft");
    input.z = axis("KeyS", "KeyW") || axis("ArrowDown", "ArrowUp");
  });
}

window.__game = {
  state,
  setInput(next) {
    Object.assign(input, next);
  },
  playerPosition() {
    const t = player.body.translation();
    return { x: t.x, y: t.y, z: t.z };
  },
  coinPositions() {
    return coins.filter((c) => c.visible).map((c) => ({ x: c.position.x, z: c.position.z }));
  },
};

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const SPEED = 6;
const scoreEl = document.getElementById("score");
renderer.setAnimationLoop(() => {
  const v = player.body.linvel();
  player.body.setLinvel({ x: input.x * SPEED, y: v.y, z: input.z * SPEED }, true);
  world.step();
  for (const { mesh, body } of links) {
    const t = body.translation();
    mesh.position.set(t.x, t.y, t.z);
  }
  const p = player.mesh.position;
  for (const coin of coins) {
    if (coin.visible && coin.position.distanceTo(p) < 1) {
      coin.visible = false;
      state.score += 1;
    }
    coin.rotation.y += 0.03;
  }
  state.won = state.score === state.total;
  scoreEl.textContent = state.won ? "You win" : `${state.score}/${state.total}`;
  camera.position.set(p.x, p.y + 12, p.z + 10);
  camera.lookAt(p);
  renderer.render(scene, camera);
});
