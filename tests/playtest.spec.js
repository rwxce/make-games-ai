import { expect, test } from "@playwright/test";

const state = (page) => page.evaluate(() => ({ ...window.__game.state }));

async function ready(page, path = "/play.html") {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(path);
  await page.waitForFunction(() => window.__game?.state.ready, null, { timeout: 60_000 });
  return errors;
}

async function untilGameTime(page, seconds, timeout = 120_000) {
  const from = (await state(page)).elapsed;
  await page.waitForFunction((t) => window.__game.state.elapsed >= t, from + seconds, { timeout, polling: 100 });
}

test("the autopilot clears checkpoints on the real build", async ({ page }, info) => {
  const errors = await ready(page);
  await expect.poll(async () => (await state(page)).artCar, { message: "the Blender car should replace the grey-box car in art mode" }).toBe(true);

  const start = await state(page);
  expect(start).toMatchObject({ lap: 1, gate: 1, checkpoint: 0, finished: false, bricksDown: 0, autopilot: false });

  await page.evaluate(() => window.__game.setAutopilot(true));
  await page.waitForFunction(() => window.__game.state.checkpoint >= 4 || window.__game.state.lap > 1, null, { timeout: 150_000, polling: 200 });
  const run = await state(page);
  await page.screenshot({ path: info.outputPath("art.png") });
  expect(run.elapsed, "four checkpoints should take well under 40 seconds of game time").toBeLessThan(40);
  expect(run.bricksDown, "the wall sits between checkpoints 2 and 3").toBeGreaterThan(3);

  await page.getByRole("button", { name: "Grey boxes" }).click();
  await expect.poll(async () => (await state(page)).mode).toBe("greybox");
  await expect(page.getByRole("button", { name: "Grey boxes" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("greybox.png") });
  expect(errors).toEqual([]);
});

test("the keyboard drives, and R puts the car back on the road", async ({ page }) => {
  const errors = await ready(page);
  await page.keyboard.down("ArrowUp");
  await untilGameTime(page, 2.5);
  await page.keyboard.up("ArrowUp");
  expect((await state(page)).kmh, "full throttle for 2.5 s").toBeGreaterThan(25);
  await page.keyboard.press("KeyR");
  await expect.poll(async () => (await state(page)).respawns).toBe(1);
  expect(errors).toEqual([]);
});

test("the ? button explains the keys, and Escape closes it", async ({ page }) => {
  await ready(page);
  const help = page.getByRole("button", { name: "How to play" });
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Drift (handbrake)")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Drift (handbrake)")).toBeHidden();
});

test("the race ends and offers a rematch", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => window.__game.endRace());
  await expect(page.getByRole("button", { name: "Race again" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Race again" }).click();
  await expect(page.getByRole("button", { name: "Race again" })).toBeHidden();
  await expect.poll(async () => (await state(page)).finished).toBe(false);
  expect((await state(page)).lap).toBe(1);
});

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 1080, height: 810 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("on-screen keys show up on both sides and the gas pedal drives", async ({ page, context }, info) => {
    const errors = await ready(page);
    const gas = page.getByRole("button", { name: "Accelerate" });
    const left = page.getByRole("button", { name: "Steer left" });
    await expect(gas).toBeVisible();
    await expect(left).toBeVisible();
    const g = await gas.boundingBox();
    const l = await left.boundingBox();
    expect(l.x, "steering on the left").toBeLessThan(200);
    expect(g.x, "pedals on the right").toBeGreaterThan(1080 - 200);
    const gameHeight = await page.locator(".game").evaluate((el) => el.getBoundingClientRect().height);
    expect(gameHeight, "the play page fills the screen even with Lenis loaded").toBeGreaterThan(810 - 120);

    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: g.x + g.width / 2, y: g.y + g.height / 2, id: 1 }] });
    await untilGameTime(page, 2.5);
    await expect(gas).toHaveAttribute("data-on", "");
    expect((await state(page)).kmh, "holding the gas pedal").toBeGreaterThan(20);
    await page.screenshot({ path: info.outputPath("tablet.png") });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(gas).not.toHaveAttribute("data-on", "");
    expect(errors).toEqual([]);
  });
});

test("the landing page plays itself until you take the wheel", async ({ page }) => {
  const errors = await ready(page, "/");
  await expect(page.locator("html")).toHaveClass(/lenis/);
  expect((await state(page)).autopilot).toBe(true);
  await page.getByRole("button", { name: "Take the wheel" }).click();
  await expect.poll(async () => (await state(page)).autopilot).toBe(false);
  expect((await state(page)).lap).toBe(1);
  expect(errors).toEqual([]);
});

test("the Catalan play page translates the HUD and still loads the car", async ({ page }, info) => {
  const errors = await ready(page, "/ca/play.html");
  await expect(page.locator("html")).toHaveAttribute("lang", "ca");
  await expect(page.locator(".hud-label").first()).toHaveText("Volta");
  await expect.poll(async () => (await state(page)).artCar, { message: "the model path is relocated for /ca/" }).toBe(true);
  const help = page.getByRole("button", { name: "Com es juga" });
  await help.click();
  await expect(page.getByText("Derrapar (fre de mà)")).toBeVisible();
  await page.screenshot({ path: info.outputPath("ca-help.png") });
  await expect(page.getByRole("link", { name: "CA", exact: true })).toHaveAttribute("aria-current", "true");
  expect(errors).toEqual([]);
});

test.describe("language redirect on the root page", () => {
  const landOn = async (page, languages) => {
    await page.addInitScript((l) => Object.defineProperty(navigator, "languages", { get: () => l }), languages);
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");
    return new URL(page.url()).pathname;
  };
  test("a Catalan browser goes to /ca/", async ({ page }) => {
    expect(await landOn(page, ["ca-ES", "es", "en"])).toBe("/ca/");
  });
  test("a Spanish browser goes to /es/: the first supported language wins", async ({ page }) => {
    expect(await landOn(page, ["fr-FR", "es-419", "ca"])).toBe("/es/");
  });
  test("an English or unsupported browser stays on the root page", async ({ page }) => {
    expect(await landOn(page, ["de-DE", "en-GB", "es"])).toBe("/");
  });

  test("the picker keeps the section and its choice beats the browser", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "languages", { get: () => ["ca-ES"] }));
    await page.goto("/");
    await page.waitForURL("**/ca/");
    await page.goto("/ca/#stack");
    await page.getByRole("link", { name: "EN", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/" && url.hash === "#stack");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/");
    expect(new URL(page.url()).pathname, "English was picked, so a Catalan browser stays").toBe("/");
    await page.getByRole("link", { name: "ES", exact: true }).click();
    await page.waitForURL("**/es/");
    await page.goto("/");
    await page.waitForURL("**/es/");
  });
});
