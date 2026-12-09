import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Sound (demo/src/audio.js). Playwright can't hear, so these check the plumbing: the AudioContext waits for a
// gesture, the choice persists, game events reach the right sounds (a spy on audio.play), and nothing breaks
// without Web Audio. RECORD_AUDIO=1 also renders a lap's mix offline and muxes it onto the video.
const LOGIC = "/play.html?mode=greybox";
// Only for filming (see the last test): a real GPU instead of software GL. Must be top-level (new worker).
if (process.env.RECORD_GPU) test.use({ launchOptions: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } });
const audioState = (page) => page.evaluate(() => ({ ...window.__game.audio.state, log: undefined }));

async function ready(page, path = LOGIC) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(path);
  await page.waitForFunction(() => window.__game?.audio, null, { timeout: 60_000 });
  return errors;
}

test("sound starts on the first gesture, and the choice (M or the button) survives a reload", async ({ page }) => {
  const errors = await ready(page);
  const button = page.getByRole("button", { name: "Sound", exact: true });
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await audioState(page), "no AudioContext before a gesture").toMatchObject({ available: true, unlocked: false, context: "none", muted: false });

  await page.locator("canvas.game-canvas").click();
  await expect.poll(async () => (await audioState(page)).context).toBe("running");
  expect((await audioState(page)).unlocked).toBe(true);

  await page.keyboard.press("m");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await audioState(page)).context, { message: "muted suspends the context" }).toBe("suspended");

  await page.reload();
  await page.waitForFunction(() => window.__game?.audio);
  expect((await audioState(page)).muted, "mute is saved").toBe(true);
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.locator("canvas.game-canvas").click();
  expect((await audioState(page)).context, "muted: a tap does not start audio").toBe("none");

  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await audioState(page)).context, { message: "the button is a gesture: it starts audio" }).toBe("running");
  await page.reload();
  await page.waitForFunction(() => window.__game?.audio);
  expect((await audioState(page)).muted).toBe(false);
  expect(errors).toEqual([]);
});

test("on the home page, Take the wheel (outside the game itself) starts the sound", async ({ page }) => {
  const errors = await ready(page, "/?mode=greybox");
  expect((await audioState(page)).context).toBe("none");
  await page.locator("[data-drive]").click();
  await expect.poll(async () => (await audioState(page)).context, { message: "the button is a gesture on the stage" }).toBe("running");
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test("a finger going down is not enough (Safari would leave the context suspended), the tap's end starts it", async ({ page, context }) => {
    const errors = await ready(page);
    const cdp = await context.newCDPSession(page);
    const pt = { x: 420, y: 160, id: 1 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
    await page.waitForTimeout(300);
    expect((await audioState(page)).context, "no context made on touchstart / pointerdown").toBe("none");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await audioState(page)).context).toBe("running");
    expect(errors).toEqual([]);
  });
});

test("holding the speaker opens music and effects volume, saved too", async ({ page }) => {
  await ready(page);
  const button = page.getByRole("button", { name: "Sound", exact: true });
  await button.click({ button: "right" });
  const menu = page.getByRole("group", { name: "Volume" });
  await expect(menu).toBeVisible();
  await menu.getByLabel("Music").fill("0.2");
  await menu.getByLabel("Effects").fill("0.5");
  expect(await audioState(page)).toMatchObject({ music: 0.2, sfx: 0.5, muted: false });
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => window.__game?.audio);
  expect(await audioState(page)).toMatchObject({ music: 0.2, sfx: 0.5 });
});

test("game events play the right sounds", async ({ page }) => {
  const errors = await ready(page);
  await page.locator("canvas.game-canvas").click();
  await expect.poll(async () => (await audioState(page)).context).toBe("running");
  await page.waitForFunction(() => window.__game.state.countdown === 0, null, { timeout: 30_000 });
  await page.evaluate(() => {
    const audio = window.__game.audio;
    const play = audio.play;
    window.__heard = [];
    audio.play = (name, opts) => {
      window.__heard.push(name);
      return play.call(audio, name, opts);
    };
  });
  const heard = () => page.evaluate(() => window.__heard);

  // Real events: the 5-4-3-2-1-GO, then R.
  await page.evaluate(() => window.__game.restart());
  // CI's software GL can run the 5 s countdown slower than real time: wait for GO itself.
  await page.waitForFunction(() => window.__heard.includes("go"), null, { timeout: 60_000, polling: 100 });
  expect(await heard()).toEqual(["count", "count", "count", "count", "count", "go"]);
  await page.keyboard.press("KeyR");
  await expect.poll(heard).toContain("respawn");

  // The rest, raised the way game.js raises them.
  await page.evaluate(() => {
    window.__heard = [];
    const { emit, state } = window.__game;
    const at = { x: state.player.x, z: state.player.z };
    emit("gate");
    emit("lap");
    emit("boost", { you: true });
    emit("brick", at); // first brick of a burst: the wall crash
    emit("brick", at); // the ones after: brick clatter
    emit("splash", { speed: 10 });
    emit("hit", { dv: 8 });
    emit("finish", { place: 2 });
  });
  expect(await heard()).toEqual(["gate", "lap", "boost", "crash", "brick", "splash", "hit", "finish"]);
  const log = await page.evaluate(() => window.__game.audio.state.log.slice(-8));
  expect(log.every((e) => e.heard), "all audible with the context running").toBe(true);
  expect(log.at(-1)).toMatchObject({ name: "finish", place: 2 });

  // And a real line on the road, with the engine revving.
  await page.evaluate(() => {
    window.__heard = [];
    window.__game.setAutopilot(true);
  });
  await page.waitForFunction(() => window.__game.state.kmh > 40, null, { timeout: 60_000, polling: 100 });
  expect((await audioState(page)).engine.rpm, "the engine follows speed").toBeGreaterThan(2500);
  await page.waitForFunction(() => window.__heard.includes("gate"), null, { timeout: 90_000, polling: 200 });
  expect(errors).toEqual([]);
});

test("the engine sound variants load behind the ?engine= flag", async ({ page }) => {
  for (const kind of ["a", "b", "c"]) {
    const errors = await ready(page, `${LOGIC}&engine=${kind}`);
    await page.locator("canvas.game-canvas").click();
    await expect.poll(async () => (await audioState(page)).engine.kind, { message: `engine ${kind} loads` }).toBe(kind);
    await expect.poll(async () => (await audioState(page)).rivalVoices).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  }
  await page.goto(LOGIC);
  await page.waitForFunction(() => window.__game?.audio);
  expect((await audioState(page)).engine.kind, "the default is a, the pulse worklet").toBe("a");
});

test("backing up: the reverse gears whine and the engine revs with the pedal", async ({ page }) => {
  const errors = await ready(page);
  await page.locator("canvas.game-canvas").click();
  await page.waitForFunction(() => window.__game.state.countdown === 0, null, { timeout: 60_000 });
  await page.evaluate(() => window.__game.audio.record(true));
  await page.keyboard.down("ArrowDown");
  await page.waitForFunction(() => window.__game.state.reversing && window.__game.state.speed > 2, null, { timeout: 30_000 });
  await page.waitForTimeout(500);
  const backing = await page.evaluate(() => window.__game.audio.recording().frames.at(-1));
  await page.keyboard.up("ArrowDown");
  expect(backing.reverse, "the whine is up while rolling backwards").toBeGreaterThan(0.5);
  expect(backing.engine.load, "the brake pedal is the throttle in reverse").toBeGreaterThan(0.3);
  // Forward again: no whine.
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => !window.__game.state.reversing && window.__game.state.speed > 3, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
  expect((await page.evaluate(() => window.__game.audio.recording().frames.at(-1))).reverse).toBe(0);
  await page.keyboard.up("ArrowUp");
  expect(errors).toEqual([]);
});

test("the sound pauses with the tab", async ({ page }) => {
  await ready(page);
  await page.locator("canvas.game-canvas").click();
  await expect.poll(async () => (await audioState(page)).context).toBe("running");
  const setHidden = (hidden) => page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await setHidden(true);
  await expect.poll(async () => (await audioState(page)).context).toBe("suspended");
  await setHidden(false);
  await expect.poll(async () => (await audioState(page)).context).toBe("running");
});

test("without Web Audio the game plays silently, with no errors", async ({ page }) => {
  await page.addInitScript(() => {
    delete window.AudioContext;
    delete window.webkitAudioContext;
  });
  const errors = await ready(page);
  expect(await audioState(page)).toMatchObject({ available: false, context: "none" });
  await expect(page.getByRole("button", { name: "Sound", exact: true })).toBeHidden();
  await page.locator("canvas.game-canvas").click();
  await page.keyboard.press("m");
  await page.evaluate(() => {
    window.__game.emit("boost", { you: true });
    window.__game.emit("gate");
  });
  await page.waitForFunction(() => window.__game.state.countdown === 0, null, { timeout: 30_000 });
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => window.__game.state.kmh > 10, null, { timeout: 30_000 });
  await page.keyboard.up("ArrowUp");
  expect((await audioState(page)).played.gate, "events are still logged").toBe(1);
  expect(errors).toEqual([]);
});

// RECORD_AUDIO=1 pnpm playtest tests/audio.spec.js -g "records": a lap with its sound, as lap-with-sound.mp4.
// RECORD_PATH=/play.html films the art pass; on a Mac add RECORD_GPU=1 (Metal) or it crawls in software GL.
test("records a lap with sound", async ({ page }, info) => {
  test.skip(!process.env.RECORD_AUDIO, "set RECORD_AUDIO=1 to render the mix");
  test.setTimeout(300_000);
  await ready(page, process.env.RECORD_PATH ?? LOGIC);
  await page.waitForTimeout(1500);
  // White frames mark the start and end of the recording, so the mix can be lined up with the video (Playwright's
  // screencast drifts by a second or so over a lap, so one anchor is not enough).
  const flash = () => page.evaluate(() => {
    const el = Object.assign(document.createElement("div"), { style: "position:fixed;inset:0;background:#fff;z-index:99999" });
    document.body.append(el);
    setTimeout(() => el.remove(), 300);
    const rec = window.__game.audio.recording();
    return rec ? performance.now() / 1000 - rec.t0 : 0;
  });
  await page.evaluate(() => {
    window.__game.audio.record(true);
    window.__game.restart();
  });
  await flash();
  // You see 5-4-3-2-1-GO as a player would; then the autopilot takes the wheel.
  await page.waitForFunction(() => window.__game.state.countdown === 0, null, { timeout: 30_000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__game.setAutopilot(true));
  await page.waitForFunction(() => window.__game.state.lap >= 2, null, { timeout: 240_000, polling: 250 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__game.endRace();
    window.__game.setAutopilot(false); // shows the podium
  });
  await page.waitForTimeout(3500);
  const endMark = await flash();
  await page.waitForTimeout(800);
  const { wav, events } = await page.evaluate(async () => {
    const rec = window.__game.audio.recording();
    return { wav: await window.__game.audio.renderOffline(rec), events: rec.events };
  });
  const wavPath = info.outputPath("lap.wav");
  writeFileSync(wavPath, Buffer.from(wav, "base64"));
  writeFileSync(info.outputPath("lap-events.json"), JSON.stringify(events.map((e) => ({ t: Math.round(e.t * 100) / 100, name: e.name, ...e.opts })), null, 1));
  console.log("sound timeline", events.map((e) => `${e.t.toFixed(1)}s ${e.name}`).join(", "));
  await page.close();
  const video = info.outputPath("lap.webm");
  await page.video().saveAs(video);
  try {
    const stats = spawnSync("ffmpeg", ["-hide_banner", "-i", video, "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], { encoding: "utf8" }).stderr ?? "";
    const frames = [...stats.matchAll(/pts_time:([\d.]+)[\s\S]*?YAVG=([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const bright = frames.filter(([, y]) => y > 220).map(([t]) => t);
    const [v1, v2] = [bright[0], bright.at(-1)];
    if (v1 === undefined || v2 - v1 < 5) throw new Error("flash frames not found");
    const stretch = endMark / (v2 - v1);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(v1), "-to", String(v2), "-i", video, "-i", wavPath, "-filter_complex", `[0:v]setpts=(PTS-STARTPTS)*${stretch.toFixed(5)},trim=start=0.35,setpts=PTS-STARTPTS[v];[1:a]atrim=start=0.35,asetpts=PTS-STARTPTS[a]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-r", "30", "-c:a", "aac", "-b:a", "128k", "-shortest", info.outputPath("lap-with-sound.mp4")]);
    console.log(`flashes at ${v1.toFixed(2)} and ${v2.toFixed(2)} s of the raw video; stretched by ${stretch.toFixed(4)}`);
  } catch (error) {
    console.warn("ffmpeg missing or failed; lap.wav and lap.webm stay separate", String(error).slice(0, 300));
  }
});

// RECORD_ENGINES=1 RECORD_GPU=1 pnpm playtest tests/audio.spec.js -g "engine variants": one scripted 20 s drive
// (idle, a rev on the grid, full throttle through the gears, lift-off, a handbrake drift), rendered through each
// engine sound (engine-sound.js) so they can be compared on exactly the same driving. Writes engine-<kind>.wav
// (engine and tyres only) and engine-<kind>.mp4 (with the effects, no music) to RECORD_OUT or the test's folder.
test("renders the engine variants on the same drive", async ({ page }, info) => {
  test.skip(!process.env.RECORD_ENGINES, "set RECORD_ENGINES=1 to render the engine A/B");
  test.setTimeout(300_000);
  const out = process.env.RECORD_OUT ?? info.outputPath();
  await ready(page, process.env.RECORD_PATH ?? "/play.html");
  await page.waitForTimeout(1500);
  const flash = () => page.evaluate(() => {
    const el = Object.assign(document.createElement("div"), { style: "position:fixed;inset:0;background:#fff;z-index:99999" });
    document.body.append(el);
    setTimeout(() => el.remove(), 300);
    const rec = window.__game.audio.recording();
    return rec ? performance.now() / 1000 - rec.t0 : 0;
  });
  await page.evaluate(() => {
    window.__game.audio.record(true);
    window.__game.restart();
  });
  await flash();
  const plan = [];
  const mark = async (what) => plan.push({ t: Math.round((await page.evaluate(() => performance.now() / 1000 - window.__game.audio.recording().t0)) * 10) / 10, what });
  await mark("idle on the grid");
  await page.waitForTimeout(1400);
  await mark("rev on the grid");
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(500);
  await page.keyboard.up("ArrowUp");
  await page.waitForFunction(() => window.__game.state.countdown === 0, null, { timeout: 30_000 });
  await mark("GO: full throttle through the gears");
  await page.evaluate(() => window.__game.setAutopilot(true));
  await page.waitForTimeout(7000);
  await mark("lift off");
  await page.evaluate(() => window.__game.setAutopilot(false));
  await page.waitForTimeout(2200);
  await mark("throttle + handbrake drift");
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(600);
  await page.keyboard.down("Space");
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(2200);
  await page.keyboard.up("Space");
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(800);
  await page.keyboard.up("ArrowUp");
  await mark("coast");
  await page.waitForTimeout(2000);
  const endMark = await flash();
  await page.waitForTimeout(600);
  const renders = await page.evaluate(async () => {
    const audio = window.__game.audio;
    const rec = audio.recording();
    const out = {};
    for (const engine of ["a", "b", "c"]) {
      out[engine] = {
        engineOnly: await audio.renderOffline(rec, { engine, music: 0, events: false }),
        withFx: await audio.renderOffline(rec, { engine, music: 0 }),
      };
    }
    return { out, frames: rec.frames.map((f) => ({ t: Math.round(f.t * 100) / 100, rpm: f.engine.rpm, load: f.engine.load, squeal: Math.round(f.squeal * 100) / 100 })) };
  });
  writeFileSync(`${out}/drive-plan.json`, JSON.stringify({ plan, frames: renders.frames }, null, 0).replace(/\},\{/g, "},\n{"));
  await page.close();
  const video = `${out}/drive.webm`;
  await page.video().saveAs(video);
  const stats = spawnSync("ffmpeg", ["-hide_banner", "-i", video, "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], { encoding: "utf8" }).stderr ?? "";
  const bright = [...stats.matchAll(/pts_time:([\d.]+)[\s\S]*?YAVG=([\d.]+)/g)].filter((m) => Number(m[2]) > 220).map((m) => Number(m[1]));
  const [v1, v2] = [bright[0], bright.at(-1)];
  for (const [engine, r] of Object.entries(renders.out)) {
    writeFileSync(`${out}/engine-${engine}.wav`, Buffer.from(r.engineOnly, "base64"));
    const fx = `${out}/engine-${engine}-fx.wav`;
    writeFileSync(fx, Buffer.from(r.withFx, "base64"));
    if (v1 === undefined || v2 - v1 < 5) continue;
    const stretch = endMark / (v2 - v1);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(v1), "-to", String(v2), "-i", video, "-i", fx, "-filter_complex", `[0:v]setpts=(PTS-STARTPTS)*${stretch.toFixed(5)},trim=start=0.35,setpts=PTS-STARTPTS[v];[1:a]atrim=start=0.35,asetpts=PTS-STARTPTS[a]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-r", "30", "-c:a", "aac", "-b:a", "160k", "-shortest", `${out}/engine-${engine}.mp4`]);
  }
  console.log("drive plan", JSON.stringify(plan));
});
