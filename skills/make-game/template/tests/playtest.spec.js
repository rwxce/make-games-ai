import { expect, test } from "@playwright/test";

test("an AI player collects every coin", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(() => window.__game?.state.ready);

  for (let step = 0; step < 400; step++) {
    const done = await page.evaluate(() => {
      const g = window.__game;
      const [coin] = g.coinPositions();
      if (!coin) return true;
      const p = g.playerPosition();
      const dx = coin.x - p.x;
      const dz = coin.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      g.setInput({ x: dx / len, z: dz / len });
      return false;
    });
    if (done) break;
    await page.waitForTimeout(50);
  }

  await page.screenshot({ path: info.outputPath("end.png") });
  const state = await page.evaluate(() => ({ ...window.__game.state }));
  expect(state.score).toBe(state.total);
  expect(state.won).toBe(true);
  expect(errors).toEqual([]);
});
