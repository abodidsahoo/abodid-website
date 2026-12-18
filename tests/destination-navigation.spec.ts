import { expect, test, type Page } from '@playwright/test';

async function startAtWork(page: Page) {
  await page.goto('/work', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof history.state?.index === 'number');
}

function gate() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}

test('opens a real destination entry before its response, then renders it once', async ({ page }) => {
  await startAtWork(page);
  const response = gate();
  await page.route('**/research', async route => {
    await response.wait;
    await route.continue().catch(() => {});
  });
  const before = await page.evaluate(() => history.length);
  try {
    await page.locator('.journal-links a[href="/research"]').focus();
    await page.keyboard.press('Enter');
    const shell = page.locator('#destination-view[open]');
    await expect(shell).toHaveAccessibleName('Loading page');
    await expect(shell.locator('h1,h2,h3')).toHaveCount(0);
    await expect(shell.locator('.destination-content')).toHaveText('');
    await expect(shell.locator('.destination-status')).toBeHidden();
    await expect(shell.locator('[aria-busy="true"]')).toBeVisible();
    await expect(shell.locator('.destination-grid')).toBeVisible();
    await expect(page).toHaveURL(/\/research$/);
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
  } finally { response.release(); }
  await expect(page.locator('#projects-heading')).toBeVisible();
  await expect(page.locator('#destination-view')).toHaveCount(0);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await expect(page.locator('#selected-work-heading')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#projects-heading')).toBeVisible();
});

test('Back during a pending navigation cannot install a stale response', async ({ page }) => {
  await startAtWork(page);
  const response = gate();
  await page.route('**/research', async route => {
    await response.wait;
    await route.continue().catch(() => {});
  });
  try {
    await page.locator('.journal-links a[href="/research"]').evaluate((link: HTMLAnchorElement) => link.click());
    await expect(page).toHaveURL(/\/research$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/work$/);
    await expect(page.locator('#destination-view')).toHaveCount(0);
  } finally { response.release(); }
  await expect(page.locator('#selected-work-heading')).toBeVisible();
});

test('in-page actions keep their behavior, and reduced motion keeps the loading grid still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startAtWork(page);
  const shown = await page.evaluate(() => {
    for (const [href, cancelled] of [['#selected-work', false], ['/about', true]] as const) {
      const link = document.createElement('a');
      link.href = href;
      if (cancelled) link.onclick = event => event.preventDefault();
      document.body.append(link);
      link.click();
      link.remove();
    }
    return Boolean(document.querySelector('#destination-view[open]'));
  });
  expect(shown).toBe(false);
  const response = gate();
  await page.route('**/research', async route => { await response.wait; await route.continue().catch(() => {}); });
  try {
    await page.locator('.journal-links a[href="/research"]').evaluate((link: HTMLAnchorElement) => link.click());
    const tile = page.locator('#destination-view .destination-media').first();
    await expect(tile).toBeVisible();
    expect(await tile.evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none');
  } finally { response.release(); }
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 834, height: 1112 },
  { width: 1440, height: 1000 },
]) {
  test(`destination silhouettes fit and resolve across page families at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await startAtWork(page);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    for (const [path, layout] of [
      ['/research', 'grid'],
      ['/about', 'profile'],
      ['/contact', 'form'],
      ['/moodboard', 'masonry'],
      ['/films', 'films'],
      ['/reading', 'list'],
    ]) {
      const response = gate();
      const pattern = `**${path}`;
      await page.route(pattern, async route => { await response.wait; await route.continue().catch(() => {}); });
      try {
        // These links also live in the site's menu on small screens.
        await page.locator(`a[href="${path}"]`).first().evaluate((link: HTMLAnchorElement) => link.click());
        const shell = page.locator('#destination-view[open]');
        await expect(shell).toHaveAttribute('data-layout', layout);
        await expect(shell.locator('.destination-status')).toBeHidden();
        await expect(shell.locator('.destination-content')).toHaveText('');
        await expect(shell.locator('.destination-shape').first()).toBeVisible();
        expect(await shell.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        const shape = shell.locator('.destination-shape').first();
        expect(await shape.evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('destination-light');
        await expect(page).toHaveURL(new RegExp(`${path}$`));
      } finally { response.release(); }
      await expect(page.locator('body')).toHaveAttribute('data-page-path', path);
      await expect(page.locator('#destination-view')).toHaveCount(0);
      await expect(page.locator('main h1').first()).toBeVisible();
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
      await page.unroute(pattern);
    }
  });
}

test('a clicked project card never supplies visible loader text', async ({ page }) => {
  await startAtWork(page);
  const project = page.locator('.story-project[href^="/work/"]').first();
  const path = await project.getAttribute('href');
  const response = gate();
  await page.route(`**${path}`, async route => { await response.wait; await route.continue().catch(() => {}); });
  try {
    await project.click();
    const shell = page.locator('#destination-view[open]');
    await expect(shell).toHaveAttribute('data-layout', 'article');
    await expect(shell.locator('.destination-article .destination-media')).toBeVisible();
    await expect(shell.locator('.destination-content')).toHaveText('');
    await expect(shell.locator('h1,h2,h3')).toHaveCount(0);
  } finally { response.release(); }
  await expect(page.locator('body')).toHaveAttribute('data-page-path', path!);
  await expect(page.locator('#destination-view')).toHaveCount(0);
});

test('slow loads offer recovery, and high-contrast placeholders remain visible', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await startAtWork(page);
  await page.clock.install();
  const response = gate();
  await page.route('**/research', async route => { await response.wait; await route.continue().catch(() => {}); });
  try {
    await page.locator('.journal-links a[href="/research"]').evaluate((link: HTMLAnchorElement) => link.click());
    const shell = page.locator('#destination-view[open]');
    await expect(shell.locator('.destination-status')).toBeHidden();
    await page.clock.fastForward(8100);
    await expect(shell.getByRole('link', { name: 'Reload page' })).toBeVisible();
    await expect(shell.getByRole('link')).toHaveAttribute('href', /\/research$/);
    const shape = shell.locator('.destination-media').first();
    expect(await shape.evaluate(el => getComputedStyle(el).forcedColorAdjust)).toBe('none');
    expect(await shape.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    expect(await shape.evaluate(el => getComputedStyle(el, '::after').display)).toBe('none');
  } finally { response.release(); }
  await expect(page.locator('#projects-heading')).toBeVisible();
  await expect(page.locator('#destination-view')).toHaveCount(0);
});

test('standalone studio navigation hands off the same skeleton to a new document', async ({ page }) => {
  await page.goto('/podcast-studio', { waitUntil: 'domcontentloaded' });
  const link = page.locator('a[href="/podcast-studio/enquire/"]').first();
  await expect(link).toBeAttached();
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  // Observe within the click task: DOM locator assertions wait for native
  // navigation to finish, but this response is deliberately held open.
  let report!: (value: { layout: string; text: string; fields: boolean }) => void;
  const shown = new Promise<{ layout: string; text: string; fields: boolean }>(resolve => { report = resolve; });
  await page.exposeFunction('reportDestination', report);
  await page.evaluate(() => {
    window.addEventListener('click', () => {
      const shell = document.querySelector<HTMLElement>('#destination-view[open]');
      (window as any).reportDestination({
        layout: shell?.dataset.layout,
        text: shell?.querySelector('.destination-content')?.textContent,
        fields: Boolean(shell?.querySelector('.destination-fields')),
      });
    }, { once: true });
  });
  const response = gate();
  await page.route('**/podcast-studio/enquire/', async route => { await response.wait; await route.continue().catch(() => {}); });
  try {
    await link.evaluate((anchor: HTMLAnchorElement) => anchor.click());
    expect(await shown).toEqual({ layout: 'form', text: '', fields: true });
    expect(page.url()).toMatch(/\/podcast-studio\/enquire\/$/);
  } finally { response.release(); }
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('#destination-view')).toHaveCount(0);
  expect(await page.evaluate(() => performance.timeOrigin)).not.toBe(timeOrigin);
});
