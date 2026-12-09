import { createGame } from "./game.js";
import { setupTouch, touchMarkup } from "./touch.js";
import { game as en } from "../../site/i18n/en.json";

const attr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;

// Strings are trusted page copy and may hold inline markup.
const html = (t) => `
  <canvas class="game-canvas" aria-label="${attr(t.canvas)}"></canvas>
  ${touchMarkup(t, attr)}
  <div class="hud">
    <div class="hud-stat hud-pos"><span class="hud-label">${t.position}</span><span class="hud-value" data-pos>–</span></div>
    <div class="hud-stat"><span class="hud-label">${t.lap}</span><span class="hud-value" data-lap>1/3</span></div>
    <div class="hud-stat"><span class="hud-label">${t.time}</span><span class="hud-value" data-time>0.0</span></div>
    <div class="hud-stat hud-best"><span class="hud-label">${t.best}</span><span class="hud-value" data-best>–</span></div>
    <button type="button" class="help-btn" data-help aria-expanded="false" aria-controls="game-help" aria-label="${attr(t.howTo)}">?</button>
    <button type="button" class="help-btn fs-btn" data-fs hidden aria-pressed="false" aria-label="${attr(t.enterFullscreen)}">⤢</button>
    <div class="sound">
      <button type="button" class="help-btn sound-btn" data-sound aria-pressed="true" aria-expanded="false" aria-controls="game-sound" aria-label="${attr(t.sound)}" title="${attr(t.soundHint)}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="sound-waves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/><path class="sound-off" d="M16 9l6 6m0-6l-6 6"/></svg></button>
      <div class="sound-menu" id="game-sound" role="group" aria-label="${attr(t.soundVolume)}" hidden>
        <label>${t.music}<input type="range" min="0" max="1" step="0.05" data-volume="music"></label>
        <label>${t.effects}<input type="range" min="0" max="1" step="0.05" data-volume="sfx"></label>
      </div>
    </div>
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
      <dt><kbd>M</kbd></dt><dd>${t.keySound}</dd>
      <dt><kbd>?</kbd></dt><dd>${t.keyHelp}</dd>
    </dl>
    <p class="help-touch">${t.touchHelp}</p>
    <button type="button" class="help-swap" data-swap aria-pressed="false">${t.swapHands}</button>
    <button type="button" class="help-close" data-help-close>${t.gotIt}</button>
  </div>
  <ol class="gates" aria-hidden="true"></ol>
  <p class="split" aria-live="polite" hidden></p>
  <canvas class="minimap" role="img" aria-label="${attr(t.map)}" width="160" height="160"></canvas>
  <div class="speedo" aria-hidden="true">
    <svg viewBox="0 0 120 84"><path class="speedo-track" d="M14 74 A50 50 0 1 1 106 74" pathLength="100"/><path class="speedo-fill" d="M14 74 A50 50 0 1 1 106 74" pathLength="100" stroke-dasharray="0 100"/></svg>
    <span data-kmh>0</span><small>km/h</small>
  </div>
  <div class="countdown" aria-live="assertive" hidden></div>
  <div class="mode" role="group" aria-label="${attr(t.look)}">
    <button type="button" data-mode="greybox">${t.greybox}</button>
    <button type="button" data-mode="art">${t.art}</button>
  </div>
  <button type="button" class="attract" data-attract hidden>${t.attract}</button>
  <div class="over" hidden>
    <p class="over-title">${t.finished}</p>
    <p class="over-place"></p>
    <ol class="podium"></ol>
    <p class="over-score"></p>
    <button type="button" data-restart>${t.raceAgain}</button>
  </div>
  <div class="loading">${t.loading}</div>
`;

// Track outline, fitted to the canvas once; cars are dots drawn on top every frame.
function createMinimap(canvas, course) {
  const ctx = canvas.getContext("2d");
  const pts = course.samples.filter((_, i) => i % 6 === 0).map((s) => s.p);
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const size = canvas.width;
  const scale = (size - 20) / Math.max(maxX - minX, maxZ - minZ);
  const ox = (size - (maxX - minX) * scale) / 2;
  const oz = (size - (maxZ - minZ) * scale) / 2;
  const at = (x, z) => [ox + (x - minX) * scale, oz + (z - minZ) * scale];
  const outline = new Path2D();
  pts.forEach((p, i) => outline[i ? "lineTo" : "moveTo"](...at(p.x, p.z)));
  outline.closePath();
  const start = at(course.gates[0].p.x, course.gates[0].p.z);
  return (state) => {
    ctx.clearRect(0, 0, size, size);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(23, 13, 38, 0.85)";
    ctx.lineWidth = 9;
    ctx.stroke(outline);
    ctx.strokeStyle = "rgba(255, 246, 236, 0.75)";
    ctx.lineWidth = 3.5;
    ctx.stroke(outline);
    ctx.fillStyle = "#fff6ec";
    ctx.fillRect(start[0] - 4, start[1] - 4, 8, 8);
    for (const r of state.rivals) {
      const [x, y] = at(r.x, r.z);
      ctx.fillStyle = hex(r.color);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const [px, py] = at(state.player.x, state.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-state.player.heading + Math.PI);
    ctx.fillStyle = "#ff5a1f";
    ctx.strokeStyle = "#fff6ec";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
}

// `strings` overrides the English copy key by key (see site/i18n/en.json "game").
// `assets` holds the folders the game loads from, relative to the page: { models, textures, effekseer }.
// Pages spell them out ("./models/" …) so build-locales.mjs can relocate them for /ca/ and /es/.
// fullscreenCta: false drops the "Play full screen" overlay on phones held upright (the home page's hero has
// its own Take the wheel button, which calls game.enterFullscreen() on touch screens).
export async function mountGame(root, { mode = "art", attract = false, strings = {}, assets = {}, carModel, fullscreenCta = true } = {}) {
  const t = { ...en, ...strings };
  const tenths = new Intl.NumberFormat(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt = (s) => (s ? tenths.format(s) : "–");
  const signed = (s) => `${s > 0 ? "+" : s < 0 ? "−" : "±"}${tenths.format(Math.abs(s))}`;
  root.classList.add("game");
  root.innerHTML = html(t);
  const canvas = root.querySelector("canvas");
  const params = new URLSearchParams(location.search);
  const rivals = params.has("rivals") ? Number(params.get("rivals")) : undefined;
  const game = await createGame(canvas, { mode: params.get("mode") ?? mode, attract: params.has("attract") ? params.get("attract") !== "0" : attract, assets, carModel, rivals });
  root.querySelector(".loading").remove();
  window.__game = game;
  // Sound is its own chunk; the AudioContext waits for the first tap or key (see audio.js).
  import("./audio.js")
    .then(({ createAudio }) => (game.audio = createAudio(root, game, { sampleUrl: new URL("../audio/engine-loop.wav", new URL(assets.models ?? "./models/", location.href)).href })))
    .catch((error) => console.warn("audio did not load; playing without sound", error));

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
  // Without the overlay (the home page), a finger on the game is usually scrolling past it: only a mouse
  // click takes the wheel there; on touch the hero's button does.
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" && !fullscreenCta) return;
    takeWheel();
  });

  const help = $(".help");
  const helpButton = $("[data-help]");
  const setHelp = (open) => {
    help.hidden = !open;
    helpButton.setAttribute("aria-expanded", String(open));
  };
  const touch = setupTouch(root, game, t, {
    cta: fullscreenCta,
    onTouchStart: () => {
      takeWheel();
      setHelp(false);
    },
  });
  const touchy = window.matchMedia("(any-pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  root.classList.toggle("has-touch", touchy);
  root.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || root.classList.contains("has-touch")) return;
    root.classList.add("has-touch");
    touch.sync();
  });
  touch.sync();
  game.enterFullscreen = touch.enter;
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
  const pos = $("[data-pos]");
  const kmh = $("[data-kmh]");
  const arc = $(".speedo-fill");
  const split = $(".split");
  const countdown = $(".countdown");
  const drawMap = createMinimap($(".minimap"), game.course);
  let shownSplit = null;
  let goUntil = 0;
  let lastCount = 0;

  function showPodium(s) {
    const rows = s.podium ?? [];
    const me = rows.find((r) => r.you);
    $(".over-place").textContent = me ? fill(t.place, { place: me.place, total: rows.length }) : "";
    $(".podium").innerHTML = rows.map((r) => `<li class="${r.you ? "is-you" : ""}" style="--car:${hex(r.color)}"><span class="podium-place">${r.place}</span><span class="podium-name">${r.you ? t.you : r.name}</span><span class="podium-time">${r.time ? `${fmt(r.time)} s` : t.stillRacing}</span></li>`).join("");
    $(".over-score").textContent = fill(t.score, { laps: s.laps, time: fmt(s.elapsed), best: fmt(s.bestLap), bricks: s.bricksDown });
  }

  game.onUpdate((s) => {
    lap.textContent = `${s.lap}/${s.laps}`;
    time.textContent = tenths.format(s.lapTime);
    best.textContent = fmt(s.bestLap);
    pos.textContent = `${s.position}/${s.racers}`;
    kmh.textContent = s.kmh;
    arc.setAttribute("stroke-dasharray", `${Math.min(100, (s.kmh / 150) * 100).toFixed(1)} 100`);
    dots.forEach((d, i) => {
      const passed = s.finished || (i > 0 && (s.gate === 0 || i < s.gate));
      d.className = passed ? "done" : i === s.gate ? "next" : "";
    });
    const now = performance.now();
    const count = Math.ceil(s.countdown);
    if (count > 0) {
      if (count !== lastCount) countdown.textContent = count;
      countdown.hidden = false;
      goUntil = now + 700;
    } else if (lastCount > 0 || now < goUntil) {
      countdown.textContent = t.go;
      countdown.hidden = now >= goUntil;
    } else countdown.hidden = true;
    lastCount = count;
    if (s.split && s.split !== shownSplit && !s.autopilot) {
      shownSplit = s.split;
      const { gate, time: at, delta } = s.split;
      split.innerHTML = `${fill(t.gate, { n: gate === 0 ? s.gates : gate })} · ${fmt(at)}${delta === null ? "" : ` <b class="${delta <= 0 ? "ahead" : "behind"}">${signed(delta)}</b>`}`;
      split.hidden = false;
    }
    if (shownSplit && s.elapsed - shownSplit.at > 2.5) split.hidden = true;
    drawMap(s);
    attractBadge.hidden = !s.autopilot;
    root.classList.toggle("is-attract", s.autopilot);
    if (s.finished && over.hidden && !s.autopilot) {
      over.hidden = false;
      showPodium(s);
    }
  });
  return game;
}
