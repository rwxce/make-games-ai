import { defineConfig, devices } from "@playwright/test";

// PORT=4174 pnpm playtest when 4173 is taken (another worktree's preview).
const port = Number(process.env.PORT ?? 4173);

export default defineConfig({
  testDir: "tests",
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    video: { mode: "on", size: { width: 1280, height: 720 } },
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    command: `pnpm build:site && PORT=${port} pnpm preview`,
    url: `http://localhost:${port}/play.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
