import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  UI_ICONS,
  getButtonClassNames,
  getIconButtonClassNames,
  getTextLinkClassNames,
  isExternalHref,
  isSectionHref,
  resolveArrowIconName,
} from "../../src/components/ui/icons.js";

test("shared arrow resolution maps destinations to the expected SVG icon names", () => {
  assert.equal(isSectionHref("#enquiry"), true);
  assert.equal(isSectionHref("/about"), false);

  assert.equal(isExternalHref("https://example.com"), true);
  assert.equal(isExternalHref("mailto:hello@abodid.com"), true);
  assert.equal(isExternalHref("/about", "_blank"), true);
  assert.equal(isExternalHref("/about"), false);

  assert.equal(resolveArrowIconName({ href: "#book-a-session" }), "arrow-down");
  assert.equal(resolveArrowIconName({ href: "/work" }), "arrow-right");
  assert.equal(resolveArrowIconName({ href: "https://example.com" }), "arrow-up-right");
  assert.equal(resolveArrowIconName({ href: "mailto:hello@abodid.com" }), "arrow-up-right");
  assert.equal(resolveArrowIconName({ href: "/research", target: "_blank" }), "arrow-up-right");

  assert.equal(resolveArrowIconName({ href: "/work", direction: "left" }), "arrow-left");
  assert.equal(resolveArrowIconName({ href: "/work", direction: "up" }), "arrow-up");
  assert.equal(resolveArrowIconName({ href: "/work", icon: "download" }), "download");
  assert.equal(resolveArrowIconName({ href: "/work", icon: false }), null);

  for (const name of ["arrow-down", "arrow-up", "arrow-right", "arrow-left", "arrow-up-right", "close", "check"]) {
    assert.ok(Array.isArray(UI_ICONS[name]) && UI_ICONS[name].length > 0, `Missing SVG paths for ${name}`);
  }
});

test("shared UI component class builders produce explicit variants and modifiers", () => {
  assert.equal(
    getButtonClassNames({ variant: "outline", size: "lg", pill: true, fullWidth: true, className: "custom" }),
    "ui-button ui-button--outline ui-button--lg ui-button--pill ui-button--full custom",
  );
  assert.equal(
    getTextLinkClassNames({ variant: "action", className: "nav-cta" }),
    "ui-text-link ui-text-link--action nav-cta",
  );
  assert.equal(
    getTextLinkClassNames({ variant: "inline" }),
    "ui-text-link ui-text-link--inline",
  );
  assert.equal(
    getIconButtonClassNames({ variant: "filled", size: "sm", shape: "circle" }),
    "ui-icon-button ui-icon-button--filled ui-icon-button--sm ui-icon-button--circle",
  );
});

test("design-system CSS standardizes alignment, 8px gaps, focus rings, and non-underlined buttons", async () => {
  const uiControlsCss = await readFile(new URL("../../src/styles/ui-controls.css", import.meta.url), "utf8");
  const globalCss = await readFile(new URL("../../src/styles/global.css", import.meta.url), "utf8");
  const siteThemeCss = await readFile(new URL("../../src/styles/site-theme.css", import.meta.url), "utf8");
  const visualIndexCss = await readFile(new URL("../../src/styles/visual-index.css", import.meta.url), "utf8");
  const designSystemCss = await readFile(new URL("../../src/styles/design-system.css", import.meta.url), "utf8");

  assert.match(uiControlsCss, /@layer ui-controls/);
  assert.match(uiControlsCss, /display:\s*inline-flex;/);
  assert.match(uiControlsCss, /align-items:\s*center;/);
  assert.match(uiControlsCss, /gap:\s*8px;/);
  assert.match(uiControlsCss, /min-block-size:\s*44px;/);
  assert.match(uiControlsCss, /\.ui-button:hover[\s\S]*?text-decoration:\s*none;/);
  assert.match(uiControlsCss, /\.ui-text-link--action > \.ui-text-link__label[\s\S]*?text-decoration-line:\s*none;/);
  assert.match(uiControlsCss, /\.ui-text-link--action:is\(:hover, :focus-visible\) > \.ui-text-link__label[\s\S]*?text-decoration-line:\s*underline;/);
  assert.match(uiControlsCss, /\.ui-text-link--inline[\s\S]*?text-decoration-line:\s*underline;/);

  assert.match(globalCss, /@import url\("\.\/ui-controls\.css"\);/);
  assert.doesNotMatch(siteThemeCss, /:where\(button,\s*\.btn,\s*\[role="button"\]\):where\(:hover,\s*:active\)[\s\S]*?text-decoration:\s*underline/);
  assert.doesNotMatch(visualIndexCss, /\.nav-study :is\(a,\s*button,\s*summary\):hover\s*\{\s*text-decoration:\s*underline/);
  assert.doesNotMatch(designSystemCss, /\.link-destination-arrow\s*\{[^}]*!important/);
  assert.match(designSystemCss, /--type-brand-size:\s*clamp\(1\.25rem,\s*1\.05rem \+ 0\.7vw,\s*1\.75rem\);/);
  for (const relativePath of [
    "../../src/components/JournalHeader.astro",
    "../../src/components/SiteHeader.astro",
    "../../src/components/SiteFooter.astro",
    "../../src/components/NextNavigation.astro",
  ]) {
    const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
    assert.match(source, /abodid\./, `${relativePath} missing abodid. wordmark`);
    assert.doesNotMatch(source, /abodid\.com/, `${relativePath} still renders abodid.com wordmark`);
  }
});

test("consolidated site components and public pages replace Unicode arrows with SVG UiIcons", async () => {
  const unicodeArrows = /[↗→←↑↓]/;
  const consolidatedFiles = [
    "../../src/components/SiteHeader.astro",
    "../../src/components/JournalHeader.astro",
    "../../src/components/SiteFooter.astro",
    "../../src/components/DigestPostcard.astro",
    "../../src/components/Newsletter.astro",
    "../../src/components/NextNavigation.astro",
    "../../src/components/navigation/VisualSection.jsx",
    "../../src/components/SideMenuRail.jsx",
    "../../src/components/PressFilter.jsx",
    "../../src/components/PortfolioFilter.jsx",
    "../../src/components/FilmsFilter.jsx",
    "../../src/components/BlogFilter.jsx",
    "../../src/components/ResearchFilter.jsx",
    "../../src/components/VaultAskSection.astro",
    "../../src/components/WorkshopBriefPage.astro",
    "../../src/components/feedback/WorkshopFeedbackHub.astro",
    "../../src/components/research/ResearchCaseStudy.astro",
    "../../src/pages/press.astro",
    "../../src/pages/photography/index.astro",
    "../../src/pages/films.astro",
    "../../src/pages/obsidian-coaching.astro",
    "../../src/pages/notes.astro",
    "../../src/pages/archival-bootcamp.astro",
    "../../src/pages/atlasofpeopleandpictures.astro",
    "../../src/pages/academic-portfolio.astro",
    "../../src/pages/research-papers/[slug].astro",
  ];

  for (const relativePath of consolidatedFiles) {
    const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
    assert.equal(
      unicodeArrows.test(source),
      false,
      `${relativePath} still contains a Unicode directional arrow glyph`,
    );
  }
});
