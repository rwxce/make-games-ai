// Effects. Two sources, on purpose:
// - Effekseer (EffekseerForWebGL 1.80.8, vendored in site/public/effekseer, lazy): the wall bursting
//   (block.efk) and the shock ring on a turbo pad (Simple_Ring_Shape1.efk). Both are sample effects from
//   the official MIT-licensed WebGL download.
// - Our own three.js particles: turbo flame, drift smoke and water splashes. No flame, smoke or splash
//   .efk ships with the runtime (Simple_Ring_Shape2, the flame ring, does not load in 1.80.8).
import * as THREE from "three";
import { Pass } from "postprocessing";

const EFFECTS = { burst: ["block.efk", 0.55], ring: ["Simple_Ring_Shape1.efk", 0.35] };

function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// A pool of camera-facing puffs that grow and fade. One draw call per pool.
function particles({ max, color, size, grow, life, gravity, drag, opacity, texture, additive = false }) {
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(max * 3).fill(-999);
  const age = new Float32Array(max).fill(1);
  const velocity = new Float32Array(max * 3);
  const lifetime = new Float32Array(max).fill(life);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("age", new THREE.BufferAttribute(age, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture }, color: { value: new THREE.Color(color) }, size: { value: size }, grow: { value: grow }, opacity: { value: opacity }, scale: { value: 400 } },
    vertexShader: `attribute float age; varying float vAge; uniform float size; uniform float grow; uniform float scale;
      void main() { vAge = age; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = age >= 1.0 ? 0.0 : size * (1.0 + grow * age) * scale / max(-mv.z, 0.1); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float opacity; varying float vAge;
      void main() { float a = texture2D(map, gl_PointCoord).a * opacity * (1.0 - vAge) * smoothstep(0.0, 0.08, vAge); if (a < 0.01) discard; gl_FragColor = vec4(color, a); }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let cursor = 0;
  return {
    points,
    material,
    emit(x, y, z, vx, vy, vz, spread = 1) {
      const i = cursor++ % max;
      position.set([x, y, z], i * 3);
      velocity.set([vx + (Math.random() - 0.5) * spread, vy + Math.random() * spread * 0.5, vz + (Math.random() - 0.5) * spread], i * 3);
      age[i] = 0;
      lifetime[i] = life * (0.75 + Math.random() * 0.5);
    },
    update(dt) {
      const keep = Math.exp(-drag * dt);
      for (let i = 0; i < max; i++) {
        if (age[i] >= 1) continue;
        age[i] = Math.min(1, age[i] + dt / lifetime[i]);
        velocity[i * 3 + 1] -= gravity * dt;
        for (let k = 0; k < 3; k++) {
          velocity[i * 3 + k] *= keep;
          position[i * 3 + k] += velocity[i * 3 + k] * dt;
        }
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.age.needsUpdate = true;
    },
  };
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.effekseer) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(s);
  });
}

export function createFx(scene, { coarse = false, base = "./effekseer/" } = {}) {
  const texture = puffTexture();
  const smoke = particles({ max: coarse ? 90 : 220, color: 0xe9e2da, size: 1.1, grow: 2.6, life: 1.3, gravity: -0.6, drag: 1.4, opacity: 0.55, texture });
  const flame = particles({ max: coarse ? 80 : 200, color: 0xff8a2a, size: 0.7, grow: -0.6, life: 0.35, gravity: -2, drag: 3, opacity: 1, texture, additive: true });
  const splash = particles({ max: coarse ? 60 : 160, color: 0xdff3ff, size: 0.55, grow: 0.8, life: 0.9, gravity: 9, drag: 0.3, opacity: 0.9, texture });
  scene.add(smoke.points, flame.points, splash.points);
  const flames = [];

  const efk = { ready: false, context: null, effects: {}, error: null, playing: 0 };

  async function loadEffekseer(renderer) {
    if (efk.loading) return efk.loading;
    efk.loading = (async () => {
      await loadScript(`${base}effekseer.min.js`);
      const effekseer = window.effekseer;
      await new Promise((resolve, reject) => effekseer.initRuntime(`${base}effekseer.wasm`, resolve, () => reject(new Error("Effekseer runtime failed"))));
      const context = effekseer.createContext();
      context.init(renderer.getContext(), { instanceMaxCount: coarse ? 600 : 2000, squareMaxCount: coarse ? 1500 : 5000 });
      // Fast path: Effekseer does not restore GL state; three re-reads it after renderer.resetState().
      context.setRestorationOfStatesFlag(false);
      await Promise.all(Object.entries(EFFECTS).map(([key, [file, scale]]) => new Promise((resolve, reject) => {
        efk.effects[key] = context.loadEffect(`${base}${file}`, scale, resolve, (m, url) => reject(new Error(`${m} ${url}`)));
      })));
      efk.context = context;
      efk.ready = true;
    })().catch((error) => {
      efk.error = String(error);
      console.warn("Effekseer effects are off:", error);
    });
    return efk.loading;
  }

  let enabled = true;
  const play = (key, x, y, z) => {
    if (!efk.ready || !enabled) return null;
    efk.playing += 1;
    return efk.context.play(efk.effects[key], x, y, z);
  };
  const color = new THREE.Color();
  const exhaust = new THREE.Vector3();
  const back = new THREE.Vector3();
  let lastBurst = -9;
  let clock = 0;

  function drawEffekseer(camera) {
    const ctx = efk.context;
    ctx.setProjectionMatrix(camera.projectionMatrix.elements);
    ctx.setCameraMatrix(camera.matrixWorldInverse.elements);
    ctx.draw();
  }

  return {
    efk,
    loadEffekseer,
    // Point sprites are sized in pixels: scale them with the drawing buffer height.
    setViewHeight(px) {
      for (const p of [smoke, flame, splash]) p.material.uniforms.scale.value = px * 0.5;
    },
    setEnabled(on) {
      enabled = on;
      smoke.points.visible = flame.points.visible = splash.points.visible = on;
    },
    // Bricks flying off the wall.
    burst(x, y, z, tint) {
      if (clock - lastBurst < 0.35) return;
      lastBurst = clock;
      const h = play("burst", x, y, z);
      if (h && tint !== undefined) {
        color.set(tint);
        h.setAllColor(Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255), 255);
      }
    },
    // Turbo pad: a yellow Effekseer shock ring on the road, and flames from the exhaust for a second.
    boost(object) {
      const p = object.position;
      const h = play("ring", p.x, p.y + 0.2, p.z);
      h?.setAllColor(255, 200, 70, 255);
      flames.push({ object, until: clock + 1.1 });
    },
    drift(x, y, z, vx, vz) {
      smoke.emit(x, y, z, vx * 0.15, 0.6, vz * 0.15, 1.2);
    },
    splash(x, y, z, speed) {
      for (let i = 0; i < (coarse ? 3 : 6); i++) splash.emit(x, y, z, 0, 3 + Math.random() * Math.min(5, speed * 0.3), 0, 3);
    },
    update(dt) {
      clock += dt;
      for (let i = flames.length - 1; i >= 0; i--) {
        const f = flames[i];
        if (clock > f.until) {
          flames.splice(i, 1);
          continue;
        }
        if (!enabled) continue;
        for (const side of [-0.45, 0.45]) {
          exhaust.set(side, 0.35, -1.85).applyQuaternion(f.object.quaternion).add(f.object.position);
          back.set(0, 0, -6).applyQuaternion(f.object.quaternion);
          flame.emit(exhaust.x, exhaust.y, exhaust.z, back.x, back.y + 0.5, back.z, 0.6);
        }
      }
      smoke.update(dt);
      flame.update(dt);
      splash.update(dt);
      if (efk.ready) efk.context.update(dt * 60);
    },
    // Greybox path: after renderer.render() straight to the screen.
    drawToScreen(renderer, camera) {
      if (!efk.ready || !enabled) return;
      drawEffekseer(camera);
      renderer.resetState();
    },
    // Composer path: inside the scene buffer (shares its depth), before bloom and tone mapping.
    pass(camera) {
      const fx = this;
      return new (class EffekseerPass extends Pass {
        constructor() {
          super("EffekseerPass");
          this.needsSwap = false;
        }
        render(renderer, inputBuffer) {
          if (!efk.ready || !enabled) return;
          renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
          drawEffekseer(camera);
          renderer.resetState();
        }
      })();
    },
    dispose() {
      efk.context?.stopAll();
      texture.dispose();
    },
  };
}
