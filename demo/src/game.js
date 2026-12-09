import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { createFx } from "./fx.js";
import { makeTextures } from "./textures.js";
import { autopilot, COUNTDOWN, createRace, createStuckWatch, LAPS } from "./race.js";
import { createRivals, RIVALS } from "./rivals.js";
import { buildCourse, GATES, GRID, ROAD_HALF, spawnPose, TERRAIN, WATER_LEVEL } from "./track.js";
import { createVehicle, WHEELS, WHEEL_RADIUS } from "./vehicle.js";
import { applyBoosts, BRICK, buildPhysics, isBrickDown, RAMP, rebuildWall, wallIsClear } from "./world.js";

const MODEL_WHEEL_Y = -0.15;
const MAX_CATCH_UP = 0.25;
const BEST_KEY = "brick-rally-2-best-lap"; // new track, new record

const palettes = {
  greybox: {
    skyTop: 0x9a9a9a, horizon: 0x9a9a9a, sand: 0x8c8c8c, grass: 0x8c8c8c, rock: 0x8c8c8c, road: 0x6a6a6a,
    curbA: 0xb5b5b5, curbB: 0x8f8f8f, water: 0x7b7b7b, trunk: 0x9c9c9c, leaves: [0xa8a8a8], rock2: 0x999999,
    bricks: [0xbdbdbd], ramp: 0xa8a8a8, car: 0xb5b5b5, cabin: 0xcccccc, wheel: 0x555555, gate: 0xb0b0b0, live: 0xf2f2f2, boost: 0xc8c8c8,
  },
  art: {
    skyTop: 0x241a5c, horizon: 0xffa47a, sand: 0xeac18c, grass: 0x6c9a4c, rock: 0x8f7c8c, road: 0x4a4352,
    curbA: 0xff5a1f, curbB: 0xfff6ec, water: 0x2d5f8f, trunk: 0x6b4630, leaves: [0x2f6b4a, 0x3f7d3c, 0x5b8f3a, 0x2c5e3f, 0xd9762b], rock2: 0x8f7c8c,
    bricks: [0xffc53d, 0xff7a45, 0xff4d6d, 0x9b5de5, 0x00bbf9], ramp: 0x4a3578, car: 0xff5a1f, cabin: 0xfff6ec, wheel: 0x1e0f08, gate: 0xfff6ec, live: 0xff5a1f, boost: 0xffc53d,
  },
};

function mat(mode, color, extra = {}) {
  if (mode === "greybox") return new THREE.MeshLambertMaterial({ color, vertexColors: !!extra.vertexColors });
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra });
}

function both(make) {
  return { greybox: make("greybox", palettes.greybox), art: make("art", palettes.art) };
}

function skyDome() {
  const uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(-0.75, 0.14, 0.6).normalize() }, sunGlow: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float sunGlow; varying vec3 vDir; void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, -0.2, 1.0); float k = pow(max(h, 0.0), 0.55); vec3 c = mix(horizon, top, k); float s = max(dot(d, sunDir), 0.0); c += sunGlow * (vec3(1.0, 0.85, 0.6) * pow(s, 900.0) * 2.5 + vec3(1.0, 0.6, 0.35) * pow(s, 12.0) * 0.45); gl_FragColor = vec4(c, 1.0); }",
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), material);
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

function terrainMesh(course) {
  const { size, cells } = TERRAIN;
  const n = cells + 1;
  const geometry = new THREE.PlaneGeometry(size, size, cells, cells);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const step = size / cells;
  for (let i = 0; i < pos.count; i++) {
    const ix = Math.round((pos.getX(i) + size / 2) / step);
    const iz = Math.round((pos.getZ(i) + size / 2) / step);
    pos.setY(i, course.heights[ix * n + iz]);
  }
  geometry.computeVertexNormals();
  const colors = new Float32Array(pos.count * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const paint = (p, textured = false) => {
    const sand = new THREE.Color(p.sand);
    const grass = new THREE.Color(p.grass);
    const rock = new THREE.Color(p.rock);
    const c = new THREE.Color();
    const normal = geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const slope = 1 - normal.getY(i);
      c.copy(grass).lerp(sand, THREE.MathUtils.smoothstep(-y, -2.2, -0.6));
      c.lerp(rock, THREE.MathUtils.smoothstep(slope, 0.12, 0.3));
      const jitter = 0.94 + 0.06 * Math.sin(i * 12.9898);
      if (textured) c.setRGB(1, 1, 1);
      colors.set([c.r * jitter, c.g * jitter, c.b * jitter], i * 3);
    }
    geometry.attributes.color.needsUpdate = true;
  };
  const mesh = new THREE.Mesh(geometry);
  mesh.receiveShadow = true;
  return { mesh, paint };
}

function roadMeshes(course) {
  const { samples, count } = course;
  const strip = (inner, outer, lift) => {
    const positions = [];
    const uvs = [];
    const index = [];
    for (let i = 0; i <= count; i++) {
      const s = samples[i % count];
      for (const [u, offset] of [[0, inner], [1, outer]]) {
        positions.push(s.p.x + s.side.x * offset, s.p.y + lift, s.p.z + s.side.z * offset);
        uvs.push(u, (i * 0.5) / 7);
      }
      if (i < count) {
        const a = i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const road = new THREE.Mesh(strip(-ROAD_HALF, ROAD_HALF, 0.07));
  road.receiveShadow = true;
  const curbGeometry = (side) => {
    const g = side > 0 ? strip(ROAD_HALF, ROAD_HALF + 0.7, 0.1) : strip(-ROAD_HALF - 0.7, -ROAD_HALF, 0.1);
    const colors = [];
    for (let i = 0; i <= count; i++) {
      const on = Math.floor(i / 6) % 2;
      colors.push(on, on, on, on, on, on);
    }
    g.setAttribute("stripe", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  };
  const curbs = [curbGeometry(1), curbGeometry(-1)].map((g) => {
    const m = new THREE.Mesh(g);
    m.receiveShadow = true;
    return m;
  });
  const dashes = [];
  for (let i = 0; i < count; i += 16) {
    const s = samples[i];
    const next = samples[(i + 6) % count];
    dashes.push(s.p.x - s.side.x * 0.15, s.p.y + 0.09, s.p.z - s.side.z * 0.15, s.p.x + s.side.x * 0.15, s.p.y + 0.09, s.p.z + s.side.z * 0.15, next.p.x + next.side.x * 0.15, next.p.y + 0.09, next.p.z + next.side.z * 0.15);
    dashes.push(s.p.x - s.side.x * 0.15, s.p.y + 0.09, s.p.z - s.side.z * 0.15, next.p.x + next.side.x * 0.15, next.p.y + 0.09, next.p.z + next.side.z * 0.15, next.p.x - next.side.x * 0.15, next.p.y + 0.09, next.p.z - next.side.z * 0.15);
  }
  const dashGeometry = new THREE.BufferGeometry();
  dashGeometry.setAttribute("position", new THREE.Float32BufferAttribute(dashes, 3));
  dashGeometry.computeVertexNormals();
  return { road, curbs, dashes: new THREE.Mesh(dashGeometry) };
}

function curbMaterial(mode) {
  const p = palettes[mode];
  const material = mat(mode, 0xffffff, { roughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.curbA = { value: new THREE.Color(p.curbA) };
    shader.uniforms.curbB = { value: new THREE.Color(p.curbB) };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 stripe; varying float vStripe;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvStripe = stripe.x;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 curbA; uniform vec3 curbB; varying float vStripe;")
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( mix(curbB, curbA, step(0.5, vStripe)), opacity );");
  };
  material.customProgramCacheKey = () => `curb-${mode}`;
  return material;
}

const treeFade = { uCam: { value: new THREE.Vector3() }, uCar: { value: new THREE.Vector3() } };

function fadeTreesNearCamera(material, key) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, treeFade);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uCam; uniform vec3 uCar; varying float vTreeHide;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec4 treeOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 segA = uCam.xz; vec2 segAB = uCar.xz - uCam.xz; vec2 rel = treeOrigin.xz - segA;
        float along = clamp(dot(rel, segAB) / max(dot(segAB, segAB), 1e-4), 0.0, 1.0);
        float offLine = length(rel - segAB * along);
        float blocking = (1.0 - smoothstep(1.8, 3.4, offLine)) * step(along, 0.9);
        float close = 1.0 - smoothstep(3.0, 5.5, length(rel));
        vTreeHide = max(blocking, close);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTreeHide;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (vTreeHide > 0.01) {
          float noise = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
          if (noise < vTreeHide * 0.82) discard;
        }`);
  };
  material.customProgramCacheKey = () => `tree-fade-${key}`;
  return material;
}

function checkerTexture() {
  const c = document.createElement("canvas");
  c.width = 352;
  c.height = 48;
  const g = c.getContext("2d");
  for (let x = 0; x < 22; x++) {
    for (let y = 0; y < 3; y++) {
      g.fillStyle = (x + y) % 2 ? "#151018" : "#f4efe8";
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function chevronTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = "#fff";
  for (let y = 0; y < 256; y += 86) {
    g.beginPath();
    g.moveTo(14, y + 70);
    g.lineTo(64, y + 20);
    g.lineTo(114, y + 70);
    g.lineTo(114, y + 46);
    g.lineTo(64, y - 4);
    g.lineTo(14, y + 46);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createGame(canvas, options = {}) {
  await RAPIER.init();
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const mode = { current: options.mode ?? "art" };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  const sunOffset = new THREE.Vector3(-60, 48, 48);

  const assets = { models: "./models/", textures: "./textures/", effekseer: "./effekseer/", ...options.assets };
  const fx = createFx(scene, { coarse, base: assets.effekseer });
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(fx.pass(camera));
  const effects = new EffectPass(camera, new BloomEffect({ intensity: 0.9, luminanceThreshold: 0.7, mipmapBlur: true }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new VignetteEffect({ darkness: 0.45 }));
  composer.addPass(effects);

  const tex = makeTextures();
  const repeat = (t, x, y = x) => {
    const c = t.clone();
    c.repeat.set(x, y);
    c.needsUpdate = true;
    return c;
  };
  const course = buildCourse();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const physics = buildPhysics(RAPIER, world, course);
  const swaps = [];
  const swap = (mesh, materials) => {
    swaps.push({ mesh, materials });
    return mesh;
  };

  const sky = skyDome();
  scene.add(sky.mesh);
  let skyEnvironment = null;
  const buildSkyEnvironment = () => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(sky.mesh.geometry, sky.mesh.material));
    const target = pmrem.fromScene(envScene, 0, 0.1, 1000);
    pmrem.dispose();
    return target.texture;
  };

  const terrain = terrainMesh(course);
  scene.add(swap(terrain.mesh, both((m) => (m === "greybox"
    ? mat(m, 0xffffff, { vertexColors: true })
    : mat(m, 0xffffff, { vertexColors: true, roughness: 0.95 })))));

  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2));
  water.position.y = WATER_LEVEL - 0.15;
  scene.add(swap(water, both((m, p) => (m === "greybox" ? mat(m, p.water) : mat(m, p.water, { roughness: 0.06, metalness: 0, normalMap: tex.waterNormal, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4 })))));

  const roads = roadMeshes(course);
  scene.add(swap(roads.road, both((m, p) => (m === "greybox"
    ? mat(m, p.road, { polygonOffset: true, polygonOffsetFactor: -2 })
    : mat(m, p.road, { roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2 })))));
  for (const curb of roads.curbs) scene.add(swap(curb, { greybox: curbMaterial("greybox"), art: curbMaterial("art") }));
  scene.add(swap(roads.dashes, both((m, p) => mat(m, p.curbB, { roughness: 0.6 }))));

  const { trees, rocks } = course.props;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 2.2, 7).translate(0, 1.1, 0), undefined, trees.length);
  const leaves = new THREE.InstancedMesh(
    (() => {
      const hash = (n) => {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
      };
      const positions = [];
      const normals = [];
      const colors = [];
      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1);
        const radius = 1.75 * (1 - t * 0.72);
        const height = 1.9 * (1 - t * 0.3);
        const base = 1.0 + i * 0.86;
        const cone = new THREE.ConeGeometry(radius, height, 11, 2).translate(0, base + height / 2, 0);
        const pos = cone.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const x = pos.getX(v);
          const z = pos.getZ(v);
          const r = Math.hypot(x, z);
          if (r < 0.01) continue;
          const angle = Math.round(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 11) % 11;
          const edge = r / radius;
          const jitter = 0.82 + 0.36 * hash(i * 31 + angle);
          pos.setX(v, x * (1 + (jitter - 1) * edge));
          pos.setZ(v, z * (1 + (jitter - 1) * edge));
          pos.setY(v, pos.getY(v) - edge * edge * 0.35 * hash(i * 17 + angle + 5));
        }
        cone.computeVertexNormals();
        const flat = cone.toNonIndexed();
        const p = flat.attributes.position;
        const n = flat.attributes.normal;
        for (let v = 0; v < p.count; v++) {
          positions.push(p.getX(v), p.getY(v), p.getZ(v));
          normals.push(n.getX(v), n.getY(v), n.getZ(v));
          const local = THREE.MathUtils.clamp((p.getY(v) - base + 0.35) / (height + 0.35), 0, 1);
          const underside = n.getY(v) < -0.5 ? 0.45 : 1;
          const k = (0.72 + 0.38 * t) * (0.5 + 0.6 * local) * underside;
          colors.push(k, k, k);
        }
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      return merged;
    })(),
    undefined,
    trees.length,
  );
  const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.8, 0), undefined, rocks.length);
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  trees.forEach((t, i) => {
    m4.compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q4.setFromAxisAngle(up, t.spin), new THREE.Vector3(t.scale, t.scale * (0.85 + 0.4 * (Math.abs(t.spin * 7.3) % 1)), t.scale));
    trunks.setMatrixAt(i, m4);
    leaves.setMatrixAt(i, m4);
  });
  rocks.forEach((r, i) => {
    m4.compose(new THREE.Vector3(r.x, r.y - 0.2 * r.scale, r.z), q4.setFromEuler(new THREE.Euler(r.spin, r.spin * 1.7, r.spin * 0.5)), new THREE.Vector3(r.scale * 1.3, r.scale * 0.8, r.scale));
    rockMesh.setMatrixAt(i, m4);
  });
  for (const m of [trunks, leaves, rockMesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  const tintLeaves = (p) => {
    const c = new THREE.Color();
    trees.forEach((t, i) => {
      const k = t.tint < 0.08 ? p.leaves.length - 1 : Math.floor(t.tint * (p.leaves.length - 1)) % Math.max(1, p.leaves.length - 1);
      leaves.setColorAt(i, c.set(p.leaves[Math.min(k, p.leaves.length - 1)]));
    });
    leaves.instanceColor.needsUpdate = true;
  };
  scene.add(swap(trunks, both((m, p) => fadeTreesNearCamera(m === "greybox" ? mat(m, p.trunk) : mat(m, p.trunk, { map: repeat(tex.bark, 1, 2), normalMap: repeat(tex.barkNormal, 1, 2) }), `trunk-${m}`))), swap(leaves, both((m) => fadeTreesNearCamera(mat(m, 0xffffff, { vertexColors: m === "art", roughness: 0.85 }), `leaves-${m}`))), swap(rockMesh, both((m, p) => (m === "greybox" ? mat(m, p.rock2, { flatShading: true }) : mat(m, p.rock2, { flatShading: true, roughness: 0.9 })))));


  const { ramp, wall } = course.features;
  const rampShape = new THREE.Shape([new THREE.Vector2(-RAMP.length / 2, 0), new THREE.Vector2(RAMP.length / 2, 0), new THREE.Vector2(RAMP.length / 2, RAMP.height)]);
  const rampGeometry = new THREE.ExtrudeGeometry(rampShape, { depth: RAMP.width, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(RAMP.width / 2, 0, 0);
  const rampMesh = new THREE.Mesh(rampGeometry);
  rampMesh.position.set(ramp.p.x, ramp.p.y - 0.05, ramp.p.z);
  rampMesh.quaternion.copy(physics.rampQuat);
  rampMesh.castShadow = rampMesh.receiveShadow = true;
  scene.add(swap(rampMesh, both((m, p) => mat(m, p.ramp, { emissive: m === "art" ? 0x2a1650 : 0x000000 }))));

  const chevrons = chevronTexture();
  for (const b of physics.boosts) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 1.1, 4).rotateX(-Math.PI / 2));
    pad.position.set(b.p.x, b.p.y + 0.11, b.p.z);
    pad.rotation.y = Math.atan2(b.tangent.x, b.tangent.z) + Math.PI;
    scene.add(swap(pad, both((m, p) => (m === "greybox"
      ? new THREE.MeshLambertMaterial({ color: p.boost, alphaMap: chevrons, transparent: true })
      : new THREE.MeshStandardMaterial({ color: 0x000000, emissive: p.boost, emissiveIntensity: 2.2, emissiveMap: chevrons, transparent: true, opacity: 0.95, alphaMap: chevrons })))));
  }

  const checker = checkerTexture();
  const lineGeometry = new THREE.PlaneGeometry(ROAD_HALF * 2, 0.5).rotateX(-Math.PI / 2);
  const pylonGeometry = new THREE.ConeGeometry(0.28, 0.9, 10).translate(0, 0.45, 0);
  const gateMeshes = course.gates.map((g, k) => {
    const group = new THREE.Group();
    const line = new THREE.Mesh(lineGeometry);
    line.position.set(0, 0.12, k === 0 ? -1.1 : 0);
    line.receiveShadow = true;
    group.add(line);
    for (const side of [1, -1]) {
      const pylon = new THREE.Mesh(pylonGeometry);
      pylon.position.set(side * (ROAD_HALF + 0.9), 0, 0);
      pylon.castShadow = true;
      group.add(pylon);
    }
    if (k === 0) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1.6).rotateX(-Math.PI / 2));
      flag.position.y = 0.115;
      flag.receiveShadow = true;
      flag.userData.fixed = true;
      group.add(swap(flag, both((m) => mat(m, 0xffffff, { map: checker, roughness: 0.7 }))));
    }
    group.position.set(g.p.x, g.p.y, g.p.z);
    group.rotation.y = Math.atan2(g.tangent.x, g.tangent.z);
    scene.add(group);
    return group;
  });
  const gateMats = both((m, p) => mat(m, p.gate, { roughness: 0.6 }));
  const liveMats = both((m, p) => mat(m, p.live, { emissive: m === "art" ? p.live : 0x000000, emissiveIntensity: 1.6 }));

  const brickGeometry = new THREE.BoxGeometry(...BRICK);
  const brickMeshes = physics.bricks.map((b) => {
    const mesh = new THREE.Mesh(brickGeometry);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  const brickMats = both((m, p) => p.bricks.map((c) => mat(m, c, { roughness: 0.5, emissive: m === "art" ? c : 0x000000, emissiveIntensity: 0.08 })));

  const rivalCount = Math.max(0, Math.min(RIVALS.length, options.rivals ?? (coarse ? 2 : RIVALS.length)));
  const slot = GRID[rivalCount];
  const playerPose = () => spawnPose(course, slot.index, slot.offset);
  const car = createVehicle(RAPIER, world, playerPose());
  const rivals = createRivals(RAPIER, world, course, rivalCount);
  const boostsFor = () => physics.boosts.map((b) => ({ ...b, cooldown: 0 }));
  const playerBoosts = boostsFor();
  for (const r of rivals.list) r.boosts = boostsFor();
  const carGroup = new THREE.Group();
  scene.add(carGroup);
  const greyCar = new THREE.Group();
  const greyBody = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 3.4));
  greyBody.position.y = 0.15;
  const greyCabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.6));
  greyCabin.position.set(0, 0.8, 0.2);
  greyCar.add(greyBody, greyCabin);
  const greyWheels = WHEELS.map((w) => {
    const pivot = new THREE.Group();
    pivot.rotation.order = "YXZ";
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.36, 14).rotateZ(Math.PI / 2));
    tyre.castShadow = true;
    pivot.add(tyre);
    pivot.position.set(w.x, -0.26, w.z);
    greyCar.add(pivot);
    return { pivot, tyre };
  });
  for (const m of [greyBody, greyCabin]) m.castShadow = true;
  carGroup.add(greyCar);
  const artCar = new THREE.Group();
  artCar.position.y = 0;
  carGroup.add(artCar);
  let artWheels = [];
  new GLTFLoader()
    .loadAsync(options.carModel ?? `${assets.models}brick-car.glb`)
    .then((gltf) => {
      gltf.scene.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      artWheels = WHEELS.map((w) => {
        const node = gltf.scene.getObjectByName(w.node);
        if (node) node.rotation.order = "YXZ";
        return node ? { node, rest: node.position.clone() } : null;
      });
      artCar.add(gltf.scene);
      state.artCar = true;
      applyMode(mode.current);
    })
    .catch((error) => console.warn("brick-car.glb did not load; keeping the grey-box car", error));

  // Rivals: a grey box in their colour, then the low-poly car (gltfpack LOD) tinted with it.
  const rivalVisuals = rivals.list.map((r) => {
    const group = new THREE.Group();
    const grey = new THREE.Group();
    const body = new THREE.Mesh(greyBody.geometry);
    body.position.copy(greyBody.position);
    const cabin = new THREE.Mesh(greyCabin.geometry);
    cabin.position.copy(greyCabin.position);
    body.castShadow = cabin.castShadow = true;
    grey.add(body, cabin);
    const wheels = WHEELS.map((w) => {
      const pivot = new THREE.Group();
      pivot.rotation.order = "YXZ";
      const tyre = new THREE.Mesh(greyWheels[0].tyre.geometry);
      pivot.add(tyre);
      pivot.position.set(w.x, -0.26, w.z);
      grey.add(pivot);
      return { pivot, tyre };
    });
    const art = new THREE.Group();
    group.add(grey, art);
    scene.add(group);
    const v = { r, group, grey, art, wheels, artWheels: [], hasArt: false };
    v.paint = (m) => {
      const p = palettes[m];
      body.material = mat(m, m === "art" ? r.color : 0x9a9a9a);
      cabin.material = mat(m, p.cabin);
      for (const w of wheels) w.tyre.material = mat(m, p.wheel);
      const showArt = m === "art" && v.hasArt;
      art.visible = showArt;
      grey.visible = !showArt;
    };
    return v;
  });
  const loadRivalModel = (url) => new GLTFLoader().loadAsync(url).then((gltf) => {
    for (const v of rivalVisuals) {
      const model = gltf.scene.clone(true);
      const tint = new THREE.Color(v.r.color);
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        if (o.material?.name === "BC_Body" || o.material?.name === "BC_Stripe") {
          o.material = o.material.clone();
          o.material.color.copy(o.material.name === "BC_Body" ? tint : tint.clone().lerp(new THREE.Color(0xffffff), 0.55));
        }
      });
      v.artWheels = WHEELS.map((w) => {
        const node = model.getObjectByName(w.node);
        if (node) node.rotation.order = "YXZ";
        return node ? { node, rest: node.position.clone() } : null;
      });
      v.art.add(model);
      v.hasArt = true;
      v.paint(mode.current);
    }
  });
  if (rivalVisuals.length) {
    loadRivalModel(`${assets.models}brick-car-lod.glb`)
      .catch(() => loadRivalModel(options.carModel ?? `${assets.models}brick-car.glb`))
      .catch((error) => console.warn("rival car model did not load; keeping grey boxes", error));
  }


  function applyMode(next) {
    mode.current = next;
    const p = palettes[next];
    for (const { mesh, materials } of swaps) mesh.material = materials[next];
    terrain.paint(p, next === "art" && state.textures);
    tintLeaves(p);
    sky.uniforms.top.value.set(p.skyTop);
    sky.uniforms.horizon.value.set(p.horizon);
    sky.uniforms.sunGlow.value = next === "art" ? 1 : 0;
    if (next === "art" && !skyEnvironment) skyEnvironment = buildSkyEnvironment();
    scene.environment = next === "art" ? skyEnvironment : null;
    scene.environmentIntensity = 0.35;
    scene.fog = next === "art" ? new THREE.Fog(new THREE.Color(p.horizon).lerp(new THREE.Color(0x8fa8c8), 0.45), 120, 340) : null;
    scene.background = new THREE.Color(p.horizon);
    brickMeshes.forEach((m, i) => (m.material = brickMats[next][physics.bricks[i].tint % brickMats[next].length]));
    greyBody.material = mat(next, p.car);
    greyCabin.material = mat(next, p.cabin);
    for (const w of greyWheels) w.tyre.material = mat(next, p.wheel);
    const showArt = next === "art" && state.artCar;
    artCar.visible = showArt;
    greyCar.visible = !showArt;
    hemi.color.set(next === "art" ? 0xffd9c2 : 0xffffff);
    hemi.groundColor.set(next === "art" ? 0x3b2a5c : 0x555555);
    hemi.intensity = next === "art" ? 0.9 : 1.2;
    sun.color.set(next === "art" ? 0xffd2a8 : 0xffffff);
    effects.enabled = next === "art";
    fx.setEnabled(next === "art");
    for (const v of rivalVisuals) v.paint(next);
    paintGates();
  }

  function paintGates() {
    gateMeshes.forEach((g, k) => {
      const live = k === race.nextGate && !race.finished;
      g.children.forEach((c) => {
        if (!c.userData.fixed) c.material = (live ? liveMats : gateMats)[mode.current];
      });
    });
  }

  const { race, update: updateRace, respawnPose, progress, reset: resetRace } = createRace(course, slot);
  const stuck = createStuckWatch();
  let nav = null;
  let countdown = options.attract ? 0 : COUNTDOWN;
  let pendingRebuild = false;
  let navClock = 0;
  let best = 0;
  try {
    best = Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {}

  const state = {
    ready: true, mode: mode.current, artCar: false, autopilot: !!options.attract,
    lap: 1, laps: LAPS, gate: 1, gates: GATES, checkpoint: 0, elapsed: 0, lapTime: 0, lastLap: 0, bestLap: best,
    finished: false, speed: 0, kmh: 0, throttle: 0, reversing: false, drifting: false, slip: 0, grounded: 4, bricksDown: 0, totalBricks: physics.bricks.length, respawns: 0, boostedAt: -10,
    countdown, position: rivalCount + 1, racers: rivalCount + 1, split: null, podium: null, player: { x: 0, y: 0, z: 0, heading: 0 },
    rivals: rivals.list.map((r) => ({ name: r.name, color: r.color, x: 0, z: 0, speed: 0, lap: 1, finished: false, respawns: 0, detours: 0 })),
    nav: { ready: false, buildMs: 0, obstacles: 0, error: null }, fx: { ready: false, error: null, played: 0 }, textures: false, finishes: 0, lastRace: null,
  };
  applyMode(mode.current);

  const input = { forward: 0, steer: 0, drift: false };
  const keys = new Set();
  const listeners = new Set();
  // Game events for sound (audio.js) and anything else that wants them: countdown, go, gate, lap, finish, brick,
  // boost, splash, hit, respawn, pause, resume, dispose.
  const events = new Set();
  const emit = (type, detail = {}) => {
    for (const fn of events) fn(type, detail);
  };
  const keyInput = () => {
    input.forward = (keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0) - (keys.has("ArrowDown") || keys.has("KeyS") ? 1 : 0);
    input.steer = (keys.has("ArrowLeft") || keys.has("KeyA") ? 1 : 0) - (keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0);
    input.drift = keys.has("Space");
  };
  let running = true;
  const onKey = (e) => {
    if (!running || !/^(Arrow|Key[WASDR]$|Space)/.test(e.code)) return;
    e.preventDefault();
    if (e.type === "keydown" && e.code === "KeyR") return respawn();
    if (e.type === "keydown") {
      keys.add(e.code);
      takeOver();
    } else keys.delete(e.code);
    keyInput();
  };
  if (options.keyboard !== false) {
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
  }

  function takeOver() {
    if (!state.autopilot) return;
    state.autopilot = false;
    restart();
  }

  function respawn() {
    car.place(respawnPose());
    state.respawns += 1;
    teleported = true;
    emit("respawn");
  }

  function restart() {
    resetRace();
    rebuildWall(physics.bricks, physics.wallQuat);
    for (const b of physics.bricks) b.burst = false;
    nav?.clear();
    pendingRebuild = false;
    rivals.restart();
    stuck.reset();
    countdown = state.autopilot ? 0 : COUNTDOWN;
    state.countdown = countdown; // now, not on the next frame: callers may wait on it
    lastCount = 0;
    state.podium = null;
    car.place(playerPose());
    settle();
    teleported = true;
    camera.position.set(0, 0, 0);
    snapCamera = true;
    paintGates();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    fx.setViewHeight(h * renderer.getPixelRatio());
    camera.aspect = w / h;
    baseFov = w < h ? 72 : 58;
    camera.updateProjectionMatrix();
  }
  let baseFov = 58;
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const fixed = 1 / 60;
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let snapCamera = true;
  let shake = 0;
  let lastVel = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const heading = new THREE.Vector3(0, 0, 1);
  const travel = new THREE.Vector3();

  const allCars = () => [car, ...rivals.list.map((r) => r.car)];
  const hold = { forward: 0, steer: 0, drift: false };
  let lastDrive = hold;
  let lastCount = 0; // so the first step (and a restart) announces the 3
  let teleported = false;
  let wetFor = -1;

  // Cars spawn a little above the road; let them drop and the springs settle off screen, so the grid
  // is already standing still when the countdown (or the attract lap) starts.
  const SETTLE_STEPS = 90;
  function settle() {
    const cars = allCars();
    for (let i = 0; i < SETTLE_STEPS; i++) {
      for (const c of cars) c.update(hold, fixed);
      world.step();
    }
    for (const c of cars) {
      c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    // Only the cars were meant to move: put the brick wall back exactly as it was built.
    rebuildWall(physics.bricks, physics.wallQuat);
  }
  settle();

  function physicsStep() {
    const p = car.body.translation();
    const along = car.speedAlong();
    const racing = countdown <= 0;
    if (!racing) countdown -= fixed;
    const count = Math.ceil(Math.max(0, countdown));
    if (count !== lastCount) emit(count > 0 ? "countdown" : "go", { n: count });
    lastCount = count;
    // Before GO the throttle only revs the engine (heard, not driven).
    const drive = !racing || race.finished ? hold : state.autopilot ? autopilot(course, race, p, car.forward, along) : input;
    lastDrive = !racing && !state.autopilot ? { ...hold, forward: Math.max(0, input.forward) } : drive;
    car.update(drive, fixed);
    rivals.beforeStep(nav, fixed, !racing);
    let boosted = false;
    if (racing) {
      if (applyBoosts(playerBoosts, car, fixed)) {
        state.boostedAt = race.elapsed;
        fx.boost(carGroup);
        boosted = true;
        emit("boost", { you: true });
      }
      rivalVisuals.forEach((v) => {
        if (!applyBoosts(v.r.boosts, v.r.car, fixed)) return;
        fx.boost(v.group);
        const t = v.r.car.body.translation();
        emit("boost", { you: false, x: t.x, z: t.z });
      });
    }
    world.step();
    if (racing) {
      const event = updateRace(car.body.translation(), fixed);
      if (event === "lap") pendingRebuild = true;
      if (event === "finish") {
        state.podium = podium();
        state.finishes += 1;
        state.lastRace = { time: race.finishTime, position: state.podium.find((x) => x.you).place, respawns: state.respawns, rivals: rivals.list.map((r) => ({ name: r.name, finished: r.race.finished, respawns: r.respawns, detours: r.detours })) };
      }
      if (event === "finish" && !state.autopilot && (!best || race.bestLap < best)) {
        best = race.bestLap;
        try {
          localStorage.setItem(BEST_KEY, String(best));
        } catch {}
      }
      if (event) emit(event, event === "finish" ? { place: state.podium.find((x) => x.you).place } : {});
      if (event === "finish" && state.autopilot) return restart();
      if (event) paintGates();
      if (!race.finished && stuck(car, drive, fixed)) respawn();
      rivals.afterStep(fixed);
    }
    if (pendingRebuild && wallIsClear(physics, course, allCars())) {
      rebuildWall(physics.bricks, physics.wallQuat);
      for (const b of physics.bricks) b.burst = false;
      nav?.clear();
      pendingRebuild = false;
    }
    navClock += fixed;
    if (nav && navClock > 0.25) {
      navClock = 0;
      nav.syncBricks(physics.bricks);
    }
    physics.bricks.forEach((b) => {
      if (b.burst) return;
      const bv = b.body.linvel();
      if (Math.hypot(bv.x, bv.y, bv.z) > 3) {
        b.burst = true;
        const t = b.body.translation();
        fx.burst(t.x, t.y, t.z, palettes.art.bricks[b.tint % palettes.art.bricks.length]);
        emit("brick", { x: t.x, y: t.y, z: t.z });
      }
    });
    const v = car.body.linvel();
    const dv = Math.hypot(v.x - lastVel.x, v.y - lastVel.y, v.z - lastVel.z);
    if (dv > 2.2) shake = Math.min(1, shake + dv * 0.08);
    if (dv > 2.2 && !boosted && !teleported) emit("hit", { dv });
    teleported = false;
    lastVel.set(v.x, v.y, v.z);
    const sliding = drive.drift || Math.abs(drive.steer) > 0.7;
    if (Math.abs(along) > 8 && sliding && car.grounded() > 2 && Math.random() < (coarse ? 0.3 : 0.6)) {
      for (const i of [2, 3]) {
        const cp = car.controller.wheelContactPoint(i);
        if (cp) fx.drift(cp.x, cp.y + 0.1, cp.z, -v.x, -v.z);
      }
    }
    for (const c of allCars()) {
      const t = c.body.translation();
      const cv = c.body.linvel();
      const speed = Math.hypot(cv.x, cv.z);
      const wet = t.y < WATER_LEVEL + 0.6 && t.y > WATER_LEVEL - 1.5 && speed > 2;
      if (wet && Math.random() < 0.5) fx.splash(t.x, WATER_LEVEL, t.z, speed);
      // The player's car: a splash on the way in, then one every 0.7 s while it ploughs through.
      if (c !== car) continue;
      if (!wet) wetFor = -1;
      else if (wetFor < 0 || wetFor > 0.7) {
        wetFor = 0;
        emit("splash", { speed });
      } else wetFor += fixed;
    }
  }

  // Running order: you and the rivals by distance raced (finishers by finishing time).
  function standings() {
    return [{ name: null, you: true, progress: progress(), time: race.finished ? race.finishTime : 0, color: palettes.art.car }, ...rivals.list.map((r) => ({ name: r.name, you: false, progress: r.progress(), time: r.race.finished ? r.race.finishTime : 0, color: r.color }))]
      .sort((a, b) => b.progress - a.progress);
  }
  function podium() {
    return standings().map(({ name, you, time, color }, i) => ({ place: i + 1, name, you, time, color }));
  }

  function syncVisuals(dt) {
    const t = car.body.translation();
    const r = car.body.rotation();
    carGroup.position.set(t.x, t.y, t.z);
    carGroup.quaternion.set(r.x, r.y, r.z, r.w);
    WHEELS.forEach((w, i) => {
      const length = car.controller.wheelSuspensionLength(i) ?? 0.26;
      const steer = car.controller.wheelSteering(i) ?? 0;
      const spin = car.controller.wheelRotation(i) ?? 0;
      const g = greyWheels[i].pivot;
      g.position.y = -length;
      g.rotation.set(spin, steer, 0);
      const a = artWheels[i];
      if (a) {
        a.node.position.y = a.rest.y - (length + MODEL_WHEEL_Y);
        a.node.rotation.set(spin, steer, 0);
      }
    });
    for (const v of rivalVisuals) {
      const c = v.r.car;
      const ct = c.body.translation();
      const cr = c.body.rotation();
      v.group.position.set(ct.x, ct.y, ct.z);
      v.group.quaternion.set(cr.x, cr.y, cr.z, cr.w);
      WHEELS.forEach((w, i) => {
        const length = c.controller.wheelSuspensionLength(i) ?? 0.26;
        const steer = c.controller.wheelSteering(i) ?? 0;
        const spin = c.controller.wheelRotation(i) ?? 0;
        v.wheels[i].pivot.position.y = -length;
        v.wheels[i].pivot.rotation.set(spin, steer, 0);
        const a = v.artWheels[i];
        if (a) {
          a.node.position.y = a.rest.y - (length + MODEL_WHEEL_Y);
          a.node.rotation.set(spin, steer, 0);
        }
      });
    }
    physics.bricks.forEach((b, i) => {
      const bt = b.body.translation();
      const bq = b.body.rotation();
      brickMeshes[i].position.set(bt.x, bt.y, bt.z);
      brickMeshes[i].quaternion.set(bq.x, bq.y, bq.z, bq.w);
    });
    fx.update(dt);
    tex.waterNormal.offset.x += dt * 0.012;
    tex.waterNormal.offset.y += dt * 0.007;

    const fwd = car.forward;
    const vel = car.body.linvel();
    const speed = Math.abs(car.speedAlong());
    tmp.set(fwd.x, 0, fwd.z).normalize();
    if (Math.hypot(vel.x, vel.z) > 4) tmp.lerp(travel.set(vel.x, 0, vel.z).normalize().multiplyScalar(Math.sign(car.speedAlong()) || 1), 0.5).normalize();
    if (snapCamera) heading.copy(tmp);
    else heading.lerp(tmp, 1 - Math.exp(-dt * 2.2)).normalize();
    tmp.copy(heading);
    const distance = 8.5 + speed * 0.08;
    camPos.set(t.x - tmp.x * distance, t.y + 3.6 + speed * 0.02, t.z - tmp.z * distance);
    const ground = course.heightAt(camPos.x, camPos.z) + 1.5;
    if (camPos.y < ground) camPos.y = ground;
    if (snapCamera) {
      camera.position.copy(camPos);
      snapCamera = false;
    } else camera.position.lerp(camPos, 1 - Math.exp(-dt * 4));
    lookAt.set(t.x + tmp.x * 5, t.y + 0.8, t.z + tmp.z * 5);
    if (shake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.3;
      camera.position.y += (Math.random() - 0.5) * shake * 0.3;
      shake *= Math.exp(-dt * 7);
    }
    camera.lookAt(lookAt);
    treeFade.uCam.value.copy(camera.position);
    treeFade.uCar.value.set(t.x, t.y, t.z);
    const boostKick = Math.max(0, 1 - (race.elapsed - state.boostedAt) / 1.2);
    camera.fov = baseFov + speed * 0.32 + boostKick * 8;
    camera.updateProjectionMatrix();

    sun.position.copy(carGroup.position).add(sunOffset);
    sun.target.position.copy(carGroup.position);
  }

  function step(now) {
    raf = requestAnimationFrame(step);
    if (!running) return;
    // Catch up to 0.25 s of simulation per frame (15 fixed steps), so game time keeps pace with the clock
    // down to ~4 fps (software GL in CI, weak devices); below that the game slows down instead of jumping.
    const frame = Math.min(MAX_CATCH_UP, (now - last) / 1000);
    last = now;
    acc += frame;
    while (acc >= fixed) {
      physicsStep();
      acc -= fixed;
    }
    syncVisuals(frame);
    Object.assign(state, {
      lap: race.lap, gate: race.nextGate, checkpoint: race.checkpoint, elapsed: race.elapsed,
      lapTime: race.elapsed - race.lapStart, lastLap: race.lastLap, bestLap: best || race.bestLap, finished: race.finished,
      speed: Math.abs(car.speedAlong()), mode: mode.current,
    });
    state.kmh = Math.round(state.speed * 3.6);
    const pv = car.body.linvel();
    state.throttle = lastDrive.forward;
    state.reversing = car.speedAlong() < -0.5; // rolling backwards (the reverse gear whine in audio.js)
    state.drifting = !!lastDrive.drift && state.speed > 6;
    state.slip = Math.abs(pv.x * -car.forward.z + pv.z * car.forward.x);
    state.grounded = car.grounded();
    state.bricksDown = physics.bricks.filter(isBrickDown).length;
    state.countdown = Math.max(0, countdown);
    const order = standings();
    state.position = order.findIndex((x) => x.you) + 1;
    state.split = race.lastSplit;
    const pt = car.body.translation();
    state.player.x = pt.x;
    state.player.z = pt.z;
    state.player.y = pt.y;
    state.player.heading = Math.atan2(car.forward.x, car.forward.z);
    rivals.list.forEach((r, i) => {
      const t = r.car.body.translation();
      const rv = r.car.body.linvel();
      Object.assign(state.rivals[i], { x: t.x, z: t.z, speed: Math.hypot(rv.x, rv.z), lap: r.race.lap, gate: r.race.nextGate, finished: r.race.finished, respawns: r.respawns, detours: r.detours, elapsed: r.race.elapsed });
    });
    if (nav) state.nav.obstacles = nav.obstacleCount;
    state.fx.ready = fx.efk.ready;
    state.fx.played = fx.efk.playing;
    for (const fn of listeners) fn(state);
    if (mode.current === "art") composer.render();
    else renderer.render(scene, camera);
    if (!lazyStarted) startLazyLoads();
  }
  raf = requestAnimationFrame(step);

  // Everything new in Brick Rally 2 loads after the first frame: the navmesh, Effekseer, the textures.
  let lazyStarted = false;
  function startLazyLoads() {
    lazyStarted = true;
    state.firstFrameAt = performance.now();
    if (options.lazy === false) return;
    const later = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 300));
    later(() => {
      if (rivalCount && options.nav !== false) {
        import("./nav.js")
          .then(({ createNav }) => createNav(course))
          .then((n) => {
            nav = n;
            Object.assign(state.nav, { ready: true, buildMs: Math.round(n.buildMs), wasmMs: Math.round(n.wasmMs) });
          })
          .catch((error) => {
            state.nav.error = String(error);
            console.warn("navmesh did not build; rivals drive through bricks", error);
          });
      }
      if (options.fx !== false) fx.loadEffekseer(renderer).then(() => (state.fx.error = fx.efk.error));
      if (options.textures !== false) {
        import("./ground.js")
          .then(async (ground) => {
            const tex = await ground.loadGround(renderer, assets.textures);
            const art = (mesh) => swaps.find((s) => s.mesh === mesh).materials.art;
            ground.texturedTerrain(art(terrain.mesh), tex, TERRAIN.size);
            ground.texturedRoad(art(roads.road), tex);
            ground.texturedRock(art(rockMesh), tex);
            state.textures = true;
            applyMode(mode.current);
          })
          .catch((error) => console.warn("ground textures did not load; keeping flat colours", error));
      }
    });
  }

  const setRunning = (next) => {
    if (next !== running) emit(next ? "resume" : "pause");
    running = next;
    last = performance.now();
  };
  const io = new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting && !document.hidden));
  io.observe(canvas);
  const onVisibility = () => setRunning(!document.hidden);
  document.addEventListener("visibilitychange", onVisibility);

  return {
    state,
    course,
    setInput(next) {
      if (Object.values(next).some(Boolean)) takeOver();
      Object.assign(input, next);
    },
    setMode(next) {
      applyMode(next);
      state.mode = next;
    },
    setAutopilot(on) {
      state.autopilot = on;
    },
    respawn,
    restart,
    skipCountdown() {
      countdown = 0;
    },
    // Stops the race where it stands (tests, quitting): the order is the current running order.
    endRace() {
      state.podium = podium();
      race.finished = true;
      emit("finish", { place: state.podium.find((x) => x.you).place });
    },
    carPosition() {
      const t = car.body.translation();
      return { x: t.x, y: t.y, z: t.z };
    },
    onUpdate(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // Game events (see `emit` above); returns an unsubscribe function.
    on(fn) {
      events.add(fn);
      return () => events.delete(fn);
    },
    emit,
    // Set by mount.js once audio.js loads: { state, play, toggle, setMuted, setVolume, record, renderOffline }.
    audio: null,
    dispose() {
      emit("dispose");
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      fx.dispose();
      nav?.destroy();
      renderer.dispose();
    },
  };
}
