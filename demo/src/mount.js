import { createGame } from "./game.js";

const html = `
  <canvas class="game-canvas" aria-label="Brick Rally: race a brick car around an island"></canvas>
  <div class="hud">
    <div class="hud-stat"><span class="hud-label">Lap</span><span class="hud-value" data-lap>1/3</span></div>
    <div class="hud-stat"><span class="hud-label">Time</span><span class="hud-value" data-time>0.0</span></div>
    <div class="hud-stat hud-best"><span class="hud-label">Best</span><span class="hud-value" data-best>–</span></div>
  </div>
  <ol class="gates" aria-hidden="true"></ol>
  <div class="speedo" aria-hidden="true"><span data-kmh>0</span><small>km/h</small></div>
  <div class="mode" role="group" aria-label="Look">
    <button type="button" data-mode="greybox">Grey boxes</button>
    <button type="button" data-mode="art">With art</button>
  </div>
  <button type="button" class="attract" data-attract hidden>Autopilot is driving · <strong>press any key or tap to take the wheel</strong></button>
  <div class="touch" role="group" aria-label="Touch controls">
    <div class="touch-steer">
      <button type="button" data-hold="steer:1" aria-label="Steer left">◀</button>
      <button type="button" data-hold="steer:-1" aria-label="Steer right">▶</button>
    </div>
    <div class="touch-pedals">
      <button type="button" class="drift" data-hold="drift:1" aria-label="Drift">Drift</button>
      <button type="button" class="brake" data-hold="forward:-1" aria-label="Brake and reverse">▼</button>
      <button type="button" class="gas" data-hold="forward:1" aria-label="Accelerate">▲</button>
    </div>
  </div>
  <div class="over" hidden>
    <p class="over-title">Finished</p>
    <p class="over-score"></p>
    <button type="button" data-restart>Race again</button>
  </div>
  <div class="loading">Building the island…</div>
`;

const fmt = (s) => (s ? s.toFixed(1) : "–");

export async function mountGame(root, { mode = "art", attract = false } = {}) {
  root.classList.add("game");
  root.innerHTML = html;
  const canvas = root.querySelector("canvas");
  const params = new URLSearchParams(location.search);
  const game = await createGame(canvas, { mode: params.get("mode") ?? mode, attract: params.has("attract") ? params.get("attract") !== "0" : attract });
  root.querySelector(".loading").remove();
  window.__game = game;

  const $ = (sel) => root.querySelector(sel);
  const gates = $(".gates");
  gates.innerHTML = Array.from({ length: game.state.gates }, () => "<li></li>").join("");
  const dots = [...gates.children];
  const over = $(".over");
  const attractBadge = $("[data-attract]");
  const modeButtons = root.querySelectorAll("[data-mode]");
  const syncMode = () => modeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === game.state.mode)));
  syncMode();
  modeButtons.forEach((b) => b.addEventListener("click", () => {
    game.setMode(b.dataset.mode);
    syncMode();
  }));
  const takeWheel = () => {
    if (!game.state.autopilot) return;
    game.setAutopilot(false);
    game.restart();
  };
  attractBadge.addEventListener("click", takeWheel);
  canvas.addEventListener("pointerdown", takeWheel);

  const touchy = window.matchMedia("(any-pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  root.classList.toggle("has-touch", touchy);
  root.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") root.classList.add("has-touch");
  });

  root.querySelectorAll("[data-hold]").forEach((b) => {
    const [axis, value] = b.dataset.hold.split(":");
    const set = (on) => {
      b.toggleAttribute("data-on", on);
      game.setInput({ [axis]: on ? (axis === "drift" ? true : Number(value)) : axis === "drift" ? false : 0 });
    };
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
      set(true);
    });
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => set(false));
  });
  $("[data-restart]").addEventListener("click", () => {
    over.hidden = true;
    game.restart();
  });

  const lap = $("[data-lap]");
  const time = $("[data-time]");
  const best = $("[data-best]");
  const kmh = $("[data-kmh]");
  game.onUpdate((s) => {
    lap.textContent = `${s.lap}/${s.laps}`;
    time.textContent = s.lapTime.toFixed(1);
    best.textContent = fmt(s.bestLap);
    kmh.textContent = s.kmh;
    dots.forEach((d, i) => {
      const passed = s.finished || (i > 0 && (s.gate === 0 || i < s.gate));
      d.className = passed ? "done" : i === s.gate ? "next" : "";
    });
    attractBadge.hidden = !s.autopilot;
    root.classList.toggle("is-attract", s.autopilot);
    if (s.finished && over.hidden && !s.autopilot) {
      over.hidden = false;
      over.querySelector(".over-score").textContent = `${s.laps} laps in ${s.elapsed.toFixed(1)} s · best lap ${fmt(s.bestLap)} s · ${s.bricksDown} bricks down`;
    }
  });
  return game;
}
