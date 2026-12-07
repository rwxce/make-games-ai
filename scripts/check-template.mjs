import { execSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const template = join(import.meta.dirname, "../plugins/make-games/skills/make-game/template");
const dir = mkdtempSync(join(tmpdir(), "make-games-template-"));
const run = (cmd) => execSync(cmd, { cwd: dir, stdio: "inherit" });

try {
  cpSync(template, dir, { recursive: true, filter: (src) => !/node_modules|dist|test-results/.test(src) });
  run("npm install --no-audit --no-fund");
  run("npx playwright install chromium");
  run("npm run playtest");
  console.log("template OK: a fresh copy installs, builds and passes its playtest");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
