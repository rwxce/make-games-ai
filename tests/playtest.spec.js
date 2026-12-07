import { expect, test } from "@playwright/test";

const state = (page) => page.evaluate(() => ({ ...window.__game.state }));

async function hold(page, input, gameSeconds) {
  const from = (await state(page)).timeLeft;
  await page.evaluate((i) => window.__game.setInput(i), input);
  await page.waitForFunction((t) => window.__game.state.timeLeft <= t, from - gameSeconds, { timeout: 120_000, polling: 100 });
  await page.evaluate(() => window.__game.setInput({ forward: 0, steer: 0 }));
}

async function settle(page, gameSeconds) {
  const from = (await state(page)).timeLeft;
  await page.waitForFunction((t) => window.__game.state.timeLeft <= t, from - gameSeconds, { timeout: 60_000, polling: 100 });
}

test("the AI drives into the wall and knocks bricks down", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/play.html");
  await page.waitForFunction(() => window.__game?.state.ready, null, { timeout: 60_000 });

  await expect.poll(async () => (await state(page)).artCar, { message: "the Blender car should replace the grey-box car in art mode" }).toBe(true);
  const start = await state(page);
  expect(start.bricksDown).toBe(0);
  expect(start.timeLeft).toBeGreaterThan(40);

  await hold(page, { forward: 1 }, 6);
  await settle(page, 1.5);
  const hit = await state(page);
  await page.screenshot({ path: info.outputPath("art.png") });

  expect(hit.speed).toBeGreaterThanOrEqual(0);
  expect(hit.bricksDown, "driving straight ahead should topple bricks").toBeGreaterThan(8);

  await page.getByRole("button", { name: "Grey boxes" }).click();
  await expect.poll(async () => (await state(page)).mode).toBe("greybox");
  await expect(page.getByRole("button", { name: "Grey boxes" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("greybox.png") });

  await hold(page, { forward: -1, steer: 1 }, 1.5);
  expect(errors).toEqual([]);
});

test("the round ends and offers a replay", async ({ page }) => {
  await page.goto("/play.html");
  await page.waitForFunction(() => window.__game?.state.ready, null, { timeout: 60_000 });
  await page.evaluate(() => { window.__game.state.timeLeft = 0.5; });
  await expect(page.getByRole("button", { name: "Play again" })).toBeVisible({ timeout: 10_000 });
});
