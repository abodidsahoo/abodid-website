import { expect, test } from "@playwright/test";

test("Work filters use strict AND without a page reload", async ({ page }) => {
  await page.goto("/work");
  if (await page.getByRole("heading", { name: "New work is being added." }).isVisible()) {
    await expect(page.getByText("Selected projects will appear here soon.")).toBeVisible();
    return;
  }
  await page.getByRole("button", { name: "Research", exact: true }).click();
  await page.getByRole("button", { name: "Photography", exact: true }).click();
  await expect(page).toHaveURL(/terms=photography%2Cresearch|terms=research%2Cphotography/);
  await expect(page.getByText(/projects?$/).first()).toBeVisible();
});

test("Work index collapses to one column on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/work");
  const cards = page.locator(".work-card");
  if (await cards.count() === 0) {
    await expect(page.getByRole("heading", { name: "New work is being added." })).toBeVisible();
  } else {
    await expect(cards.first()).toBeVisible();
  }
  if (await cards.count() > 1) {
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(second!.y).toBeGreaterThan(first!.y + first!.height - 2);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("existing Photography and Film routes still respond", async ({ request }) => {
  expect((await request.get("/photography")).ok()).toBe(true);
  expect((await request.get("/films")).ok()).toBe(true);
});

test("admin draft preview uses a real mobile viewport", async ({ page }) => {
  const pixel = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";
  const project = {
    id: "preview-test",
    slug: "preview-test",
    status: "draft",
    title: "Responsive Preview",
    oneLineDescription: "A draft rendered inside the production mobile viewport.",
    yearStart: 2026,
    workInProgress: false,
    limitedPublic: false,
    coverUrl: "",
    taxonomies: [],
    organisations: [],
    collaborators: [],
    links: [],
    blocks: [{
      id: "preview-grid",
      blockType: "image_grid",
      visible: true,
      content: { media: [1, 2, 3].map((id) => ({ id: String(id), url: pixel, alt: `Preview ${id}` })) },
      settings: { width: "wide", spacing: "default", columns: 3, mediaFit: "cover" },
    }],
  };
  await page.addInitScript(({ value }) => {
    window.sessionStorage.setItem("portfolio:preview:preview-test", JSON.stringify(value));
  }, { value: project });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/projects/preview?project=preview-test");
  await expect(page.getByRole("heading", { name: "Responsive Preview" })).toBeVisible();
  const columnCount = await page.locator(".portfolio-image-grid").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
  expect(columnCount).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("draft preview displays authored outcome and experiment labels across project types", async ({ page }) => {
  for (const isResearch of [false, true]) {
    const project = {
      id: "connections-test",
      slug: "sequence-room",
      title: "Connected project",
      context: "Authored brief",
      oneLineDescription: "Authored introduction",
      specificContribution: "Authored contribution",
      outcomeHeading: "Status",
      outcomeText: "The edited outcome is visible.",
      isResearch,
      blocks: [
        { id: "outcome-block", blockType: "outcome", content: { heading: "Additional result", text: "A separate authored result." } },
        { id: "experiment", blockType: "external_link", content: { label: "Open my edited experiment", url: "/lab/custom-destination" } },
        { id: "hidden", blockType: "external_link", visible: false, content: { label: "Private link", url: "/private" } },
      ],
    };
    await page.addInitScript((value) => {
      window.sessionStorage.setItem("portfolio:preview:connections-test", JSON.stringify(value));
    }, project);
    await page.goto("/admin/projects/preview?project=connections-test");
    await expect(page.getByRole("heading", { name: "Status", exact: true })).toBeVisible();
    await expect(page.getByText("The edited outcome is visible.", { exact: true })).toBeVisible();
    await expect(page.getByText("A separate authored result.", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open my edited experiment" })).toHaveAttribute("href", "/lab/custom-destination");
    await expect(page.getByRole("link", { name: "Private link" })).toHaveCount(0);
  }
});

test("new-tab preview consumes its draft snapshot and survives a reload", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("preview-transfer-seeded")) {
      localStorage.setItem("portfolio:preview-transfer:test-snapshot", JSON.stringify({
        id: "transfer-test", slug: "transfer-test", title: "Transferred draft",
        outcomeHeading: "Edited status", outcomeText: "Unsaved draft result", blocks: [],
      }));
      sessionStorage.setItem("preview-transfer-seeded", "yes");
    }
  });
  await page.goto("/admin/projects/preview?project=transfer-test&snapshot=test-snapshot");
  await expect(page.getByRole("heading", { name: "Edited status" })).toBeVisible();
  await expect(page.getByText("Unsaved draft result", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("portfolio:preview-transfer:test-snapshot"))).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Edited status" })).toBeVisible();
});

test("published Lab case studies use the same content as the project page", async ({ request }) => {
  for (const slug of ["sequence-room", "image-flick", "punctum"]) {
    const response = await request.get(`/lab/${slug}/about`);
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(html).toContain('class="rp-case"');
    expect(html).toContain(`href="https://abodid.com/work/${slug}"`);
  }
});

test("story preview preserves mixed block order and immediately applies reordered updates", async ({ page }) => {
  const project = {
    id: "sequence-test", slug: "sequence-test", title: "Story sequence",
    blocks: [
      { id: "video", blockType: "video_embed", content: { url: "https://www.youtube.com/watch?v=abcdefghijk", caption: "First video" }, settings: {} },
      { id: "gallery", blockType: "image_grid", content: { media: [{ url: "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", alt: "Second gallery" }] }, settings: {} },
      { id: "text", blockType: "body_text", content: { text: "Third text" }, settings: {} },
    ],
  };
  await page.addInitScript((value) => {
    sessionStorage.setItem("portfolio:preview:sequence-test", JSON.stringify(value));
  }, project);
  await page.goto("/admin/projects/preview?project=sequence-test");
  const blocks = page.locator(".rp-case__blocks .portfolio-blocks > .portfolio-block");
  await expect(blocks).toHaveCount(3);
  expect(await blocks.evaluateAll((items) => items.map((item) => item.className.split(" ")[1])))
    .toEqual(["portfolio-block-video_embed", "portfolio-block-image_grid", "portfolio-block-body_text"]);

  await page.evaluate((value) => {
    window.postMessage({
      type: "portfolio:preview:update",
      projectId: value.id,
      project: { ...value, blocks: [value.blocks[2], value.blocks[1], value.blocks[0]] },
    }, window.location.origin);
  }, project);
  await expect(blocks.first()).toHaveClass(/portfolio-block-body_text/);
  await expect(blocks.last()).toHaveClass(/portfolio-block-video_embed/);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("portfolio:preview:sequence-test")!).blocks[0].id)).toBe("text");
});

test("project preview loads the published website theme and refreshes it on activation", async ({ page }) => {
  let refreshes = 0;
  await page.route("**/rest/v1/design_system_settings?*", async (route) => {
    refreshes += 1;
    await route.fulfill({ json: [{
      published_tokens: {},
      published_version: refreshes,
      published_theme: {
        id: "theme-test",
        background: refreshes === 1 ? "#faf3e8" : "#dbeafe",
        foreground: "#15130f",
        corners: { style: "sharp", radii: {} },
      },
    }] });
  });
  await page.addInitScript(() => {
    localStorage.removeItem("abodid-published-design-tokens-v1");
    sessionStorage.setItem("portfolio:preview:theme-test", JSON.stringify({
      id: "theme-test", slug: "theme-test", title: "Published theme preview", blocks: [],
    }));
  });
  await page.goto("/admin/projects/preview?project=theme-test");
  await expect(page.locator("html")).toHaveAttribute("data-site-palette", "");
  await expect.poll(() => page.locator("html").evaluate((root) => root.style.getPropertyValue("--color-background"))).toBe("#faf3e8");
  await page.evaluate(() => {
    window.postMessage({ type: "portfolio:preview:update", projectId: "theme-test", refreshTheme: true }, location.origin);
  });
  await expect.poll(() => page.locator("html").evaluate((root) => root.style.getPropertyValue("--color-background"))).toBe("#dbeafe");
});

test("audio and document placements retain IDs and independent captions in preview", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("portfolio:preview:file-test", JSON.stringify({
      id: "file-test", slug: "file-test", title: "Files in a project",
      blocks: [
        { id: "audio-a", blockType: "single_image", content: { media: { id: "shared-audio", url: "/qa-recording.mp3", mimeType: "audio/mpeg", caption: "First recording caption" } } },
        { id: "document", blockType: "single_image", content: { media: { id: "document-id", url: "/qa-research.pdf", mimeType: "application/pdf", originalFilename: "Research paper.pdf", caption: "Supporting research" } } },
        { id: "audio-b", blockType: "single_image", content: { media: { id: "shared-audio", url: "/qa-recording.mp3", mimeType: "audio/mpeg", caption: "Second recording caption" } } },
      ],
    }));
  });
  await page.goto("/admin/projects/preview?project=file-test");
  await expect(page.locator("audio[controls]")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Research paper.pdf" })).toHaveAttribute("href", "/qa-research.pdf");
  await expect(page.getByText("First recording caption", { exact: true })).toBeVisible();
  await expect(page.getByText("Second recording caption", { exact: true })).toBeVisible();
  await expect(page.getByText("Supporting research", { exact: true })).toBeVisible();
});
