import { createGame } from "./game.js";
import { game as en } from "../../site/i18n/en.json";

const attr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

// Strings are trusted page copy (site/i18n/*.json) and may hold inline markup.
const html = (t) => `
  <canvas class="game-canvas" aria-label="${attr(t.canvas)}"></canvas>
  <div class="hud">
    <div class="hud-stat"><span class="hud-label">${t.lap}</span><span class="hud-value" data-lap>1/3</span></div>
    <div class="hud-stat"><span class="hud-label">${t.time}</span><span class="hud-value" data-time>0.0</span></div>
    <div class="hud-stat hud-best"><span class="hud-label">${t.best}</span><span class="hud-value" data-best>–</span></div>
    <button type="button" class="help-btn" data-help aria-expanded="false" aria-controls="game-help" aria-label="${attr(t.howTo)}">?</button>
  </div>
  <div class="help" id="game-help" role="dialog" aria-label="${attr(t.howTo)}" hidden>
    <p class="help-title">${t.howTo}</p>
    <p class="help-goal">${t.goal}</p>
    <dl class="keys">
      <dt><kbd>W</kbd><kbd>↑</kbd></dt><dd>${t.keyAccelerate}</dd>
      <dt><kbd>S</kbd><kbd>↓</kbd></dt><dd>${t.keyBrake}</dd>
      <dt><kbd>A</kbd><kbd>D</kbd><kbd>←</kbd><kbd>→</kbd></dt><dd>${t.keySteer}</dd>
      <dt><kbd>${t.keySpace}</kbd></dt><dd>${t.keyDrift}</dd>
      <dt><kbd>R</kbd></dt><dd>${t.keyReset}</dd>
      <dt><kbd>?</kbd></dt><dd>${t.keyHelp}</dd>
    </dl>
    <p class="help-touch">${t.touchHelp}</p>
    <button type="button" class="help-close" data-help-close>${t.gotIt}</button>
  </div>
  <ol class="gates" aria-hidden="true"></ol>
  <div class="speedo" aria-hidden="true"><span data-kmh>0</span><small>km/h</small></div>
  <div class="mode" role="group" aria-label="${attr(t.look)}">
    <button type="button" data-mode="greybox">${t.greybox}</button>
    <button type="button" data-mode="art">${t.art}</button>
  </div>
  <button type="button" class="attract" data-attract hidden>${t.attract}</button>
  <div class="touch" role="group" aria-label="${attr(t.touchControls)}">
    <div class="touch-steer">
      <button type="button" data-hold="steer:1" aria-label="${attr(t.steerLeft)}">◀</button>
      <button type="button" data-hold="steer:-1" aria-label="${attr(t.steerRight)}">▶</button>
    </div>
    <div class="touch-pedals">
      <button type="button" class="drift" data-hold="drift:1" aria-label="${attr(t.drift)}">${t.drift}</button>
      <button type="button" class="brake" data-hold="forward:-1" aria-label="${attr(t.brake)}">▼</button>
      <button type="button" class="gas" data-hold="forward:1" aria-label="${attr(t.accelerate)}">▲</button>
    </div>
  </div>
  <div class="over" hidden>
    <p class="over-title">${t.finished}</p>
    <p class="over-score"></p>
    <button type="button" data-restart>${t.raceAgain}</button>
  </div>
  <div class="loading">${t.loading}</div>
`;

// `strings` overrides the English copy key by key (see site/i18n/en.json "game").
// `carModel` is resolved against the page, so pages in a subfolder pass their own path.
export async function mountGame(root, { mode = "art", attract = false, strings = {}, carModel } = {}) {
  const t = { ...en, ...strings };
  const tenths = new Intl.NumberFormat(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt = (s) => (s ? tenths.format(s) : "–");
  root.classList.add("game");
  root.innerHTML = html(t);
  const canvas = root.querySelector("canvas");
  const params = new URLSearchParams(location.search);
  const game = await createGame(canvas, { mode: params.get("mode") ?? mode, attract: params.has("attract") ? params.get("attract") !== "0" : attract, carModel });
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
  const help = $(".help");
  const helpButton = $("[data-help]");
  const setHelp = (open) => {
    help.hidden = !open;
    helpButton.setAttribute("aria-expanded", String(open));
  };
  helpButton.addEventListener("click", (e) => {
    e.stopPropagation();
    setHelp(help.hidden);
  });
  $("[data-help-close]").addEventListener("click", () => setHelp(false));
  help.addEventListener("pointerdown", (e) => e.stopPropagation());
  window.addEventListener("keydown", (e) => {
    if (e.key === "?") setHelp(help.hidden);
    else if (e.key === "Escape" && !help.hidden) setHelp(false);
  });
  canvas.addEventListener("pointerdown", () => setHelp(false));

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
    time.textContent = tenths.format(s.lapTime);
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
      over.querySelector(".over-score").textContent = fill(t.score, { laps: s.laps, time: tenths.format(s.elapsed), best: fmt(s.bestLap), bricks: s.bricksDown });
    }
  });
  return game;
}
