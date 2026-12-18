import { test, expect } from '@playwright/test';
import { loadEnv } from 'vite';

const env = loadEnv('development', process.cwd(), 'PUBLIC_');
const supabaseUrl = new URL(env.PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co');
const storageKey = `sb-${supabaseUrl.hostname.split('.')[0]}-auth-token`;

for (const publish of [false, true]) {
  test(`hyphenated photography slugs can be typed and ${publish ? 'published' : 'saved as drafts'}`, async ({ page }) => {
    const user = { id: 'photography-admin-test', email: 'admin@example.test', aud: 'authenticated', role: 'authenticated' };
    const session = {
      access_token: 'photography-test-token', refresh_token: 'photography-test-refresh',
      token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    };
    let saved: Record<string, unknown> | null = null;
    const writes: Record<string, unknown>[] = [];

    // Keep every external request isolated from production data.
    await page.route('https://**', route => route.abort());
    await page.route(`${supabaseUrl.origin}/rest/v1/**`, async route => {
      const table = new URL(route.request().url()).pathname.split('/').pop();
      if (table === 'profiles') {
        await route.fulfill({ json: { role: 'admin' } });
      } else if (table === 'photography') {
        if (route.request().method() !== 'GET') {
          const payload = route.request().postDataJSON();
          writes.push(payload);
          saved = { ...payload, id: 'hyphenated-series-test' };
          await route.fulfill({ json: saved });
        } else {
          await route.fulfill({ json: saved ? [saved] : [] });
        }
      } else {
        await route.fulfill({ json: [] });
      }
    });
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'Disabled in photography test' } }));
    await page.route('**/api/admin/photography/revalidate', route => route.fulfill({ json: { refreshed: true } }));
    await page.addInitScript(({ storageKey, session }) => {
      localStorage.setItem(storageKey, JSON.stringify(session));
    }, { storageKey, session });

    await page.goto('/admin/dashboard?section=photography&action=new');
    const title = page.getByRole('textbox', { name: 'Title', exact: true });
    const slug = page.getByRole('textbox', { name: 'URL slug', exact: true });
    await expect(slug).toBeEditable();
    await title.fill('Funeral - A Photo Series');
    await slug.fill('');
    await slug.pressSequentially('funeral-');
    await expect(slug).toHaveValue('funeral-');
    await slug.pressSequentially('photo-series');
    await expect(slug).toHaveValue('funeral-photo-series');
    await page.getByRole('button', { name: publish ? 'Publish' : 'Create draft', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ title: 'Funeral - A Photo Series', slug: 'funeral-photo-series', published: publish });
    await expect(slug).toHaveValue('funeral-photo-series');

    // Pasted text is cleaned only on save, including whitespace and repeated dashes.
    await slug.fill('  Café -- Funeral Photo-Series---  ');
    await expect(slug).toHaveValue('  Café -- Funeral Photo-Series---  ');
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(slug).toHaveValue('cafe-funeral-photo-series');
    expect(writes).toHaveLength(2);
    expect(writes[1]).toMatchObject({ slug: 'cafe-funeral-photo-series', published: publish });
    await page.reload();
    await expect(slug).toHaveValue('cafe-funeral-photo-series');
    await expect(title).toHaveValue('Funeral - A Photo Series');
  });
}

for (const refreshFails of [false, true]) {
  test(`project order auto-saves before ${refreshFails ? 'reporting a cache refresh failure' : 'refreshing the public listing'}`, async ({ page }) => {
    const user = { id: 'photography-admin-test', email: 'admin@example.test', aud: 'authenticated', role: 'authenticated' };
    const session = {
      access_token: 'photography-test-token', refresh_token: 'photography-test-refresh',
      token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    };
    const projects = ['First project', 'Second project', 'Third project'].map((title, index) => ({
      id: `project-${index}`, title, slug: `project-${index}`, gallery_images: [], published: true, sort_order: index,
    }));
    const updates: Array<{ id: string; sort_order: number }> = [];
    let completedWrites = 0;
    let refreshCount = 0;
    let finishRefresh!: () => void;
    const refreshGate = new Promise<void>(resolve => { finishRefresh = resolve; });
    await page.route('https://**', route => route.abort());
    await page.route(`${supabaseUrl.origin}/rest/v1/**`, async route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/profiles')) return route.fulfill({ json: { role: 'admin' } });
      if (url.pathname.endsWith('/photography')) {
        if (route.request().method() === 'PATCH') {
          updates.push({ id: url.searchParams.get('id')!.replace('eq.', ''), ...route.request().postDataJSON() });
          completedWrites += 1;
          return route.fulfill({ json: null });
        }
        return route.fulfill({ json: projects });
      }
      return route.fulfill({ json: [] });
    });
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'Disabled in photography test' } }));
    await page.route('**/api/admin/photography/revalidate', async route => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers().authorization).toBe('Bearer photography-test-token');
      expect(completedWrites).toBe(3);
      refreshCount += 1;
      await refreshGate;
      await route.fulfill(refreshFails
        ? { status: 502, json: { error: 'Cache unavailable' } }
        : { json: { refreshed: true } });
    });
    await page.addInitScript(({ storageKey, session }) => {
      localStorage.setItem(storageKey, JSON.stringify(session));
    }, { storageKey, session });

    await page.goto('/admin/dashboard?section=photography');
    const handle = page.getByRole('button', { name: 'Reorder First project', exact: true });
    await handle.focus();
    await handle.press('Space');
    await handle.press('ArrowDown');
    await handle.press('Space');
    await expect.poll(() => refreshCount).toBe(1);
    expect(updates).toEqual([
      { id: 'project-1', sort_order: 0 },
      { id: 'project-0', sort_order: 1 },
      { id: 'project-2', sort_order: 2 },
    ]);
    await expect(page.getByText('Saving order…', { exact: true })).toBeVisible();
    await expect(page.getByText('Series order saved.', { exact: true })).toHaveCount(0);
    await expect(handle).toBeDisabled();
    finishRefresh();
    await expect(page.getByText('Saving order…', { exact: true })).toHaveCount(0);
    await expect(page.getByText(refreshFails
      ? 'Changes saved, but the public listing could not be refreshed. Save again to retry.'
      : 'Series order saved.', { exact: true })).toBeVisible();
    await expect(handle).toBeEnabled();
  });
}
