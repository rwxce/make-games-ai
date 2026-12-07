import { createGame } from "./game.js";

const html = `
  <canvas class="game-canvas" aria-label="Brick Rush: drive the car into the brick wall"></canvas>
  <div class="hud">
    <div class="hud-stat"><span class="hud-label">Bricks</span><span class="hud-value" data-bricks>0</span></div>
    <div class="hud-stat"><span class="hud-label">Time</span><span class="hud-value" data-time>45</span></div>
  </div>
  <div class="mode" role="group" aria-label="Look">
    <button type="button" data-mode="greybox">Grey boxes</button>
    <button type="button" data-mode="art">With art</button>
  </div>
  <div class="touch" aria-hidden="true">
    <div class="touch-steer"><button type="button" data-hold="steer:1">◀</button><button type="button" data-hold="steer:-1">▶</button></div>
    <div class="touch-pedals"><button type="button" data-hold="forward:-1">▼</button><button type="button" data-hold="forward:1">▲</button></div>
  </div>
  <div class="over" hidden><p class="over-title">Time</p><p class="over-score"></p><button type="button" data-restart>Play again</button></div>
  <div class="loading">Loading the bricks…</div>
`;

export async function mountGame(root, { mode = "art" } = {}) {
  root.classList.add("game");
  root.innerHTML = html;
  const canvas = root.querySelector("canvas");
  const params = new URLSearchParams(location.search);
  const game = await createGame(canvas, { mode: params.get("mode") ?? mode });
  root.querySelector(".loading").remove();
  window.__game = game;

  const bricks = root.querySelector("[data-bricks]");
  const time = root.querySelector("[data-time]");
  const over = root.querySelector(".over");
  const modeButtons = root.querySelectorAll("[data-mode]");
  const syncMode = () => modeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === game.state.mode)));
  syncMode();
  modeButtons.forEach((b) => b.addEventListener("click", () => {
    game.setMode(b.dataset.mode);
    syncMode();
  }));

  root.querySelectorAll("[data-hold]").forEach((b) => {
    const [axis, value] = b.dataset.hold.split(":");
    const set = (on) => game.setInput({ [axis]: on ? Number(value) : 0 });
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => set(false));
  });
  root.querySelector("[data-restart]").addEventListener("click", () => game.restart());

  game.onUpdate((s) => {
    bricks.textContent = `${s.bricksDown}/${s.total}`;
    time.textContent = Math.ceil(s.timeLeft);
    if (s.over && over.hidden) {
      over.hidden = false;
      over.querySelector(".over-score").textContent = `${s.bricksDown} bricks down`;
    }
  });
  return game;
}
