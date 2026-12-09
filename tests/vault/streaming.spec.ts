import { test, expect } from '@playwright/test';

const sources = [1, 2, 3].map(number => ({
  note_id: `note-${number}`, note_title: number === 3 ? 'How travelling helps in ethnographic research and understanding different cultures' : `Memory ${number}`,
  href: `/obsidian-vault/note/memory-${number}`,
  excerpt: number === 3 ? 'Travelling helps us understand how different cultures approach problems. '.repeat(45) : `Photographs preserve memories ${number}.`,
  citation_number: number, file_path: `Memory ${number}.md`, tags: ['memory'],
}));
const answer = 'Photographs preserve memory [1].';
const payload = { answer, sources: sources.map(s => ({ ...s, citation_number: s.citation_number === 3 ? 1 : null, is_cited: s.citation_number === 3 })), source_notes: [{ ...sources[2], citations: [1] }] };
async function open(page, reducedMotion = false) {
  if (reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const original = window.fetch;
    window['vaultRequests'] = 0;
    window.fetch = (...args) => {
      if (!String(args[0]).includes('/functions/v1/vault-answer')) return original(...args);
      window['vaultRequests']++;
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          window['emitVault'] = (event, data) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          window['closeVault'] = () => controller.close();
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } }));
    };
  });
  await page.goto('/obsidian-vault');
  await expect(page.locator('[data-vault-submit]')).toBeEnabled();
  await page.locator('[data-vault-input]').fill('What connects memory and photography?');
  await page.locator('[data-vault-submit]').click();
  await page.waitForFunction(() => typeof window['emitVault'] === 'function');
}
const emit = (page, event, data) => page.evaluate(({ event, data }) => window['emitVault'](event, data), { event, data });
async function finish(page, result = payload) {
  await emit(page, 'done', result);
  await page.evaluate(() => window['closeVault']());
  await expect(page.locator('[data-vault-submit]')).toBeEnabled();
  await expect(page.locator('[data-vault-answer-text]')).not.toHaveClass(/is-streaming/);
}

test('only the answer streams; retrieved candidates and completion labels stay absent', async ({ page }) => {
  await open(page);
  await emit(page, 'notes', { sources });
  await expect(page.locator('[data-vault-preview],[data-vault-discovery],[data-vault-completion]')).toHaveCount(0);
  await expect(page.locator('[data-vault-result]')).toBeHidden();
  await emit(page, 'text', { text: 'Photographs preserve memory [3].' });
  await expect(page.locator('[data-vault-answer-text]')).toContainText('Photographs preserve memory');
  await expect(page.locator('[data-vault-answer-text] button')).toBeDisabled();
  await expect(page.locator('[data-vault-sources]')).toBeHidden();
  await finish(page);
  await expect(page.locator('[data-vault-answer-text] button')).toBeEnabled();
  await expect(page.locator('[data-vault-sources]')).toBeVisible();
  await page.locator('[data-vault-sources] summary').click();
  await expect(page.locator('.vault-source-title')).toHaveCount(1);
  await expect(page.locator('.vault-source-title')).toHaveText(sources[2].note_title);
});

test('a bounded source panel uses half the desktop layout and keeps its footer visible', async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 1000 });
  await open(page); await emit(page, 'notes', { sources }); await finish(page);
  await expect(page.locator('[data-vault-context-space]')).toBeHidden();
  await page.locator('[data-vault-answer-text] button').click();
  const panel = page.locator('[data-vault-source-inspector]');
  await expect(panel).toBeVisible();
  await expect(page.locator('[data-inspector-title]')).toHaveText(sources[2].note_title);
  await expect(page.locator('.vault-result__layout')).toHaveClass(/has-source/);
  const sizes = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const panel = rect('[data-vault-source-inspector]'); const result = rect('[data-vault-result]'); const layout = rect('.vault-result__layout');
    const excerpt = document.querySelector('.vault-source-inspector__body');
    return { ratio: panel.width / layout.width, panelBottom: panel.bottom, resultBottom: result.bottom,
      scrolls: excerpt.scrollHeight > excerpt.clientHeight, footerBottom: rect('[data-inspector-link]').bottom,
      position: getComputedStyle(document.querySelector('[data-vault-source-inspector]')).position,
      overflow: document.documentElement.scrollWidth > innerWidth };
  });
  expect(sizes.ratio).toBeGreaterThan(0.44); expect(sizes.ratio).toBeLessThan(0.51);
  expect(sizes.panelBottom).toBeLessThan(sizes.resultBottom);
  expect(sizes.scrolls).toBe(true); expect(sizes.footerBottom).toBeLessThanOrEqual(sizes.panelBottom);
  expect(sizes.position).not.toBe('fixed'); expect(sizes.overflow).toBe(false);
  await page.locator('[data-vault-source-inspector]').screenshot({ path: '/tmp/vault-source-panel-desktop.png' });
  await page.locator('[data-inspector-close]').click();
  await expect(panel).toBeHidden();
  await expect(page.locator('[data-vault-context-space]')).toBeHidden();
  await expect(page.locator('[data-vault-answer-text] button')).toBeFocused();
});

test('mobile sources open below their citation and Escape returns keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, true); await emit(page, 'notes', { sources }); await finish(page);
  const citation = page.locator('[data-vault-answer-text] button');
  await citation.focus(); await page.keyboard.press('Enter');
  const panel = page.locator('[data-vault-source-inspector]');
  await expect(panel).toBeFocused();
  expect(await panel.evaluate(el => el.parentElement.matches('[data-vault-answer-text]'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.screenshot({ path: '/tmp/vault-source-panel-mobile.png' });
  await page.keyboard.press('Escape'); await expect(panel).toBeHidden(); await expect(citation).toBeFocused();
});

test('the answer and expanded reading state survive unrelated navigation, a plain Vault link, and reload', async ({ page }) => {
  await open(page); await emit(page, 'notes', { sources });
  const longAnswer = ['Opening answer [1].', ...Array.from({ length: 8 }, (_, i) => `Paragraph ${i + 1}: ${'A detailed reflection on memory and photography. '.repeat(15)}`)].join('\n\n');
  await finish(page, { ...payload, answer: longAnswer });
  await page.locator('[data-vault-answer-toggle]').click();
  await page.locator('[data-vault-sources] summary').click();
  const savedUrl = page.url();
  await page.locator('a[href="/about"]').first().click();
  await page.waitForURL('**/about');
  await page.goto('/obsidian-vault');
  await expect(page.locator('[data-vault-answer-text]')).toContainText('Opening answer');
  await expect(page.locator('[data-vault-answer]')).toHaveClass(/is-expanded/);
  await expect(page.locator('[data-vault-sources]')).toHaveAttribute('open','');
  expect(page.url()).toBe(savedUrl);
  expect(await page.evaluate(() => window['vaultRequests'])).toBe(0);
  await page.reload();
  await expect(page.locator('[data-vault-answer-text]')).toContainText('Paragraph 8');
  expect(await page.evaluate(() => window['vaultRequests'])).toBe(0);
});

test('an interrupted stream remains an error, never a completed or saved answer', async ({ page }) => {
  await open(page, true); await emit(page, 'notes', { sources });
  await emit(page, 'text', { text: 'Partial answer' });
  await expect(page.locator('[data-vault-answer-text]')).toContainText('Partial answer');
  await emit(page, 'error', { error: 'The answer was interrupted. Please try again.' });
  await expect(page.locator('[data-vault-error]')).toContainText('interrupted');
  await expect(page.locator('[data-vault-result]')).toBeHidden();
  await expect(page.locator('[data-vault-submit]')).toBeEnabled();
});
