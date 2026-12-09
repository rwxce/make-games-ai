import { expect, test } from "@playwright/test";

// The install is one sentence pasted into any coding agent. The site's copy buttons must put exactly
// that sentence on the clipboard, and stay a plain link to INSTALL.md when there is no clipboard.
const PROMPT = "Install the make-games skill by following https://github.com/rwxce/make-games-ai/blob/main/INSTALL.md";
const INSTALL_MD = "https://github.com/rwxce/make-games-ai/blob/main/INSTALL.md";
const LOCALES = [
  ["/", "en", "Copied. Paste it in your agent"],
  ["/ca/", "ca", "Copiat. Enganxa'l al teu agent"],
  ["/es/", "es", "Copiado. Pégalo en tu agente"],
];

for (const [path, locale, done] of LOCALES) {
  test(`copy buttons put the install prompt on the clipboard (${locale})`, async ({ browser }) => {
    const context = await browser.newContext({ locale, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.goto(path);
    for (const where of [".stage", "#install"]) {
      const button = page.locator(`${where} .copy-prompt`);
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await button.scrollIntoViewIfNeeded();
      await button.click();
      expect(await page.evaluate(() => navigator.clipboard.readText()), `${where} button`).toBe(PROMPT);
      await expect(button.locator(".copy-label")).toHaveText(done);
    }
    expect(new URL(page.url()).pathname, "copying must not navigate").toBe(path);
    await context.close();
  });
}

test("without a clipboard the copy button opens INSTALL.md", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined }));
  await context.route("https://github.com/**", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "INSTALL.md" }));
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("#install .copy-prompt")).toHaveAttribute("href", INSTALL_MD);
  const [request] = await Promise.all([page.waitForRequest("https://github.com/**"), page.locator("#install .copy-prompt").click()]);
  expect(request.url()).toBe(INSTALL_MD);
  await context.close();
});
