import { test, expect } from '@playwright/test';

const mockSearchPayload = {
  items: [
    {
      title: 'Evening memory archive notes',
      type: 'Note',
      href: '/obsidian-vault/evening-memory',
      excerpt: 'Remembering photography and obsidian notes from London.',
      tags: ['obsidian', 'memory'],
    },
    {
      title: 'Obsidian coaching for founders & directors',
      type: 'Service',
      href: '/obsidian-coaching',
      excerpt: 'One-to-one Obsidian coaching and private knowledge architecture for executives, directors and founders.',
      tags: ['obsidian', 'coaching', 'founders'],
    },
    {
      title: 'Photography',
      type: 'Page',
      href: '/photography',
      excerpt: 'Curated visual archive of selected photographic series.',
      tags: ['photography', 'visual'],
    },
    {
      title: 'Experimental photography archive notes',
      type: 'Writing',
      href: '/blog/experimental-photography',
      excerpt: 'Long-form reflection on analog printing and memory.',
      tags: ['essay', 'photography'],
    },
    {
      title: 'Into the Flux',
      type: 'Project',
      href: '/work/into-the-flux',
      excerpt: 'An abandoned London garage transformed into a public exhibition in two days.',
      tags: ['exhibition', 'creative direction'],
    },
    {
      title: 'Photography and memory',
      type: 'Note',
      href: '/obsidian-vault/photography-memory',
      excerpt: 'Photographs hold traces of everyday experience.',
      tags: ['photography', 'memory'],
    },
    {
      title: 'YouTube Downloader',
      type: 'Tool',
      href: '/tools/youtube-downloader',
      excerpt: 'Extract clean YouTube video and audio streams directly in the browser.',
      tags: ['youtube', 'video', 'utility'],
    },
  ],
};

async function mockSiteSearch(page) {
  await page.route('**/api/site-search.json', async route => {
    await route.fulfill({ json: mockSearchPayload });
  });
}

test('global header is compact and unified across regular, coaching, and tutoring pages', async ({ page }) => {
  for (const path of ['/', '/obsidian-coaching', '/obsidian-tutoring', '/notes']) {
    await page.goto(path);
    const bar = page.locator('.journal-bar');
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(60);
    expect(box!.height).toBeLessThanOrEqual(76);
    await expect(page.locator('.journal-brand')).toHaveText('abodid.');
    const brandPx = await page.locator('.journal-brand').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(brandPx).toBeGreaterThanOrEqual(20);
    expect(brandPx).toBeLessThanOrEqual(28);
    await expect(page.locator('.journal-links a')).toHaveText(['Work', 'Research', 'Lab', 'About']);
    await expect(page.locator('.journal-dot')).toHaveCount(0);
    await expect(page.locator('.journal-collaborate')).toHaveCount(0);
    await expect(page.locator('.journal-search-toggle')).toBeVisible();
    await expect(page.locator('.journal-toggle')).toBeVisible();
  }
});

test('global search supports suggestions, recent history, live matches, Enter results view, keyboard nav, and mutual exclusivity', async ({ page }) => {
  await mockSiteSearch(page);
  await page.goto('/obsidian-coaching');

  const searchBtn = page.locator('.journal-search-toggle');
  const menuBtn = page.locator('.journal-toggle');
  const searchPanel = page.locator('#site-global-search');
  const visualPanel = page.locator('#site-visual-index');
  const input = page.locator('#global-search-input');

  await searchBtn.click();
  await expect(searchPanel).toBeVisible();
  await expect(input).toBeFocused();
  await expect(searchPanel.getByText('Suggested')).toBeVisible();

  await input.fill('obsidian');
  await expect(searchPanel.locator('.gs-result-row').first()).toContainText('Obsidian coaching');
  await expect(searchPanel.locator('.gs-result-type').first()).toHaveText('Service');

  await input.press('Enter');
  await expect(searchPanel.locator('.gs-results-bar')).toContainText('2 results for');

  await input.press('ArrowDown');
  await expect(searchPanel.locator('.gs-result-row').first()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(searchPanel).toBeHidden();
  await expect(searchBtn).toBeFocused();

  await searchBtn.click();
  await expect(searchPanel.getByText('Recent searches')).toBeVisible();
  await expect(searchPanel.getByRole('button', { name: 'obsidian', exact: true })).toBeVisible();
  await searchPanel.getByRole('button', { name: 'Clear history' }).click();
  await expect(searchPanel.getByText('Recent searches')).toHaveCount(0);

  // Outside-click backdrop dismissal
  await page.mouse.click(10, 820);
  await expect(searchPanel).toBeHidden();

  // Mutual exclusivity with Visual Index
  await menuBtn.click();
  await expect(visualPanel).toBeVisible();
  await expect(searchPanel).toBeHidden();
  await expect(visualPanel.locator('#site-index-heading')).toHaveText('Visual Index');
  await expect(visualPanel.locator('.nh-visual__spread:visible')).toHaveCount(1);

  await searchBtn.click();
  await expect(searchPanel).toBeVisible();
  await expect(visualPanel).toBeHidden();
});

test('mobile header collapses cleanly and search + Visual Index stack without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSiteSearch(page);
  await page.goto('/obsidian-tutoring');

  await expect(page.locator('.journal-brand')).toBeVisible();
  await expect(page.locator('.journal-links')).toBeHidden();
  await expect(page.locator('.journal-search-toggle')).toBeVisible();
  await expect(page.locator('.journal-toggle')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.locator('.journal-search-toggle').click();
  const container = page.locator('#site-global-search .gs-container');
  const paddingLeft = await container.evaluate(el => getComputedStyle(el).paddingLeft);
  expect(paddingLeft).toBe('20px');
  await page.locator('#global-search-input').fill('obsidian');
  await expect(page.locator('#site-global-search .gs-result-row').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.locator('.journal-toggle').click();
  await expect(page.locator('#site-visual-index')).toBeVisible();
  const navBox = await page.locator('.nh-visual__nav:visible').boundingBox();
  const featureBox = await page.locator('.nh-visual__feature:visible').boundingBox();
  expect(navBox!.y).toBeLessThan(featureBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('site-search endpoint only indexes public paths and excludes admin/private routes', async ({ request }) => {
  const response = await request.get('/api/site-search.json');
  expect(response.ok()).toBe(true);
  const { items } = await response.json();
  expect(Array.isArray(items)).toBe(true);
  expect(items.length).toBeGreaterThan(10);
  for (const item of items) {
    expect(item.href).toMatch(/^\//);
    expect(item.href).not.toMatch(/^\/(?:admin|api|login|unauthorized|feedback|archive)\b/);
  }
});

test('global search overlay uses borderless field, single clear icon, separate close control, simple rows, and exact-title relevance', async ({ page }) => {
  await mockSiteSearch(page);
  await page.goto('/work');

  const searchBtn = page.locator('.journal-search-toggle');
  const searchPanel = page.locator('#site-global-search');
  const form = searchPanel.locator('[data-global-search-form]');
  const input = searchPanel.locator('[data-global-search-input]');
  const clearBtn = searchPanel.locator('[data-global-search-clear]');
  const closeBtn = searchPanel.locator('[data-global-search-close]');

  await searchBtn.click();
  await expect(searchPanel).toBeVisible();

  // Single clear button hidden when empty; separate close-overlay control visible without duplicate icon
  await expect(clearBtn).toBeHidden();
  await expect(closeBtn).toBeVisible();
  await expect(closeBtn).toHaveText('Close');
  await expect(closeBtn.locator('svg')).toHaveCount(0);

  // Borderless search field: zero borders, complete search SVG circle, and never a nested input outline
  const borderCheck = await searchPanel.evaluate((panel) => {
    const formEl = panel.querySelector('[data-global-search-form]')!;
    const inputEl = panel.querySelector('[data-global-search-input]')!;
    const searchIconEl = panel.querySelector('.gs-search-icon');
    const pStyle = getComputedStyle(panel);
    const fStyle = getComputedStyle(formEl);
    const iStyle = getComputedStyle(inputEl);
    return {
      panelBorders: [pStyle.borderTopWidth, pStyle.borderBottomWidth],
      formBorders: [fStyle.borderTopWidth, fStyle.borderRightWidth, fStyle.borderBottomWidth, fStyle.borderLeftWidth],
      formOutlineOnPointerOpen: fStyle.outlineStyle,
      inputBorders: [iStyle.borderTopWidth, iStyle.borderRightWidth, iStyle.borderBottomWidth, iStyle.borderLeftWidth],
      inputOutlineStyle: iStyle.outlineStyle,
      searchIconCircles: searchIconEl?.querySelectorAll('circle').length ?? 0,
      searchIconPaths: searchIconEl?.querySelectorAll('path').length ?? 0,
    };
  });
  expect(borderCheck.panelBorders).toEqual(['0px', '0px']);
  expect(borderCheck.formBorders).toEqual(['0px', '0px', '0px', '0px']);
  expect(borderCheck.formOutlineOnPointerOpen).toBe('none');
  expect(borderCheck.inputBorders).toEqual(['0px', '0px', '0px', '0px']);
  expect(borderCheck.inputOutlineStyle).toBe('none');
  expect(borderCheck.searchIconCircles).toBe(1);
  expect(borderCheck.searchIconPaths).toBe(1);

  // Keyboard navigation reveals single outer focus ring on .gs-form without inner input outline
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  const kbOutline = await searchPanel.evaluate((panel) => {
    const formEl = panel.querySelector('[data-global-search-form]')!;
    const inputEl = panel.querySelector('[data-global-search-input]')!;
    return {
      formOutlineStyle: getComputedStyle(formEl).outlineStyle,
      inputOutlineStyle: getComputedStyle(inputEl).outlineStyle,
    };
  });
  expect(kbOutline.formOutlineStyle).toBe('solid');
  expect(kbOutline.inputOutlineStyle).toBe('none');

  // Prioritise exact title match ("Photography") over prefix/substring/excerpt hits
  await input.fill('photography');
  await expect(clearBtn).toBeVisible();
  await expect(searchPanel.locator('.gs-result-row')).toHaveCount(4);

  const titles = await searchPanel.locator('.gs-result-title').allTextContents();
  expect(titles).toEqual([
    'Photography',
    'Photography and memory',
    'Experimental photography archive notes',
    'Evening memory archive notes',
  ]);

  // Verify simple row anatomy: title, short context, category, right SVG arrow, zero row border, zero Unicode arrows
  const rowAudit = await searchPanel.locator('.gs-result-row').first().evaluate((row) => {
    const style = getComputedStyle(row);
    const arrow = row.querySelector('svg.gs-result-arrow');
    const title = row.querySelector('.gs-result-title');
    const excerpt = row.querySelector('.gs-result-excerpt');
    const type = row.querySelector('.gs-result-type');
    return {
      borderBottom: style.borderBottomWidth,
      hasTitle: Boolean(title?.textContent?.trim()),
      hasExcerpt: Boolean(excerpt?.textContent?.trim()),
      hasType: Boolean(type?.textContent?.trim()),
      hasArrowSvg: Boolean(arrow),
      arrowBox: arrow?.getBoundingClientRect(),
      hasUnicodeArrow: /[↗→←↑↓]/.test(row.textContent || ''),
    };
  });
  expect(rowAudit.borderBottom).toBe('0px');
  expect(rowAudit.hasTitle).toBe(true);
  expect(rowAudit.hasExcerpt).toBe(true);
  expect(rowAudit.hasType).toBe(true);
  expect(rowAudit.hasArrowSvg).toBe(true);
  expect(rowAudit.arrowBox?.width).toBe(18);
  expect(rowAudit.hasUnicodeArrow).toBe(false);

  // Clear button resets query & keeps focus in input
  await clearBtn.click();
  await expect(input).toHaveValue('');
  await expect(clearBtn).toBeHidden();
  await expect(input).toBeFocused();

  // Separate close control dismisses overlay cleanly
  await closeBtn.click();
  await expect(searchPanel).toBeHidden();
});

test('global search remains responsive across tablet, mobile, dark, and palette themes', async ({ page }) => {
  await mockSiteSearch(page);
  for (const vp of [
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto('/about');
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-site-palette', 'custom');
      document.documentElement.style.setProperty('--site-palette-ink', '#a30021');
      document.documentElement.style.setProperty('--site-palette-paper', '#f9f8f3');
    });

    await page.locator('.journal-search-toggle').click();
    await page.locator('#global-search-input').fill('photography');
    await expect(page.locator('#site-global-search .gs-result-row').first()).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, `Unexpected overflow at ${vp.width}px`).toBe(false);

    await page.locator('[data-global-search-close]').click();
    await expect(page.locator('#site-global-search')).toBeHidden();
  }
});
