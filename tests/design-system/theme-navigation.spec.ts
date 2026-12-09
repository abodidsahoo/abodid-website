import { expect, test, type Page } from "@playwright/test";

async function headerBackground(page: Page) {
  return page.locator(".journal-header").evaluate(header => getComputedStyle(header).backgroundColor);
}

test.beforeEach(async ({ page }) => {
  // Keep the Original palette deterministic without changing the live publication.
  await page.route("**/rest/v1/design_system_settings?**", route => route.fulfill({ json: [] }));
});

for (const theme of ["light", "dark"] as const) {
  test(`Original ${theme} mode survives links, history and reload`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme === "light" ? "dark" : "light" });
    await page.addInitScript(savedTheme => localStorage.setItem("theme", savedTheme), theme);
    await page.goto("/work");
    await page.waitForFunction(() => typeof history.state?.index === "number");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const background = await headerBackground(page);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);

    const expectTheme = async (path: string) => {
      await expect(page.locator("body")).toHaveAttribute("data-page-path", path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe(theme);
      expect(await headerBackground(page)).toBe(background);
      // The test must exercise client navigation, rather than full page loads.
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
    };

    for (const path of ["/research", "/about", "/work"]) {
      await page.locator(`.journal-links a[href="${path}"]`).click();
      await expectTheme(path);
    }
    await page.goBack();
    await expectTheme("/about");
    await page.goForward();
    await expectTheme("/work");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(await headerBackground(page)).toBe(background);
  });
}

test("system light mode survives navigation when site storage is blocked", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Storage blocked", "SecurityError"); },
    });
  });
  await page.goto("/work");
  await page.waitForFunction(() => typeof history.state?.index === "number");
  const background = await headerBackground(page);
  await page.locator('.journal-links a[href="/research"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-page-path", "/research");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe("light");
  expect(await headerBackground(page)).toBe(background);
});
