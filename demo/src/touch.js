// Phone and tablet controls: a floating joystick under the left thumb, pedals and Drift under the right,
// and a full screen mode that turns the phone sideways where the browser allows it.
// Every control tracks its own pointerId, so steering, throttle and drift work at the same time.

const DEAD_ZONE = 0.1;
const CURVE = 1.5; // >1 softens small corrections near the centre; full lock is still at the edge
const LEFTY_KEY = "brick-rally:lefty";

const buzz = (ms) => {
  try {
    navigator.vibrate?.(ms);
  } catch {}
};

// Stick deflection (-1..1, right positive) to game steer (-1..1, left positive).
export function stickToSteer(x) {
  const a = Math.min(1, Math.abs(x));
  if (a < DEAD_ZONE) return 0;
  return -Math.sign(x) * ((a - DEAD_ZONE) / (1 - DEAD_ZONE)) ** CURVE;
}

export const touchMarkup = (t, attr) => `
  <div class="touch" role="group" aria-label="${attr(t.touchControls)}">
    <div class="stick-zone" data-stick aria-label="${attr(t.stick)}" role="application">
      <div class="stick-base"><div class="stick-knob"></div></div>
    </div>
    <div class="pedals">
      <button type="button" class="drift" data-drift aria-label="${attr(t.drift)}">${t.drift}</button>
      <button type="button" class="brake" data-pedal="-1" aria-label="${attr(t.brake)}">▼</button>
      <button type="button" class="gas" data-pedal="1" aria-label="${attr(t.accelerate)}">▲</button>
    </div>
  </div>
  <div class="fs-cta" data-fs-cta hidden>
    <button type="button" class="fs-go" data-fs-enter>${t.fullscreen}</button>
    <button type="button" class="fs-skip" data-fs-skip>${t.playHere}</button>
  </div>
  <div class="fs-rotate" data-fs-rotate hidden>
    <span class="fs-phone" aria-hidden="true"></span>
    <p class="fs-rotate-title">${t.rotate}</p>
    <p class="fs-ios" data-fs-ios hidden>${t.iosHint}</p>
    <button type="button" data-fs-rotate-ok>${t.gotIt}</button>
  </div>`;

export function setupTouch(root, game, t, { onTouchStart }) {
  const $ = (sel) => root.querySelector(sel);
  const setInput = (next) => game.setInput(next);

  // ---- Left thumb: floating joystick -------------------------------------------------------------
  const zone = $("[data-stick]");
  const base = $(".stick-base");
  const knob = $(".stick-knob");
  let stick = null; // { id, ox, oy, r }
  const radius = () => Math.max(42, Math.min(68, root.clientHeight * 0.13));
  const local = (e) => {
    const r = zone.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  zone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    onTouchStart();
    if (stick) return;
    const [x, y] = local(e);
    stick = { id: e.pointerId, ox: x, oy: y, r: radius() };
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {}
    root.classList.add("is-steering");
    base.style.setProperty("--r", `${stick.r}px`);
    base.style.left = `${x}px`;
    base.style.top = `${y}px`;
    knob.style.translate = "0 0";
    buzz(6);
  });
  zone.addEventListener("pointermove", (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    let [x, y] = local(e);
    let dx = x - stick.ox;
    let dy = y - stick.oy;
    // Past the rim the base follows the thumb, so coming back to centre never needs a long slide.
    const far = Math.hypot(dx, dy);
    const max = stick.r * 1.25;
    if (far > max) {
      stick.ox += (dx / far) * (far - max);
      stick.oy += (dy / far) * (far - max);
      base.style.left = `${stick.ox}px`;
      base.style.top = `${stick.oy}px`;
      dx = x - stick.ox;
      dy = y - stick.oy;
    }
    const d = Math.hypot(dx, dy);
    const k = d > stick.r ? stick.r / d : 1;
    knob.style.translate = `${dx * k}px ${dy * k}px`;
    setInput({ steer: stickToSteer(dx / stick.r) });
  });
  const releaseStick = (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    stick = null;
    root.classList.remove("is-steering");
    base.style.left = base.style.top = "";
    knob.style.translate = "";
    setInput({ steer: 0 });
  };
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) zone.addEventListener(ev, releaseStick);

  // ---- Right thumb: pedals (a thumb can slide between ▲ and ▼) and Drift -------------------------
  const pedals = [...root.querySelectorAll("[data-pedal]")];
  const pressed = new Map(); // pointerId -> pedal element or null
  const pedalAt = (x, y) => pedals.find((p) => {
    const r = p.getBoundingClientRect();
    return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6;
  }) ?? null;
  const syncPedals = () => {
    const on = new Set(pressed.values());
    for (const p of pedals) p.toggleAttribute("data-on", on.has(p));
    // Brake wins when both pedals are held.
    setInput({ forward: on.has(pedals.find((p) => p.dataset.pedal === "-1")) ? -1 : on.has(pedals.find((p) => p.dataset.pedal === "1")) ? 1 : 0 });
  };
  for (const p of pedals) {
    p.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onTouchStart();
      try {
        p.setPointerCapture(e.pointerId);
      } catch {}
      pressed.set(e.pointerId, p);
      buzz(10);
      syncPedals();
    });
    p.addEventListener("pointermove", (e) => {
      if (!pressed.has(e.pointerId)) return;
      const now = pedalAt(e.clientX, e.clientY);
      if (now === pressed.get(e.pointerId)) return;
      pressed.set(e.pointerId, now);
      if (now) buzz(8);
      syncPedals();
    });
    const up = (e) => {
      if (!pressed.delete(e.pointerId)) return;
      syncPedals();
    };
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) p.addEventListener(ev, up);
  }
  const drift = $("[data-drift]");
  let driftId = null;
  drift.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onTouchStart();
    try {
      drift.setPointerCapture(e.pointerId);
    } catch {}
    driftId = e.pointerId;
    drift.toggleAttribute("data-on", true);
    buzz(14);
    setInput({ drift: true });
  });
  const driftUp = (e) => {
    if (e.pointerId !== driftId) return;
    driftId = null;
    drift.toggleAttribute("data-on", false);
    setInput({ drift: false });
  };
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) drift.addEventListener(ev, driftUp);
  for (const b of [drift, ...pedals]) b.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- No scrolling, pinch-zoom or double-tap zoom while a thumb is on the game ------------------
  const playing = () => root.classList.contains("is-fs") || document.body.classList.contains("play-page");
  root.addEventListener("touchmove", (e) => {
    if (e.target.closest(".help")) return;
    if (playing() || e.target.closest(".touch")) e.preventDefault();
  }, { passive: false });
  for (const ev of ["gesturestart", "gesturechange", "dblclick"]) root.addEventListener(ev, (e) => e.preventDefault());

  // ---- Left-handed: swap the two sides -----------------------------------------------------------
  let lefty = false;
  try {
    lefty = localStorage.getItem(LEFTY_KEY) === "1";
  } catch {}
  const swap = $("[data-swap]");
  const syncLefty = () => {
    root.classList.toggle("is-lefty", lefty);
    swap?.setAttribute("aria-pressed", String(lefty));
  };
  syncLefty();
  swap?.addEventListener("click", () => {
    lefty = !lefty;
    try {
      localStorage.setItem(LEFTY_KEY, lefty ? "1" : "0");
    } catch {}
    syncLefty();
  });

  // ---- Full screen and landscape -----------------------------------------------------------------
  const cta = $("[data-fs-cta]");
  const rotate = $("[data-fs-rotate]");
  const ios = $("[data-fs-ios]");
  const fsButton = $("[data-fs]");
  const portrait = window.matchMedia("(orientation: portrait)");
  const standalone = window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
  const canFullscreen = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const fsElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
  let pseudo = false;
  let skipped = false;
  let rotateDismissed = false;

  const sync = () => {
    const real = fsElement() === root;
    const on = real || pseudo;
    const touch = root.classList.contains("has-touch");
    root.classList.toggle("is-fs", on);
    root.classList.toggle("is-pseudo-fs", pseudo);
    document.documentElement.classList.toggle("game-fs", on);
    cta.hidden = !(touch && portrait.matches && !on && !skipped && !standalone);
    rotate.hidden = !(on && portrait.matches && !rotateDismissed);
    ios.hidden = !pseudo || standalone;
    fsButton.hidden = !touch && !on;
    fsButton.textContent = on ? "✕" : "⤢";
    fsButton.setAttribute("aria-label", on ? t.exitFullscreen : t.enterFullscreen);
    fsButton.setAttribute("aria-pressed", String(on));
    if (!on) rotateDismissed = false;
  };

  async function enter() {
    onTouchStart();
    let real = false;
    if (canFullscreen()) {
      try {
        await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen());
        real = true;
      } catch {}
    }
    if (real) {
      try {
        await screen.orientation.lock("landscape");
      } catch {}
    } else pseudo = true;
    sync();
  }
  async function exit() {
    pseudo = false;
    try {
      screen.orientation?.unlock?.();
    } catch {}
    if (fsElement()) {
      try {
        await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
      } catch {}
    }
    sync();
  }

  $("[data-fs-enter]").addEventListener("click", enter);
  $("[data-fs-skip]").addEventListener("click", () => {
    skipped = true;
    onTouchStart();
    sync();
  });
  $("[data-fs-rotate-ok]").addEventListener("click", () => {
    rotateDismissed = true;
    sync();
  });
  fsButton.addEventListener("click", (e) => {
    e.stopPropagation();
    (root.classList.contains("is-fs") ? exit : enter)();
  });
  for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(ev, sync);
  portrait.addEventListener("change", sync);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pseudo && $(".help").hidden) exit();
  });

  return { sync, enter, exit };
}
