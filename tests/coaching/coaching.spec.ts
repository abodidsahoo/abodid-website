import { test, expect } from '@playwright/test';

const notes = [
  { slug: 'photography-memory', title: 'Photography and memory', tags: ['photography', 'memory'], href: '/obsidian-vault/photography-memory', excerpt: 'Photographs hold traces of everyday experience.', markdown: '## A connected idea\n\nOriginal writing about **memory**.\n\n[[everyday-culture]]\n\n<script>window.coachingUnsafe = true</script>\n\n<img src=x onerror="window.coachingUnsafe = true">\n\n[Unsafe](javascript:alert(1))' },
  { slug: 'everyday-culture', title: 'Everyday culture', tags: ['culture'], href: '/obsidian-vault/everyday-culture', excerpt: 'The stories we make from daily life.', markdown: 'Daily photography rituals make space for noticing.' },
];

async function mockArchive(page, options: { failSearch?: boolean; extraTag?: string; noteTitle?: string; markdown?: string; noteSet?: typeof notes } = {}) {
  const requests: string[] = [];
  await page.route('**/notes', async route => {
    const response = await route.fetch();
    const html = await response.text();
    const fixtureNotes = (options.noteSet || notes).map((note, index) => index ? note : {
      ...note, tags: options.extraTag ? [...note.tags, options.extraTag] : note.tags,
      title: options.noteTitle || note.title, markdown: options.markdown || note.markdown,
    });
    const snapshot = JSON.stringify(fixtureNotes).replace(/</g, '\\u003c');
    await route.fulfill({ response, body: html.replace(/(<script[^>]*id="oc-public-notes"[^>]*>)[\s\S]*?<\/script>/, (_, start) => start + snapshot + '</script>') });
  });
  await page.route('**/api/obsidian-coaching*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') {
      const slug = url.searchParams.get('note');
      if (slug) {
        const note = notes.find(note => note.slug === slug)!;
        return route.fulfill({ json: { note: { ...note, markdown: '## A connected idea\n\nOriginal writing about **memory**.\n\n[[everyday-culture]]\n\n<script>window.coachingUnsafe = true</script>\n\n<img src=x onerror="window.coachingUnsafe = true">\n\n[Unsafe](javascript:alert(1))' } } });
      }
      return route.fulfill({ json: { notes } });
    }
    const { intent } = request.postDataJSON();
    requests.push(intent);
    if (options.failSearch) return route.fulfill({ status: 503, json: { error: 'Search is temporarily unavailable. Browse notes instead.' } });
    return route.fulfill({ json: {
      notes, semantic: true,
      answer: intent === 'answer' ? 'Photography connects experience and memory [1].' : '',
      sources: intent === 'answer' ? [{ citation_number: 1, note_title: notes[0].title, href: notes[0].href, excerpt: notes[0].excerpt }] : [],
    } });
  });
  return requests;
}

test('published black theme applies on /notes while the original mode is light, without floating artwork', async ({ page }) => {
  await page.goto('/notes');
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    window.dispatchEvent(new CustomEvent('site-theme:published', { detail: {
      theme: { id: 'test', background: '#080808', foreground: '#fafafa', corners: { style: 'sharp' } }, tokens: {},
    } }));
  });
  await expect(page.locator('html')).toHaveAttribute('data-sharp-corners', '');
  await expect(page.locator('.oc-search')).toHaveCSS('border-top-left-radius', '0px');
  await expect(page.locator('.oc-page')).toHaveCSS('background-color', 'rgb(8, 8, 8)');
  await expect(page.locator('.oc-page')).toHaveCSS('color', 'rgb(250, 250, 250)');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', 'rgb(8, 8, 8)');
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
  await expect(page.locator('.oc-shape, .oc-geometry, .oc-orbit, .oc-booking-shape')).toHaveCount(0);
  expect(await page.locator('.oc-search input').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(24);
  await expect(page.locator('.oc-hero h1')).toHaveText('Explore my notes.');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://abodid.com/notes');
});

test('theme changes preserve text, icon, control and search highlight contrast on /notes', async ({ page }) => {
  await mockArchive(page);
  await page.goto('/notes');
  const themes = [
    { id: 'black', background: '#080808', foreground: '#fafafa' },
    { id: 'light', background: '#fdfbfc', foreground: '#19212c' },
    { id: 'cream', background: '#fff8e8', foreground: '#15130f' },
    { id: 'navy', background: '#10244a', foreground: '#f2f6ff' },
    { id: 'low-contrast', background: '#777777', foreground: '#888888' },
  ];
  for (const theme of themes) {
    await page.evaluate(theme => window.dispatchEvent(new CustomEvent('site-theme:published', { detail: { theme: { ...theme, corners: { style: 'rounded' } }, tokens: {} } })), theme);
    await expect(page.locator('.oc-page')).toHaveCSS('background-color', await page.evaluate(bg => {
      const node = document.createElement('span'); node.style.color = bg; document.body.append(node);
      const color = getComputedStyle(node).color; node.remove(); return color;
    }, theme.background));
    if (theme.id === 'low-contrast') await expect(page.locator('body')).toHaveAttribute('data-coaching-contrast', 'adjusted');
    await page.getByRole('searchbox').fill('photography');
    await expect(page.locator('.oc-suggestion-group').first()).toBeVisible();
    const contrast = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      const rgba = (value: string) => {
        ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const luminance = (rgb: number[]) => rgb.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      const ratio = (fg: string, bg: string) => {
        const a = luminance(rgba(fg)), b = luminance(rgba(bg)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      };
      const background = (node: Element): string => {
        const color = getComputedStyle(node).backgroundColor;
        return rgba(color)[3] ? color : node.parentElement ? background(node.parentElement) : 'white';
      };
      const selectors = ['.oc-hero h1', '.oc-intro', '.oc-search input', '.oc-search-hint', '.oc-notes-bar a', '.journal-brand', '.journal-links a', '.journal-toggle', '.oc-search button[type=submit]', '.oc-search-clear', '.oc-suggestion-title', '.oc-suggestion-excerpt', '.oc-suggestion-heading'];
      const text = selectors.flatMap(selector => [...document.querySelectorAll(selector)].filter(node => node.getClientRects().length).map(node => ({ selector, ratio: ratio(getComputedStyle(node).color, background(node)) })));
      const icons = [...document.querySelectorAll('.oc-page svg')].filter(node => node.getClientRects().length).map(node => ratio(getComputedStyle(node).color, background(node)));
      const field = document.querySelector('.oc-search')!;
      const title = document.querySelector('.oc-suggestion-title')!;
      const highlight = getComputedStyle(title, '::highlight(oc-quick)');
      return {
        text, icons,
        inputBorder: ratio(getComputedStyle(field).borderTopColor, background(field)),
        focus: ratio(getComputedStyle(field).outlineColor, background(field)),
        placeholder: ratio(getComputedStyle(document.querySelector('.oc-search input')!, '::placeholder').color, background(field)),
        highlight: ratio(highlight.color, highlight.backgroundColor),
      };
    });
    for (const item of contrast.text) expect(item.ratio, `${theme.id}: ${item.selector}`).toBeGreaterThanOrEqual(4.5);
    for (const ratio of contrast.icons) expect(ratio, `${theme.id}: icon`).toBeGreaterThanOrEqual(3);
    expect(contrast.inputBorder, `${theme.id}: input border`).toBeGreaterThanOrEqual(3);
    expect(contrast.focus, `${theme.id}: focus ring`).toBeGreaterThanOrEqual(3);
    expect(contrast.placeholder, `${theme.id}: placeholder`).toBeGreaterThanOrEqual(4.5);
    expect(contrast.highlight, `${theme.id}: highlight`).toBeGreaterThanOrEqual(4.5);
  }
});

test('clear icon and forced-colour controls remain usable on /notes', async ({ page }) => {
  await mockArchive(page);
  await page.goto('/notes');
  await page.getByRole('searchbox').fill('memory');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.locator('[data-coaching-suggestions]')).toBeHidden();
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(page.locator('.oc-search')).toHaveCSS('border-top-width', '1px');
  await page.getByRole('searchbox').fill('memory');
  await expect(page.locator('.oc-suggestion-title').first()).toBeVisible();
});

test('typing keeps suggestions visible without flicker and matches locally; submitting calls AI directly', async ({ page }) => {
  const requests = await mockArchive(page);
  await page.goto('/notes');
  const input = page.getByRole('searchbox');
  await input.fill('phot');
  await expect(page.locator('[data-coaching-suggestions]')).toBeVisible();
  await input.pressSequentially('graphy');
  await expect(page.locator('[data-coaching-suggestions]')).toBeVisible();
  await expect(page.locator('[data-coaching-suggestions]').getByRole('button', { name: notes[0].title })).toBeVisible();
  await expect(page.locator('.oc-suggestion-group').nth(0)).toHaveAttribute('data-match-type', 'title');
  await expect(page.locator('.oc-suggestion-group').nth(1)).toHaveAttribute('data-match-type', 'body');
  await expect(page.locator('[data-match-type="body"] .oc-suggestion-excerpt')).toContainText('photography rituals');
  expect(await page.evaluate(() => [...CSS.highlights.get('oc-quick')!].map(range => range.toString()))).toEqual(expect.arrayContaining(['Photography', 'photography']));
  expect(requests).toEqual([]);
  await input.press('Escape');
  await expect(page.locator('[data-coaching-suggestions]')).toBeHidden();
  await input.press('Enter');
  await expect(page.locator('[data-coaching-answer-panel]')).toBeVisible();
  await expect(page.locator('[data-coaching-context]')).toContainText('AI synthesis · Based on 1 original note');
  await expect(page.locator('.oc-result-list')).toHaveCount(0);
  expect(requests).toEqual(['answer']);
  const citation = page.locator('[data-coaching-answer-text] a.oc-citation');
  await expect(citation).toHaveAttribute('href', '/notes#oc-source-1');
  await expect(citation).toHaveText('[1]');
  await expect(page.locator('[data-coaching-sources] .oc-source-title')).toHaveText(notes[0].title);
  await citation.click();
  await expect(page.locator('#oc-source-1')).toHaveClass(/is-highlighted/);
  expect(requests).toEqual(['answer']);
});

test('browsing, topic discovery, safe inline reading and surprise work together on /notes', async ({ page }) => {
  await mockArchive(page);
  await page.goto('/notes');
  await page.getByRole('link', { name: 'Explore topics', exact: true }).click();
  await page.getByRole('button', { name: 'memory · 1', exact: true }).click();
  await page.getByRole('button', { name: notes[0].title }).click();
  await expect(page.locator('[data-coaching-reader]')).toBeVisible();
  await expect(page.locator('[data-coaching-note-content]')).toContainText('Original writing');
  expect(await page.evaluate(() => (window as any).coachingUnsafe)).toBeUndefined();
  expect(await page.locator('[data-coaching-note-content] script, [data-coaching-note-content] img, [data-coaching-note-content] [href^="javascript:"]').count()).toBe(0);
  await expect(page.locator('[data-coaching-canonical]')).toHaveAttribute('href', notes[0].href);
  await page.getByRole('button', { name: 'Back to notes', exact: true }).click();
  await expect(page.locator('.oc-result-list > li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Back to exploring' }).click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.getByRole('link', { name: 'Surprise me', exact: true }).click();
  await expect(page.locator('[data-coaching-reader]')).toBeVisible();
});

test('editorial note reader preserves Markdown and reflows from 320px upward on /notes', async ({ page }) => {
  const title = 'A very long note title about photography, remembering and the everyday practice of paying attention';
  const markdown = [
    '## A connected idea', 'A paragraph with **strong words**, *italic words* and `inline code`.',
    '> A thoughtful quotation.', '3. A third step\n4. A fourth step',
    '- A parent item\n  - A nested item', '- [x] A finished task\n- [ ] An unfinished task',
    '```js\nconst originalFormatting = true;\n```',
    '| A table heading | Another heading |\n| --- | --- |\n| ' + 'A-long-table-cell-'.repeat(30) + ' | A value |',
    '[A long link](https://example.com/' + 'unbroken-path-'.repeat(40) + ')',
  ].join('\n\n');
  await mockArchive(page, { noteTitle: title, markdown });
  await page.goto('/notes');
  await page.getByRole('link', { name: 'Browse all notes', exact: true }).click();
  await page.getByRole('button', { name: title }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.locator('.oc-reader strong')).toHaveText('strong words');
  await expect(page.locator('.oc-reader em')).toHaveCSS('font-style', 'italic');
  await expect(page.locator('.oc-reader ol').first()).toHaveAttribute('start', '3');
  await expect(page.locator('.oc-reader input[type=checkbox]')).toHaveCount(2);
  await expect(page.locator('.oc-reader input[type=checkbox]').first()).toBeChecked();
  await expect(page.locator('.oc-reader pre code')).toContainText('const originalFormatting = true;');
  await expect(page.getByRole('button', { name: 'Back to exploring' })).toHaveCount(0);
  for (const width of [320, 360, 390, 480, 767, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.locator('.oc-reader').evaluate(element => {
      const rect = element.getBoundingClientRect();
      const title = getComputedStyle(element.querySelector('h1')!);
      const prose = getComputedStyle(element.querySelector('.oc-note-prose')!);
      const meta = getComputedStyle(element.querySelector('.oc-note-meta')!);
      return { width: rect.width, x: rect.x, titleSize: parseFloat(title.fontSize), body: parseFloat(prose.fontSize), line: parseFloat(prose.lineHeight), metadata: parseFloat(meta.fontSize), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(layout.width).toBeLessThanOrEqual(720);
    expect(layout.x).toBeGreaterThanOrEqual(width < 768 ? 20 : 24);
    expect(layout.titleSize).toBeGreaterThanOrEqual(width < 768 ? 28 : 32);
    expect(layout.titleSize).toBeLessThanOrEqual(width < 768 ? 32 : 48);
    expect(layout.body).toBe(18);
    expect(layout.line).toBeCloseTo(30.6);
    expect(layout.metadata).toBe(14);
    expect(layout.overflow, `horizontal overflow at ${width}px`).toBe(false);
    for (const action of await page.locator('.oc-note-action').all()) {
      const box = await action.boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('reader back, browser history and shuffle preserve the loaded results and exact scroll position on /notes', async ({ page }) => {
  const manyNotes = Array.from({ length: 96 }, (_, index) => ({ ...notes[0], slug: `note-${index}`, title: `An archive note ${index}`, href: `/obsidian-vault/note-${index}` }));
  const requests = await mockArchive(page, { noteSet: manyNotes });
  await page.goto('/notes');
  await page.getByRole('searchbox').fill('memory');
  await page.getByRole('link', { name: 'Browse all notes', exact: true }).click();
  await page.getByRole('button', { name: 'Show more notes', exact: true }).click();
  await expect(page.locator('.oc-result-list > li')).toHaveCount(80);
  const selected = page.locator('.oc-result-list button').nth(65);
  await selected.scrollIntoViewIfNeeded();
  const originScroll = await page.evaluate(() => {
    (window as any).preservedNoteList = document.querySelector('.oc-result-list');
    return scrollY;
  });
  await selected.click();
  await expect(page.locator('[data-coaching-note-title]')).toHaveText('An archive note 65');
  await expect(page.locator('[data-coaching-archive-view]')).toHaveAttribute('inert', '');
  await page.goBack();
  await expect(page.locator('[data-coaching-context]')).toHaveText('All public notes');
  await expect(page.getByRole('searchbox')).toHaveValue('memory');
  await expect(page.locator('.oc-result-list > li')).toHaveCount(80);
  expect(await page.evaluate(() => (window as any).preservedNoteList === document.querySelector('.oc-result-list'))).toBe(true);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(originScroll, 0);
  await page.goForward();
  await expect(page.locator('[data-coaching-note-title]')).toHaveText('An archive note 65');
  await page.getByRole('button', { name: 'Another note', exact: true }).click();
  await expect(page.locator('[data-coaching-note-title]')).not.toHaveText('An archive note 65');
  await page.getByRole('button', { name: 'Back to notes', exact: true }).click();
  await expect(page.locator('.oc-result-list > li')).toHaveCount(80);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(originScroll, 0);
  expect(requests).toEqual([]);
});

test('failed AI request recovers through local browsing on /notes', async ({ page }) => {
  await mockArchive(page, { failSearch: true });
  await page.goto('/notes');
  await page.getByRole('searchbox').fill('memory');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.locator('[data-coaching-status]')).toContainText('temporarily unavailable');
  await page.getByRole('link', { name: 'Browse all notes', exact: true }).click();
  await expect(page.locator('.oc-result-list > li')).toHaveCount(2);
});

test('coaching page focuses on executives, booking, and FAQs with timezone support', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/obsidian-coaching');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://abodid.com/obsidian-coaching');
  await expect(page.locator('.oc-coaching-hero h1')).toContainText('More room for decisions.');
  await expect(page.locator('[data-coaching-booking]')).toHaveAttribute('href', /^https:\/\/cal\.com\/abodid\/30min\?timeZone=/);
  await expect(page.locator('[data-coaching-booking]')).toHaveAttribute('target', '_blank');
  await expect(page.locator('[data-coaching-timezone]')).toContainText('Available days and times');
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
  await expect(page.locator('.oc-faq h2')).toHaveText('FAQs');
  const firstSummary = page.locator('.oc-faq summary').first();
  await firstSummary.click();
  await expect(page.locator('.oc-faq details').first()).toHaveAttribute('open', '');
  await expect(page.locator('.oc-notes-bridge a[href="/notes"]')).toBeVisible();
  await expect(page.locator('.oc-notes-bridge a[href="/obsidian-vault"]')).toBeVisible();
  await expect(page.locator('#site-footer')).toBeVisible();
});

test('Original dark mode keeps navigation and discovery readable on /notes', async ({ page }) => {
  await page.goto('/notes');
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('site-theme:published', { detail: { theme: null, tokens: {} } }));
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await expect(page.locator('.oc-page')).toHaveCSS('color', 'rgb(248, 250, 252)');
  await expect(page.locator('.journal-brand')).toHaveCSS('color', 'rgb(248, 250, 252)');
  await expect(page.locator('.oc-notes-bar a').first()).toHaveCSS('color', 'rgb(248, 250, 252)');
});

test('route navigation reinitializes /notes once', async ({ page }) => {
  const requests = await mockArchive(page);
  await page.goto('/notes');
  await page.locator('.journal-brand').click();
  await page.waitForURL('/');
  // The shared destination router updates history before replacing the DOM.
  await expect(page.locator('[data-coaching-page]')).toHaveCount(0);
  await page.goBack();
  await page.waitForURL('/notes');
  await expect(page.locator('[data-coaching-page][data-ready="true"]')).toBeVisible();
  await page.getByRole('searchbox').fill('memory');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.locator('[data-coaching-answer-panel]')).toBeVisible();
  await expect(page.locator('[data-coaching-sources] li')).toHaveCount(1);
  expect(requests).toEqual(['answer']);
});

test('quick matching and note reading work offline without any API request on /notes', async ({ page, context }) => {
  const requests = await mockArchive(page);
  await page.goto('/notes');
  await expect(page.locator('[data-coaching-page][data-ready="true"]')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('searchbox').fill('ritals');
  await expect(page.locator('[data-match-type="body"] .oc-suggestion-title')).toHaveText('Everyday culture');
  await page.locator('[data-match-type="body"] button').click();
  await expect(page.locator('[data-coaching-note-content]')).toContainText('Daily photography rituals');
  expect(requests).toEqual([]);
});

test('unsupported custom highlighting falls back to safe marks on /notes', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'Highlight', { value: undefined, configurable: true }); });
  await mockArchive(page);
  await page.goto('/notes');
  await page.getByRole('searchbox').fill('photgraphy');
  await expect(page.locator('[data-match-type="title"] .oc-suggestion-title mark')).toHaveText('Photography');
  await expect(page.locator('[data-match-type="body"] mark')).toHaveText('photography');
});

test('tags absent from titles and bodies appear as highlighted local metadata matches on /notes', async ({ page }) => {
  const requests = await mockArchive(page, { extraTag: 'visual-archive' });
  await page.goto('/notes');
  await page.getByRole('searchbox').fill('visual-archve');
  const group = page.locator('[data-match-type="tag"]');
  await expect(group.locator('.oc-suggestion-title')).toHaveText('Photography and memory');
  await expect(group.locator('.oc-suggestion-excerpt')).toContainText('visual-archive');
  expect(await page.evaluate(() => [...CSS.highlights.get('oc-quick')!].map(range => range.toString()))).toContain('archive');
  await page.getByRole('button', { name: 'Show all 1 keyword matches' }).click();
  await expect(page.locator('.oc-result-excerpt')).toContainText('visual-archive');
  expect(requests).toEqual([]);
});
