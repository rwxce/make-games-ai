import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const [url = "http://localhost:4174", out = "clips/clip.webm", seconds = "8", script = "forward"] = process.argv.slice(2);
const size = { width: 1080, height: 1920 };
const dir = resolve(out, "..");
mkdirSync(dir, { recursive: true });

const plans = {
  forward: [{ ms: 6000, input: { forward: 1 } }],
  wander: [
    { ms: 2000, input: { forward: 1 } },
    { ms: 1200, input: { forward: 1, steer: 1 } },
    { ms: 2000, input: { forward: 1 } },
    { ms: 1200, input: { forward: 1, steer: -1 } },
  ],
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: size, recordVideo: { dir, size } });
const page = await context.newPage();
await page.goto(url);
await page.waitForFunction(() => window.__game?.state.ready, null, { timeout: 60_000 });
const deadline = Date.now() + Number(seconds) * 1000;
const plan = existsSync(script) ? JSON.parse(readFileSync(script, "utf8")) : plans[script];
if (!plan) throw new Error(`unknown plan "${script}": pass a preset (${Object.keys(plans)}) or a JSON file of {ms, input} steps`);
for (const step of plan) {
  if (Date.now() > deadline) break;
  await page.evaluate((i) => window.__game.setInput(i), step.input);
  await page.waitForTimeout(Math.min(step.ms, deadline - Date.now()));
}
await page.waitForTimeout(Math.max(0, deadline - Date.now()));
const video = page.video();
await context.close();
await browser.close();
renameSync(await video.path(), out);
console.log(`clip saved: ${out}`);
