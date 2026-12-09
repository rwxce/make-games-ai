// Brick Rally's sound, all made with the Web Audio API: no sample files (except the optional engine variant c),
// nothing to license, nothing to download.
// mount.js imports this file on its own (a separate chunk) once the game is on screen; the AudioContext itself is
// only created on the first tap, click or game key, because browsers (iOS Safari above all) refuse to start audio
// without a user gesture.
//
// - The engine (engine-sound.js): exhaust pulses of a 4-cylinder through a 5-speed box; rivals get the same,
//   darker and quieter, panned left/right and fading with distance (only the nearest ones get a voice).
// - Tyres: band-passed noise that squeals with sideways slip.
// - One-shots on the game's events (game.on): 5-4-3-2-1-GO, lines, laps, the finish (by podium place), the wall,
//   bricks, turbo, water, knocks and respawns.
// - Music: a small step sequencer (bass, arpeggio, lead, drums) that ducks under the big effects.
//
// Every patch takes the context and a start time, so the same code renders live and into an OfflineAudioContext
// (renderOffline: playtests can't capture sound, so they mix the event log to a WAV instead).

import { createEngineVoice, createRevs, DEFAULT_ENGINE, ENGINE_LEVEL, ENGINES, prepareEngine } from "./engine-sound.js";

const PREFS_KEY = "brick-rally-audio";
const DEFAULTS = { muted: false, music: 0.6, sfx: 0.9 };
const MIN_GAP = { hit: 0.12, brick: 0.035, crash: 0.6, splash: 0.45, boost: 0.25, count: 0.3 };
const RIVAL_VOICES = { desktop: 3, coarse: 1 };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

// ---------------------------------------------------------------------------------------------------------------
// Patches. `m` is a mixer from createMixer (context, buses, shared noise); `t` is the context time to start at.

function createMixer(ctx, prefs, destination = ctx.destination) {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 8;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.2;
  const master = ctx.createGain();
  master.connect(compressor).connect(destination);
  const sfx = ctx.createGain();
  sfx.connect(master);
  const music = ctx.createGain();
  const duck = ctx.createGain();
  music.connect(duck).connect(master);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = seed / 1073741823.5 - 1;
  }
  let rngSeed = 7;
  const rng = () => {
    rngSeed = (rngSeed * 16807) % 2147483647;
    return rngSeed / 2147483647;
  };
  const m = { ctx, master, sfx, music, duck, noise, rng };
  m.setVolumes = (p, t = ctx.currentTime) => {
    sfx.gain.setTargetAtTime(p.sfx, t, 0.03);
    music.gain.setTargetAtTime(p.music * 0.9, t, 0.03);
  };
  m.setVolumes(prefs, 0);
  m.duckMusic = (t, depth = 0.4, hold = 0.35) => {
    duck.gain.cancelScheduledValues(t);
    duck.gain.setTargetAtTime(depth, t, 0.03);
    duck.gain.setTargetAtTime(1, t + hold, 0.25);
  };
  return m;
}

function envelope(param, t, attack, peak, decay) {
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(m, out, { type = "sine", f, f2, t, a = 0.005, d = 0.2, gain = 0.3, cutoff }) {
  const { ctx } = m;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  const g = ctx.createGain();
  envelope(g.gain, t, a, gain, d);
  if (cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.frequency.value = cutoff;
    osc.connect(lp).connect(g);
  } else osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + a + d + 0.05);
}

function noise(m, out, { t, a = 0.005, d = 0.2, gain = 0.3, filter = "bandpass", f = 1000, f2, q = 1 }) {
  const { ctx } = m;
  const src = ctx.createBufferSource();
  src.buffer = m.noise;
  src.loop = true;
  const bq = ctx.createBiquadFilter();
  bq.type = filter;
  bq.Q.value = q;
  bq.frequency.setValueAtTime(f, t);
  if (f2) bq.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  const g = ctx.createGain();
  envelope(g.gain, t, a, gain, d);
  src.connect(bq).connect(g).connect(out);
  src.start(t, m.rng() * 1.5);
  src.stop(t + a + d + 0.05);
}

const note = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note → Hz

function bell(m, out, t, n, gain = 0.2, d = 0.6) {
  tone(m, out, { f: note(n), t, d, gain });
  tone(m, out, { f: note(n) * 2.76, t, d: d * 0.4, gain: gain * 0.25 });
  tone(m, out, { type: "triangle", f: note(n + 12), t, d: d * 0.3, gain: gain * 0.2 });
}

// One-shots. Each takes (m, out, t, opts) and returns how hard to duck the music (0 = not at all).
export const SOUNDS = {
  count(m, out, t) {
    tone(m, out, { type: "square", f: 660, t, d: 0.16, gain: 0.16, cutoff: 3000 });
    tone(m, out, { type: "triangle", f: 660, t, d: 0.22, gain: 0.2 });
    return 0.6;
  },
  go(m, out, t) {
    tone(m, out, { type: "square", f: 1320, t, d: 0.55, gain: 0.16, cutoff: 4000 });
    tone(m, out, { type: "triangle", f: 1320, t, d: 0.6, gain: 0.22 });
    tone(m, out, { type: "triangle", f: 660, t, d: 0.5, gain: 0.12 });
    return 0.5;
  },
  gate(m, out, t) {
    bell(m, out, t, 88, 0.16, 0.45); // E6
    bell(m, out, t + 0.07, 95, 0.14, 0.6); // B6
    return 0;
  },
  lap(m, out, t) {
    [84, 88, 91, 96].forEach((n, i) => tone(m, out, { type: "triangle", f: note(n), t: t + i * 0.085, d: 0.28, gain: 0.2 }));
    bell(m, out, t + 0.34, 100, 0.16, 0.9);
    return 0.45;
  },
  finish(m, out, t, { place = 1 } = {}) {
    if (place === 1) {
      [67, 72, 76, 79].forEach((n, i) => tone(m, out, { type: "square", f: note(n), t: t + i * 0.12, d: 0.2, gain: 0.1, cutoff: 3500 }));
      for (const n of [72, 76, 79, 84]) {
        tone(m, out, { type: "square", f: note(n), t: t + 0.5, a: 0.02, d: 1.4, gain: 0.07, cutoff: 3000 });
        tone(m, out, { type: "triangle", f: note(n), t: t + 0.5, a: 0.02, d: 1.6, gain: 0.1 });
      }
      bell(m, out, t + 0.5, 96, 0.14, 1.4);
    } else if (place <= 3) {
      [67, 72, 76].forEach((n, i) => tone(m, out, { type: "triangle", f: note(n), t: t + i * 0.13, d: 0.25, gain: 0.2 }));
      for (const n of [72, 76, 79]) tone(m, out, { type: "triangle", f: note(n), t: t + 0.42, a: 0.02, d: 1.0, gain: 0.12 });
    } else {
      // Fourth: the sad trombone, more or less.
      [67, 66, 65].forEach((n, i) => tone(m, out, { type: "sawtooth", f: note(n), t: t + i * 0.32, a: 0.03, d: 0.3, gain: 0.12, cutoff: 1400 }));
      tone(m, out, { type: "sawtooth", f: note(64), f2: note(62), t: t + 0.96, a: 0.03, d: 0.9, gain: 0.12, cutoff: 1100 });
    }
    return 0.25;
  },
  // The wall goes: a crunch, a low boom and a rattle of bricks.
  crash(m, out, t, { gain = 1 } = {}) {
    noise(m, out, { t, d: 0.75, gain: 0.8 * gain, filter: "lowpass", f: 2600, f2: 260, q: 0.7 });
    tone(m, out, { f: 120, f2: 36, t, d: 0.45, gain: 0.85 * gain });
    for (let i = 0; i < 7; i++) noise(m, out, { t: t + 0.03 + m.rng() * 0.35, d: 0.05 + m.rng() * 0.05, gain: 0.35 * gain, f: 700 + m.rng() * 1100, q: 7 });
    return 0.35;
  },
  brick(m, out, t, { gain = 1 } = {}) {
    noise(m, out, { t, d: 0.06, gain: 0.3 * gain, f: 800 + m.rng() * 1000, q: 8 });
    tone(m, out, { type: "triangle", f: 300 + m.rng() * 200, f2: 160, t, d: 0.08, gain: 0.12 * gain });
    return 0;
  },
  boost(m, out, t, { gain = 1 } = {}) {
    noise(m, out, { t, a: 0.06, d: 0.6, gain: 0.6 * gain, f: 300, f2: 3800, q: 1.4 });
    tone(m, out, { type: "sawtooth", f: 160, f2: 700, t, a: 0.05, d: 0.45, gain: 0.07 * gain, cutoff: 2200 });
    return gain > 0.6 ? 0.55 : 0;
  },
  splash(m, out, t, { gain = 1 } = {}) {
    noise(m, out, { t, a: 0.01, d: 0.5, gain: 0.7 * gain, filter: "lowpass", f: 2200, f2: 380, q: 0.8 });
    noise(m, out, { t, a: 0.01, d: 0.25, gain: 0.25 * gain, filter: "highpass", f: 3200, q: 0.7 });
    for (let i = 0; i < 4; i++) {
      const f = 400 + m.rng() * 500;
      tone(m, out, { f, f2: f * 1.9, t: t + 0.05 + m.rng() * 0.3, d: 0.06, gain: 0.08 * gain });
    }
    return 0;
  },
  hit(m, out, t, { strength = 0.5 } = {}) {
    const s = clamp(strength, 0.15, 1);
    tone(m, out, { f: 100, f2: 44, t, d: 0.22, gain: 0.55 * s });
    noise(m, out, { t, d: 0.12, gain: 0.35 * s, filter: "lowpass", f: 700, q: 0.7 });
    return 0;
  },
  respawn(m, out, t) {
    tone(m, out, { type: "triangle", f: 320, f2: 960, t, d: 0.28, gain: 0.18 });
    tone(m, out, { type: "sine", f: 640, f2: 1920, t: t + 0.06, d: 0.24, gain: 0.08 });
    return 0;
  },
};

// Tyre squeal: narrow band of noise plus a wobbling whine, gain follows sideways slip.
// Reverse gear whine: straight-cut reverse gears sing, rising with speed. A sawtooth through a resonant band.
function createReverse(m, out) {
  const { ctx } = m;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(out);
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.value = 260;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 3;
  band.frequency.value = 520;
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 9;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = 4;
  wobble.connect(wobbleDepth).connect(osc.frequency);
  osc.connect(band).connect(g);
  for (const o of [osc, wobble]) o.start(0);
  return {
    // amount 0..1 (0 when not reversing), speed in m/s
    set(amount, speed, t) {
      const f = 240 + Math.min(12, speed) * 60;
      osc.frequency.setTargetAtTime(f, t, 0.05);
      band.frequency.setTargetAtTime(f * 2, t, 0.05);
      g.gain.setTargetAtTime(amount * 0.05, t, amount > 0 ? 0.06 : 0.1);
    },
    stop() {
      for (const o of [osc, wobble]) o.stop();
    },
  };
}

function createSqueal(m, out) {
  const { ctx } = m;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(out);
  const src = ctx.createBufferSource();
  src.buffer = m.noise;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1900;
  band.Q.value = 9;
  src.connect(band).connect(g);
  const whine = ctx.createOscillator();
  whine.frequency.value = 1150;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 7;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 35;
  lfo.connect(lfoDepth).connect(whine.frequency);
  const whineGain = ctx.createGain();
  whineGain.gain.value = 0.06;
  whine.connect(whineGain).connect(g);
  for (const s of [src, whine, lfo]) s.start(0);
  return {
    set(amount, t) {
      g.gain.setTargetAtTime(amount * 0.3, t, amount > 0 ? 0.04 : 0.09);
      band.frequency.setTargetAtTime(1700 + amount * 500, t, 0.1);
    },
    stop() {
      for (const s of [src, whine, lfo]) s.stop();
    },
  };
}

// Music: 8 bars at 126 BPM in C major (C G Am F C G F G), 16 steps a bar. Bass on eighths, a quiet square
// arpeggio, a pentatonic lead every other pass, kick/snare/hats. ~15 s, then it loops.
const BPM = 126;
const STEP = 60 / BPM / 4;
const CHORDS = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50], [41, 45, 48], [43, 47, 50]];
const LEAD = [
  [0, 76], [3, 79], [6, 81], [8, 79], [12, 76], [14, 74],
  [16, 74], [19, 76], [22, 79], [24, 74], [28, 71],
  [32, 72], [35, 76], [38, 81], [40, 79], [44, 76],
  [48, 77], [51, 76], [54, 74], [56, 72], [60, 74],
  [64, 76], [67, 79], [70, 84], [72, 81], [76, 79],
  [80, 74], [83, 76], [86, 79], [88, 83], [92, 79],
  [96, 81], [99, 79], [102, 77], [104, 76], [108, 74],
  [112, 74], [115, 76], [118, 79], [120, 83], [124, 86],
];
const LEAD_AT = new Map(LEAD);

function createMusic(m, out) {
  const { ctx } = m;
  let step = 0;
  let next = 0;
  function play(s, t) {
    const bar = Math.floor(s / 16) % 8;
    const i = s % 16;
    const pass = Math.floor(s / 128);
    const chord = CHORDS[bar];
    if (i % 2 === 0) {
      const root = chord[0] - 12 + (i % 8 === 6 ? 12 : 0);
      tone(m, out, { type: "triangle", f: note(root), t, a: 0.005, d: STEP * 1.7, gain: 0.32 });
    }
    const arp = chord[[0, 1, 2, 1][i % 4]] + 24;
    tone(m, out, { type: "square", f: note(arp), t, a: 0.003, d: STEP * 0.8, gain: 0.035, cutoff: 1800 });
    if (pass % 2 === 1 && LEAD_AT.has(s % 128)) tone(m, out, { type: "square", f: note(LEAD_AT.get(s % 128)), t, a: 0.01, d: STEP * 2.6, gain: 0.05, cutoff: 2600 });
    if (i === 0 || i === 8 || (i === 10 && bar % 2)) tone(m, out, { f: 140, f2: 42, t, d: 0.16, gain: 0.5 });
    if (i === 4 || i === 12) noise(m, out, { t, d: 0.12, gain: 0.18, f: 1800, q: 0.8 });
    if (i % 4 === 2) noise(m, out, { t, d: 0.04, gain: 0.07, filter: "highpass", f: 7000, q: 0.7 });
  }
  return {
    start(t) {
      step = 0;
      next = t;
    },
    scheduleUntil(until) {
      while (next < until) {
        play(step, next);
        step += 1;
        next += STEP;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The live player: unlock on a gesture, follow the game, own the HUD button.

export function createAudio(root, game, { coarse = window.matchMedia?.("(pointer: coarse)").matches, sampleUrl = "./audio/engine-loop.wav", engine: engineKind } = {}) {
  // Dev flag: ?engine=a|b|c picks the engine sound (see engine-sound.js).
  const asked = engineKind ?? new URLSearchParams(location.search).get("engine");
  const kindWanted = ENGINES.includes(asked) ? asked : DEFAULT_ENGINE;
  const AC = window.AudioContext ?? window.webkitAudioContext;
  const prefs = loadPrefs();
  const state = {
    available: !!AC, unlocked: false, context: "none", muted: prefs.muted, music: prefs.music, sfx: prefs.sfx,
    paused: false, played: {}, log: [], engine: { rpm: 0, gear: 1, kind: kindWanted }, rivalVoices: 0, error: null,
  };
  let ctx = null;
  let m = null;
  let engine = null;
  let squeal = null;
  let reverseWhine = null;
  let rivalVoices = [];
  let music = null;
  let musicTimer = 0;
  const lastPlayed = {};
  let lastBrick = -10;
  let throttle = 0;
  let recording = null;
  let engineKindUsed = null;
  const revs = createRevs();
  const rivalRevs = game.state.rivals.map(() => createRevs());
  let lastFrameAt = performance.now();

  const now = () => performance.now() / 1000;
  const syncState = () => {
    state.context = ctx ? ctx.state : "none";
    if (state.context === "running") state.unlocked = true;
  };

  function build() {
    try {
      ctx = new AC({ latencyHint: "interactive" });
    } catch (error) {
      state.available = false;
      state.error = String(error);
      return false;
    }
    // iOS 17+: "playback" plays with the ring/silent switch on (most phones are on silent, and "ambient" left
    // the game mute there); the speaker button is the way to turn it off. Older iOS ignores this.
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}
    m = createMixer(ctx, prefs);
    squeal = createSqueal(m, m.sfx);
    reverseWhine = createReverse(m, m.sfx);
    const voices = Math.min(game.state.rivals.length, coarse ? RIVAL_VOICES.coarse : RIVAL_VOICES.desktop);
    // The engine's worklet (or sample) loads asynchronously: a few silent milliseconds after the first tap.
    const forCtx = ctx;
    prepareEngine(ctx, kindWanted, sampleUrl).then(({ kind, sample }) => {
      if (ctx !== forCtx) return;
      engineKindUsed = kind;
      state.engine.kind = kind;
      engine = createEngineVoice(m, m.sfx, kind, { sample });
      rivalVoices = Array.from({ length: voices }, (_, i) => createEngineVoice(m, m.sfx, kind, { rival: true, pan: true, sample, seed: i + 2 }));
      state.rivalVoices = voices;
    });
    music = createMusic(m, m.music);
    m.duck.gain.setValueAtTime(0, ctx.currentTime);
    m.duck.gain.setTargetAtTime(1, ctx.currentTime + 0.3, 0.6);
    music.start(ctx.currentTime + 0.3);
    musicTimer = setInterval(() => {
      if (ctx.state === "running") music.scheduleUntil(ctx.currentTime + 0.3);
    }, 60);
    ctx.onstatechange = syncState;
    // The old iOS unlock: start a one-sample silent buffer inside the gesture.
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination);
    silent.start(0);
    syncState();
    return true;
  }

  const shouldRun = () => !state.muted && !state.paused;

  // Called inside every gesture: creating and resuming have to happen synchronously there.
  function wake() {
    if (!state.available || !shouldRun()) return;
    if (!ctx && !build()) return;
    if (ctx.state !== "running") {
      ctx.resume().then(syncState, () => {});
    }
  }

  function sleep() {
    if (ctx && ctx.state === "running") ctx.suspend().then(syncState, () => {});
  }

  const sync = () => (shouldRun() ? wake() : sleep());

  const controls = root.querySelector("[data-sound]")?.closest(".sound") ?? null;
  const onGesture = (e) => {
    if (controls && controls.contains(e.target)) return; // the sound button handles itself
    // A finger going down is not a user activation in Safari: a context made there stays suspended. Wait for
    // the pointerup / touchend / click of the same tap.
    if (e.type === "pointerdown" && e.pointerType !== "mouse") return;
    wake();
  };
  const GAME_KEYS = /^(Arrow|Key[WASDRM]$|Space|Enter)/;
  const onKeyGesture = (e) => {
    if (GAME_KEYS.test(e.code)) wake();
  };
  // The whole stage, not just the game: the home page's Take the wheel button sits on the game but outside it.
  const area = root.closest(".stage") ?? root;
  for (const type of ["pointerdown", "pointerup", "touchend", "click"]) area.addEventListener(type, onGesture, { capture: true, passive: true });
  window.addEventListener("keydown", onKeyGesture, { capture: true });

  const onVisibility = () => {
    state.paused = document.hidden;
    sync();
  };
  document.addEventListener("visibilitychange", onVisibility);

  // Distance from the player's car, as a gain: full at 4 m, a quarter at ~11 m.
  const nearness = (x, z, scale = 7) => {
    const p = game.state.player;
    const d = Math.hypot(x - p.x, z - p.z);
    return 1 / (1 + (d / scale) ** 2);
  };

  const api = {
    state,
    // For other buttons that start the game: call it inside their click handler.
    unlock: wake,
    // Every sound goes through here (tests spy on it). Logged even when muted or locked, so the timeline is complete.
    play(name, opts = {}) {
      if (!SOUNDS[name]) return false;
      const t = now();
      if (MIN_GAP[name] && t - (lastPlayed[name] ?? -10) < MIN_GAP[name]) return false;
      lastPlayed[name] = t;
      state.played[name] = (state.played[name] ?? 0) + 1;
      const heard = !!(ctx && ctx.state === "running" && !state.muted);
      state.log.push({ t: Math.round(performance.now()), name, ...opts, heard });
      if (state.log.length > 400) state.log.shift();
      if (recording) recording.events.push({ t: t - recording.t0, name, opts });
      if (heard) {
        const at = ctx.currentTime + 0.005;
        const duck = SOUNDS[name](m, m.sfx, at, opts);
        if (duck) m.duckMusic(at, duck);
      }
      return true;
    },
    setMuted(muted) {
      state.muted = prefs.muted = muted;
      savePrefs(prefs);
      syncButton();
      sync();
    },
    toggle() {
      api.setMuted(!state.muted);
    },
    setVolume(kind, value) {
      state[kind] = prefs[kind] = clamp(Number(value));
      savePrefs(prefs);
      m?.setVolumes(prefs);
    },
    // Records the event timeline and engine parameters from now on, for renderOffline.
    record(on = true) {
      recording = on ? { t0: now(), events: [], frames: [] } : null;
    },
    recording: () => recording,
    renderOffline,
    dispose,
  };

  function route(type, d = {}) {
    switch (type) {
      case "countdown": return api.play("count", { n: d.n });
      case "go": return api.play("go");
      case "gate": return api.play("gate");
      case "lap": return api.play("lap");
      case "finish": return api.play("finish", { place: d.place });
      case "respawn": return api.play("respawn");
      case "splash": return api.play("splash", { gain: clamp(d.speed / 12, 0.4, 1) });
      case "hit": return api.play("hit", { strength: clamp((d.dv - 2) / 8) });
      case "boost": {
        const gain = d.you ? 1 : nearness(d.x, d.z, 10) * 0.6;
        return gain > 0.05 && api.play("boost", { gain: Math.round(gain * 100) / 100 });
      }
      case "brick": {
        const gain = Math.round(clamp(nearness(d.x, d.z, 14) * 1.4) * 100) / 100;
        if (gain < 0.05) return false; // too far to hear, and it shouldn't turn the next crash into clatter
        const t = now();
        const first = t - lastBrick > 1.2;
        lastBrick = t;
        return api.play(first ? "crash" : "brick", { gain });
      }
      case "pause":
        state.paused = true;
        return sync();
      case "resume":
        state.paused = document.hidden;
        return sync();
      case "dispose":
        return dispose();
    }
  }
  const offEvents = game.on(route);

  // Continuous voices, once per rendered frame.
  function frame(s) {
    const nowMs = performance.now();
    const dt = Math.min(0.1, (nowMs - lastFrameAt) / 1000);
    lastFrameAt = nowMs;
    // Backing up, the brake pedal is the throttle: the engine revs (a bit less) and the reverse gears whine.
    const target = s.finished ? 0 : s.reversing ? Math.max(0, -(s.throttle ?? 0)) * 0.7 : Math.max(0, s.throttle ?? 0);
    throttle += (target - throttle) * (1 - Math.exp(-dt / (target > throttle ? 0.05 : 0.09)));
    const r = revs.update(s.speed, throttle, dt);
    state.engine.rpm = Math.round(r.rpm);
    state.engine.gear = r.gear;
    const down = (s.grounded ?? 4) >= 2;
    const slip = clamp(((s.slip ?? 0) - 3.5) / 6) * clamp(s.speed / 8);
    const squealAmount = down ? Math.max(slip, s.drifting ? 0.45 + 0.4 * clamp((s.slip ?? 0) / 8) : 0) : 0;
    const fwd = { x: Math.sin(s.player.heading), z: Math.cos(s.player.heading) };
    const rivals = s.rivals
      .map((rv, i) => {
        const dx = rv.x - s.player.x;
        const dz = rv.z - s.player.z;
        const d = Math.hypot(dx, dz) || 1;
        const load = rv.finished ? 0 : 1;
        return { rpm: rivalRevs[i].update(rv.speed ?? 0, load, dt).rpm, load, d, pan: (dx * -fwd.z + dz * fwd.x) / d };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, rivalVoices.length || (recording ? 3 : 0))
      .map(({ rpm, load, d, pan }) => ({ rpm: Math.round(rpm), load, gain: Math.round((0.5 / (1 + (d / 7) ** 2)) * 1000) / 1000, pan: Math.round(pan * 100) / 100 }));
    const reverse = s.reversing && down ? Math.round(clamp(s.speed / 1.5) * 100) / 100 : 0;
    const params = { engine: { rpm: Math.round(r.rpm), load: Math.round(throttle * 100) / 100, gain: 1 }, squeal: squealAmount, reverse, speed: Math.round(s.speed * 10) / 10, rivals };
    if (recording) {
      const t = now() - recording.t0;
      const lastFrame = recording.frames.at(-1);
      if (!lastFrame || t - lastFrame.t >= 0.03) recording.frames.push({ t, ...params });
    }
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const level = ENGINE_LEVEL[engineKindUsed] ?? 0;
    engine?.set({ ...params.engine, gain: level }, t);
    squeal.set(params.squeal, t);
    reverseWhine?.set(params.reverse, params.speed, t);
    rivalVoices.forEach((v, i) => {
      const rv = rivals[i];
      v.set(rv ? { ...rv, gain: rv.gain * level } : { rpm: 900, load: 0, gain: 0 }, t);
    });
  }
  const offUpdate = game.onUpdate(frame);

  // ---- HUD: the speaker button (click: on/off; hold or right-click: volumes) and the M key -------------------
  const button = root.querySelector("[data-sound]");
  const menu = root.querySelector(".sound-menu");
  const sliders = root.querySelectorAll("[data-volume]");
  function syncButton() {
    if (!button) return;
    button.hidden = !state.available;
    button.setAttribute("aria-pressed", String(!state.muted));
    button.toggleAttribute("data-muted", state.muted);
  }
  const setMenu = (open) => {
    if (!menu) return;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  let holdTimer = 0;
  let held = false;
  const onButtonDown = (e) => {
    held = false;
    if (e.button !== 0) return;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      held = true;
      setMenu(true);
    }, 500);
  };
  const onButtonUp = () => clearTimeout(holdTimer);
  const onButtonClick = (e) => {
    e.stopPropagation();
    if (held) return void (held = false);
    api.toggle();
  };
  const onButtonMenu = (e) => {
    e.preventDefault();
    clearTimeout(holdTimer);
    if (held) return; // a long press on touch also fires contextmenu
    held = true; // and on touch no click should follow it
    setMenu(menu.hidden);
  };
  const onButtonKey = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    e.stopPropagation(); // not a steering key while the button has focus
    setMenu(true);
    sliders[0]?.focus();
  };
  const onMenuKey = (e) => {
    e.stopPropagation(); // sliders use the arrow keys too
    if (e.key === "Escape") {
      setMenu(false);
      button.focus();
    }
  };
  const onRootDown = (e) => {
    if (menu && !menu.hidden && !controls.contains(e.target)) setMenu(false);
  };
  const onKey = (e) => {
    if (e.code !== "KeyM" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.matches("input:not([type=range]), textarea, [contenteditable]")) return;
    api.toggle();
  };
  if (button) {
    syncButton();
    button.addEventListener("pointerdown", onButtonDown);
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(type, onButtonUp);
    button.addEventListener("click", onButtonClick);
    button.addEventListener("contextmenu", onButtonMenu);
    button.addEventListener("keydown", onButtonKey);
    menu?.addEventListener("keydown", onMenuKey);
    menu?.addEventListener("pointerdown", (e) => e.stopPropagation());
    sliders.forEach((s) => {
      s.value = String(prefs[s.dataset.volume]);
      s.addEventListener("input", () => api.setVolume(s.dataset.volume, s.value));
    });
    root.addEventListener("pointerdown", onRootDown);
  }
  window.addEventListener("keydown", onKey);

  function dispose() {
    offEvents();
    offUpdate();
    clearInterval(musicTimer);
    for (const type of ["pointerdown", "pointerup", "touchend", "click"]) area.removeEventListener(type, onGesture, { capture: true });
    window.removeEventListener("keydown", onKeyGesture, { capture: true });
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    root.removeEventListener("pointerdown", onRootDown);
    ctx?.close().catch(() => {});
    ctx = null;
  }

  // Mixes a recording (api.record) into a WAV: the same patches, the same music, rendered faster than real time.
  async function renderOffline(rec = recording, { sampleRate = 32000, duration, music: musicLevel = prefs.music, sfx: sfxLevel = prefs.sfx, engine: kind = engineKindUsed ?? kindWanted, events = true } = {}) {
    const OAC = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    if (!OAC || !rec) return null;
    const length = Math.ceil((duration ?? (rec.frames.at(-1)?.t ?? 1) + 2) * sampleRate);
    const off = new OAC({ numberOfChannels: 2, length, sampleRate });
    const om = createMixer(off, { music: musicLevel, sfx: sfxLevel });
    const ready = await prepareEngine(off, kind, sampleUrl);
    const level = ENGINE_LEVEL[ready.kind];
    const oEngine = createEngineVoice(om, om.sfx, ready.kind, { sample: ready.sample });
    const oSqueal = createSqueal(om, om.sfx);
    const oReverse = createReverse(om, om.sfx);
    const oRivals = [0, 1, 2].map((i) => createEngineVoice(om, om.sfx, ready.kind, { rival: true, pan: true, sample: ready.sample, seed: i + 2 }));
    const end = length / sampleRate;
    const oMusic = createMusic(om, om.music);
    oMusic.start(0.3);
    oMusic.scheduleUntil(end);
    for (const f of rec.frames) {
      oEngine.set({ ...f.engine, gain: level }, f.t);
      oSqueal.set(f.squeal, f.t);
      oReverse.set(f.reverse ?? 0, f.speed ?? 0, f.t);
      oRivals.forEach((v, i) => {
        const rv = f.rivals[i];
        v.set(rv ? { ...rv, gain: rv.gain * level } : { rpm: 900, load: 0, gain: 0 }, f.t);
      });
    }
    for (const e of events ? rec.events : []) {
      if (e.t >= end) continue;
      const duck = SOUNDS[e.name](om, om.sfx, e.t, e.opts);
      if (duck) om.duckMusic(e.t, duck);
    }
    const buffer = await off.startRendering();
    return encodeWav(buffer);
  }

  return api;
}

// 16-bit PCM WAV, base64 (so a playtest can carry it out of the page).
function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = new DataView(new ArrayBuffer(44 + frames * channels * 2));
  const text = (o, s) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  bytes.setUint32(4, 36 + frames * channels * 2, true);
  text(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, channels, true);
  bytes.setUint32(24, buffer.sampleRate, true);
  bytes.setUint32(28, buffer.sampleRate * channels * 2, true);
  bytes.setUint16(32, channels * 2, true);
  bytes.setUint16(34, 16, true);
  text(36, "data");
  bytes.setUint32(40, frames * channels * 2, true);
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      bytes.setInt16(o, clamp(data[c][i], -1, 1) * 0x7fff, true);
      o += 2;
    }
  }
  let binary = "";
  const u8 = new Uint8Array(bytes.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) binary += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(binary);
}
