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

for (const viewport of [
  { width: 390, height: 844 },
  { width: 834, height: 1112 },
  { width: 1440, height: 1000 },
]) {
  test(`About keeps its published canvas on every transition frame at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const publication = {
      tokens: {}, version: 1,
      theme: { background: '#2d0674', foreground: '#85ffd6', corners: { style: 'rounded', radii: {} } },
    };
    await page.addInitScript(value => localStorage.setItem('abodid-published-design-tokens-v1', JSON.stringify(value)), publication);
    await page.goto('/work', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof history.state?.index === 'number');
    await page.evaluate(() => {
      const samples: Array<{ phase: string; canvas: string; body: string; main: string }> = [];
      (window as any).aboutCanvasSamples = samples;
      const sample = (phase: string) => {
        if (document.body?.dataset.pagePath !== '/about') return;
        samples.push({
          phase,
          canvas: getComputedStyle(document.documentElement).backgroundColor,
          body: getComputedStyle(document.body).backgroundColor,
          main: getComputedStyle(document.querySelector('.story-about-main')!).backgroundColor,
        });
      };
      // The route loader reads layout in its capture listener. Read immediately
      // afterward too, to catch a transition already started by unthemed paint.
      document.addEventListener('astro:after-swap', () => sample('after-swap'), true);
      let frames = 0;
      const observe = () => {
        sample('frame');
        if (++frames < 90) requestAnimationFrame(observe);
        else (window as any).aboutCanvasSamplesDone = true;
      };
      requestAnimationFrame(observe);
    });
    await page.locator('a[href="/about"]').first().evaluate((link: HTMLAnchorElement) => link.click());
    await expect(page.locator('#about-name')).toBeVisible();
    await page.waitForFunction(() => (window as any).aboutCanvasSamplesDone);
    const samples = await page.evaluate(() => (window as any).aboutCanvasSamples as Array<{ phase: string; canvas: string; body: string; main: string }>);
    expect(samples.length).toBeGreaterThan(5);
    expect(samples.filter(sample => sample.body !== 'rgb(45, 6, 116)' || sample.canvas !== sample.body || sample.main !== sample.body)).toEqual([]);
  });
}
