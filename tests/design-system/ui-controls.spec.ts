import { expect, test, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const THEME_CONFIGS = [
  {
    name: "original-light",
    apply: async () => {},
  },
  {
    name: "original-dark",
    apply: async (page: Page) => {
      await page.evaluate(() => {
        document.documentElement.setAttribute("data-theme", "dark");
      });
    },
  },
  {
    name: "crimson-cream-divider",
    apply: async (page: Page) => {
      await page.evaluate(() => {
        const root = document.documentElement;
        root.setAttribute("data-site-palette", "custom");
        root.setAttribute("data-site-corners", "sharp");
        root.setAttribute("data-header-footer-style", "lines");
        root.setAttribute("data-divider-navigation", "");
        root.style.setProperty("--site-palette-ink", "#a30021");
        root.style.setProperty("--site-palette-paper", "#f9f8f3");
      });
    },
  },
];

const CORE_ROUTES = [
  "/",
  "/about",
  "/work",
  "/research",
  "/blog",
  "/reading",
  "/press",
  "/photography",
  "/films",
  "/obsidian-coaching",
  "/notes",
  "/research-papers",
];

const UNICODE_ARROW_RE = /[↗→←↑↓]/;

for (const theme of THEME_CONFIGS) {
  test.describe(`UI controls theme: ${theme.name}`, () => {
    for (const vp of VIEWPORTS) {
      test(`shared UI links and buttons render cleanly on desktop/mobile (${vp.name})`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });

        for (const route of ["/", "/about", "/work", "/obsidian-coaching"]) {
          await page.goto(route, { waitUntil: "domcontentloaded" });
          await theme.apply(page);

          // 1. No horizontal overflow
          const fitsViewport = await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          );
          expect(fitsViewport, `Horizontal overflow on ${route} (${theme.name} / ${vp.name})`).toBe(true);

          // 2. Filled & outlined buttons never underline at rest
          const buttonUnderlineViolations = await page.evaluate(() => {
            const selectors = [
              "button",
              ".ui-button",
              ".btn",
              "a.cta-button",
              "a.header-cta",
              "a.site-header__contact",
              "a.work-back",
              ".oc-primary-button",
              ".press-topic",
              ".films-action-btn",
              ".back-link",
            ];
            const nodes = Array.from(document.querySelectorAll(selectors.join(", ")));
            return nodes
              .filter((el) => (el as HTMLElement).checkVisibility?.())
              .filter((el) => {
                if (el.closest(".inline-enquiry__submit-row") === null && el.classList.contains("ui-text-link")) {
                  return false;
                }
                const style = getComputedStyle(el);
                return style.textDecorationLine.includes("underline");
              })
              .map((el) => `${el.tagName}.${el.className}: ${el.textContent?.trim()}`);
          });
          expect(
            buttonUnderlineViolations,
            `Button underline violation at rest on ${route} (${theme.name} / ${vp.name})`,
          ).toEqual([]);

          // 3. Action TextLinks use inline-flex, align-items center, 8px gap, SVG icons, and no default underline
          const textLinkViolations = await page.evaluate(() => {
            const links = Array.from(document.querySelectorAll(".ui-text-link--action")) as HTMLElement[];
            return links
              .filter((el) => el.checkVisibility?.())
              .flatMap((el) => {
                const errors: string[] = [];
                const style = getComputedStyle(el);
                if (style.display !== "inline-flex" && style.display !== "flex") {
                  errors.push(`display=${style.display}`);
                }
                if (style.alignItems !== "center") {
                  errors.push(`alignItems=${style.alignItems}`);
                }
                if (style.columnGap !== "8px") {
                  errors.push(`columnGap=${style.columnGap}`);
                }
                if (style.textDecorationLine.includes("underline")) {
                  errors.push(`linkTextDecoration=${style.textDecorationLine}`);
                }
                const label = el.querySelector(".ui-text-link__label");
                if (label && getComputedStyle(label).textDecorationLine.includes("underline")) {
                  errors.push(`labelDefaultDecoration=${getComputedStyle(label).textDecorationLine}`);
                }
                const svg = el.querySelector("svg.ui-control-icon");
                if (svg && getComputedStyle(svg).textDecorationLine.includes("underline")) {
                  errors.push(`iconDecoration=${getComputedStyle(svg).textDecorationLine}`);
                }
                if (/[↗→←↑↓]/.test(el.textContent || "")) {
                  errors.push(`unicodeArrow="${el.textContent?.trim()}"`);
                }
                return errors.length ? [`${el.getAttribute("href") || el.textContent?.trim()}: ${errors.join(", ")}`] : [];
              });
          });
          expect(
            textLinkViolations,
            `Action TextLink violations on ${route} (${theme.name} / ${vp.name})`,
          ).toEqual([]);
        }
      });
    }

    test(`hover & focus behavior on buttons, action links, and inline prose links`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });

      // Check action link underline behavior + non-underlined buttons on /
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await theme.apply(page);

      const actionLink = page.locator(".ui-text-link--action:visible").first();
      if (await actionLink.count()) {
        await actionLink.scrollIntoViewIfNeeded();
        await actionLink.hover();
        const hoverState = await actionLink.evaluate((el) => {
          const label = el.querySelector(".ui-text-link__label");
          const icon = el.querySelector("svg.ui-control-icon");
          return {
            linkDeco: getComputedStyle(el).textDecorationLine,
            labelDeco: label ? getComputedStyle(label).textDecorationLine : null,
            iconDeco: icon ? getComputedStyle(icon).textDecorationLine : null,
          };
        });
        expect(hoverState.linkDeco).not.toContain("underline");
        if (hoverState.labelDeco !== null) {
          expect(hoverState.labelDeco).toContain("underline");
        }
        if (hoverState.iconDeco !== null) {
          expect(hoverState.iconDeco).toBe("none");
        }
      }

      // Check /obsidian-coaching primary button (href="#book-a-session" and external link)
      await page.goto("/obsidian-coaching", { waitUntil: "domcontentloaded" });
      await theme.apply(page);
      const primaryButtons = page.locator(".oc-primary-button");
      const count = await primaryButtons.count();
      expect(count).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < count; i++) {
        const btn = primaryButtons.nth(i);
        await btn.scrollIntoViewIfNeeded();
        await btn.hover();
        const deco = await btn.evaluate((el) => getComputedStyle(el).textDecorationLine);
        expect(deco).toBe("none");
        expect(await btn.locator("svg.ui-control-icon").count()).toBe(1);
      }

      // Check standalone action link has no default underline, and inline editorial link keeps persistent underline
      const ocAction = page.locator(".oc-inline-link.ui-text-link--action").first();
      await expect(ocAction).toBeVisible();
      await ocAction.hover();
      const ocLabelDeco = await ocAction.locator(".ui-text-link__label").evaluate((el) => getComputedStyle(el).textDecorationLine);
      expect(ocLabelDeco).toContain("underline");

      const inlineEmailLink = page.locator(".oc-booking .oc-small a").first();
      await expect(inlineEmailLink).toBeVisible();
      const inlineDeco = await inlineEmailLink.evaluate((el) => getComputedStyle(el).textDecorationLine);
      expect(inlineDeco).toContain("underline");

      // Keyboard focus-visible indicator check
      await page.keyboard.press("Tab");
      const activeOutline = await page.evaluate(() => {
        const focused = document.activeElement as HTMLElement | null;
        if (!focused) return null;
        const style = getComputedStyle(focused);
        return { tag: focused.tagName, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
      });
      if (activeOutline && activeOutline.tag !== "BODY") {
        expect(activeOutline.outlineStyle).not.toBe("none");
        expect(activeOutline.outlineWidth).not.toBe("0px");
      }
    });
  });
}

test("rendered site routes have no Unicode arrow glyphs in controls and valid icon alignment", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });

  for (const route of CORE_ROUTES) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const controlArrows = await page.evaluate((arrowSource) => {
      const re = new RegExp(arrowSource);
      const controls = Array.from(document.querySelectorAll("a, button")) as HTMLElement[];
      return controls
        .filter((el) => el.checkVisibility?.())
        .filter((el) => {
          // Ignore prose-only or article card links that happen to contain literal arrow text in titles; inspect UI controls
          const isUiControl =
            el.classList.contains("ui-button") ||
            el.classList.contains("ui-text-link") ||
            el.classList.contains("ui-icon-button") ||
            el.classList.contains("btn") ||
            el.classList.contains("press-topic") ||
            el.classList.contains("press-reset") ||
            el.classList.contains("films-action-btn") ||
            el.classList.contains("oc-primary-button") ||
            el.classList.contains("oc-note-action") ||
            Boolean(el.closest("header, footer, nav"));
          return isUiControl && re.test(el.textContent || "");
        })
        .map((el) => `${el.tagName}.${el.className}: "${el.textContent?.trim()}"`);
    }, UNICODE_ARROW_RE.source);

    expect(controlArrows, `Unicode arrow in UI control on ${route}`).toEqual([]);
  }
});
