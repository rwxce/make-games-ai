// Brick Rally's engine sound, three ways (pick with ?engine=a|b|c, default a):
//
//   a  "pulses"  An AudioWorklet fires one exhaust pressure pulse per cylinder firing (a 4-cylinder fires
//                rpm/60*2 times a second: ~30 Hz at idle, ~200 Hz at 6200 rpm), each a little different in size
//                and timing, with the four cylinders slightly unequal. That unevenness is what makes it rumble
//                instead of whine.
//   b  "tones"   No worklet: a low triangle at the firing rate, sine sub-octaves, pitch and loudness wobbled by
//                slow noise. Cheaper, smoother, less gritty.
//   c  "sample"  A recorded engine loop (public domain, see THIRD_PARTY.md), pitched by rpm.
//
// All three go through the same exhaust: a throttle-following low-pass (~300 Hz lifted, ~1.5 kHz flat out), two
// pipe resonances and a short comb, plus intake hiss under load and pops on lift-off. Rivals use the same model,
// darker and quieter. Every voice takes (rpm, load) at a context time, so it renders live and offline alike.

export const ENGINES = ["a", "b", "c"];
export const DEFAULT_ENGINE = "a";
const IDLE = 900;
const REDLINE = 6200;
const UPSHIFT = 5700;
const DOWNSHIFT = 2500;
const GEAR_TOP = [9.5, 16.5, 23.5, 30.5, 39]; // m/s at REDLINE in each gear (the car tops out at 38)
const SAMPLE_HZ = 42.9; // firing rate of the recorded loop
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Revs from road speed through a 5-speed box. Stateful (the gear, the smoothed revs), one per car.
export function createRevs() {
  let gear = 0;
  let rpm = IDLE;
  return {
    update(speed, throttle, dt) {
      const s = Math.abs(speed);
      const at = (g) => (s / GEAR_TOP[g]) * REDLINE;
      if (gear < GEAR_TOP.length - 1 && at(gear) > UPSHIFT) gear++;
      else if (gear > 0 && at(gear) < DOWNSHIFT) gear--;
      // In first the clutch slips: throttle revs the engine above what the wheels allow (launches, the grid).
      let target = Math.max(IDLE, at(gear));
      if (gear === 0) target = Math.max(target, IDLE + throttle * 2300 * clamp(1 - s / 6));
      target = Math.min(REDLINE, target + throttle * 120);
      // Rising revs follow quickly; falling ones (a shift, a lift) glide.
      const tau = target > rpm ? 0.08 : 0.16;
      rpm += (target - rpm) * (1 - Math.exp(-dt / tau));
      return { rpm, gear: gear + 1 };
    },
    reset() {
      gear = 0;
      rpm = IDLE;
    },
  };
}

// ---- a: the pulse worklet --------------------------------------------------------------------------------------
const WORKLET = `
class BrickEngine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: "rpm", defaultValue: 900, automationRate: "k-rate" }, { name: "load", defaultValue: 0, automationRate: "k-rate" }];
  }
  constructor(options) {
    super();
    this.seed = (options.processorOptions && options.processorOptions.seed) || 12345;
    this.phase = 0; this.cyl = 0; this.jitter = 0; this.pulses = [];
    this.weights = [1, 0.82, 0.94, 0.76];
  }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  process(_, outputs, params) {
    const out = outputs[0][0];
    const rpm = params.rpm[0];
    const load = params.load[0];
    const rate = rpm / 30;
    const tau = Math.min(0.006, 0.2 / rate);
    const grit = 0.12 + 0.25 * load;
    const size = Math.pow(rate / 120, -0.4); // fewer pulses at idle: make each one bigger so idle isn't faint
    for (let i = 0; i < out.length; i++) {
      this.phase += (rate / sampleRate) * (1 + this.jitter);
      if (this.phase >= 1) {
        this.phase -= 1;
        this.cyl = (this.cyl + 1) & 3;
        this.jitter = (this.rand() - 0.5) * 0.07;
        const amp = size * this.weights[this.cyl] * (0.85 + this.rand() * 0.3) * (0.7 + 0.3 * load);
        this.pulses.push({ t: 0, amp });
        if (this.pulses.length > 6) this.pulses.shift();
      }
      let v = 0;
      for (const p of this.pulses) {
        const x = p.t / tau;
        if (x < 10) {
          const env = x * Math.exp(1 - x);
          v += p.amp * env * (1 + grit * (this.rand() * 2 - 1));
        }
        p.t += 1 / sampleRate;
      }
      out[i] = v * 0.5;
    }
    return true;
  }
}
registerProcessor("brick-engine", BrickEngine);
`;
let workletUrl = null;
const loaded = new WeakMap();
export function loadWorklet(ctx) {
  if (!ctx.audioWorklet) return Promise.reject(new Error("no AudioWorklet"));
  if (!loaded.has(ctx)) {
    workletUrl ??= URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    loaded.set(ctx, ctx.audioWorklet.addModule(workletUrl));
  }
  return loaded.get(ctx);
}

// ---- c: the sample ------------------------------------------------------------------------------------------------
const buffers = new WeakMap();
export function loadSample(ctx, url) {
  if (!buffers.has(ctx)) {
    buffers.set(ctx, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.arrayBuffer();
    }).then((data) => ctx.decodeAudioData(data)));
  }
  return buffers.get(ctx);
}

// ---- the exhaust, shared ----------------------------------------------------------------------------------------
function createExhaust(m, out, { rival = false, pan = false } = {}) {
  const { ctx } = m;
  const input = ctx.createGain();
  const dc = ctx.createBiquadFilter();
  dc.type = "highpass";
  dc.frequency.value = 28;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
  }
  shaper.curve = curve;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.Q.value = 0.9;
  lowpass.frequency.value = 400;
  input.connect(dc).connect(shaper).connect(lowpass);
  const sum = ctx.createGain();
  // Body: the dry signal plus two pipe resonances and a short comb (a ~7 ms pipe).
  const dry = ctx.createGain();
  dry.gain.value = 0.7;
  lowpass.connect(dry).connect(sum);
  for (const [f, q, g] of [[95, 1.4, 0.9], [290, 2.5, 0.45]]) {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = rival ? f * 0.85 : f;
    bp.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = g;
    lowpass.connect(bp).connect(gain).connect(sum);
  }
  const delay = ctx.createDelay(0.05);
  delay.delayTime.value = rival ? 0.0085 : 0.0068;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.35;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  lowpass.connect(delay);
  delay.connect(feedback).connect(delay);
  delay.connect(wet).connect(sum);
  const level = ctx.createGain();
  level.gain.value = 0;
  const panner = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  sum.connect(level);
  if (panner) level.connect(panner).connect(out);
  else level.connect(out);
  // Intake: air noise, only under load.
  let intake = null;
  if (!rival) {
    const src = ctx.createBufferSource();
    src.buffer = m.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1700;
    bp.Q.value = 0.8;
    intake = ctx.createGain();
    intake.gain.value = 0;
    src.connect(bp).connect(intake).connect(out);
    src.start(0);
  }
  return {
    input,
    set({ rpm, load, gain, pan: p = 0 }, t) {
      const x = (rpm - IDLE) / (REDLINE - IDLE);
      const cutoff = (300 + load * 600 + x * 250) * (rival ? 0.6 : 1); // ~300 Hz lifted, ~1.1 kHz flat out
      lowpass.frequency.setTargetAtTime(cutoff, t, 0.06);
      input.gain.setTargetAtTime(1 + load * 0.25, t, 0.06); // a little more bite under load, not a roar
      level.gain.setTargetAtTime(gain, t, 0.07);
      if (panner) panner.pan.setTargetAtTime(clamp(p, -1, 1), t, 0.08);
      intake?.gain.setTargetAtTime(load * (0.15 + 0.85 * x) * 0.02 * (gain > 0 ? 1 : 0), t, 0.08);
    },
  };
}

// Lift-off burble: a few cracks into the exhaust for a second after the throttle closes at high revs.
function pops(m, input, t, rpm) {
  const n = 3 + Math.floor(m.rng() * 4);
  for (let i = 0; i < n; i++) {
    const at = t + 0.08 + m.rng() * 0.9 * (i / n + 0.15);
    const src = m.ctx.createBufferSource();
    src.buffer = m.noise;
    const g = m.ctx.createGain();
    const peak = (0.6 + m.rng() * 0.9) * clamp((rpm - 2500) / 3000, 0.3, 1);
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.018 + m.rng() * 0.02);
    src.connect(g).connect(input);
    src.start(at, m.rng() * 1.5);
    src.stop(at + 0.06);
  }
}

// A car's engine voice. `kind` is a, b or c; a and c need their worklet/buffer loaded first (see prepare).
export function createEngineVoice(m, out, kind, { rival = false, pan = false, sample = null, seed = 1 } = {}) {
  const { ctx } = m;
  const exhaust = createExhaust(m, out, { rival, pan });
  const nodes = [];
  let setSource;
  if (kind === "a") {
    const node = new AudioWorkletNode(ctx, "brick-engine", { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { seed: 1234 + seed * 777 } });
    node.connect(exhaust.input);
    nodes.push(node);
    const rpmParam = node.parameters.get("rpm");
    const loadParam = node.parameters.get("load");
    setSource = (rpm, load, t) => {
      rpmParam.setTargetAtTime(rpm, t, 0.03);
      loadParam.setTargetAtTime(load, t, 0.05);
    };
  } else if (kind === "c") {
    const src = ctx.createBufferSource();
    src.buffer = sample;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 1.1;
    src.connect(g).connect(exhaust.input);
    src.start(0, (seed * 0.21) % sample.duration);
    nodes.push(src);
    setSource = (rpm, load, t) => src.playbackRate.setTargetAtTime(rpm / 30 / SAMPLE_HZ, t, 0.03);
  } else {
    // b: firing-rate triangle, sub-octave sines, pitch and level wobbled by slow noise.
    const mix = ctx.createGain();
    const wobble = ctx.createGain();
    wobble.gain.value = 0.8;
    mix.connect(wobble).connect(exhaust.input);
    const parts = [["triangle", 1, 0.55], ["sine", 0.5, 0.7], ["sine", 0.25, 0.3]].map(([type, ratio, gain]) => {
      const o = ctx.createOscillator();
      o.type = type;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g).connect(mix);
      o.start(0);
      nodes.push(o);
      return { o, ratio };
    });
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = m.noise;
    noiseSrc.loop = true;
    noiseSrc.start(0, (seed * 0.37) % 1.5);
    nodes.push(noiseSrc);
    const slow = ctx.createBiquadFilter();
    slow.type = "lowpass";
    slow.frequency.value = 22;
    noiseSrc.connect(slow);
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.9;
    slow.connect(amDepth).connect(wobble.gain);
    const fmDepths = parts.map(({ o }) => {
      const d = ctx.createGain();
      slow.connect(d).connect(o.frequency);
      return d;
    });
    setSource = (rpm, load, t) => {
      const f = rpm / 30;
      parts.forEach(({ o, ratio }, i) => {
        o.frequency.setTargetAtTime(f * ratio, t, 0.03);
        fmDepths[i].gain.setTargetAtTime(f * ratio * 0.12, t, 0.05);
      });
    };
  }
  let lastLoad = 0;
  let lastPop = -10;
  return {
    set({ rpm, load, gain, pan: p }, t) {
      setSource(rpm, load, t);
      exhaust.set({ rpm, load, gain, pan: p }, t);
      if (!rival && lastLoad > 0.5 && load < 0.15 && rpm > 3200 && t - lastPop > 1.2 && gain > 0) {
        lastPop = t;
        pops(m, exhaust.input, t, rpm);
      }
      lastLoad = load;
    },
    stop() {
      for (const n of nodes) n.stop?.();
      for (const n of nodes) n.disconnect();
    },
  };
}

// Loads what an engine kind needs on this context; resolves to the kind actually usable (falls back to b).
export async function prepareEngine(ctx, kind, sampleUrl) {
  try {
    if (kind === "a") await loadWorklet(ctx);
    if (kind === "c") return { kind, sample: await loadSample(ctx, sampleUrl) };
    return { kind, sample: null };
  } catch (error) {
    console.warn(`engine sound "${kind}" unavailable, using "b"`, error);
    return { kind: "b", sample: null };
  }
}

// Loudness per kind, so switching variants doesn't change the mix (measured on the A/B renders).
export const ENGINE_LEVEL = { a: 0.095, b: 0.07, c: 0.055 }; // about 4 dB under the first mix, so the music carries
