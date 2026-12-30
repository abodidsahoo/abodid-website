import { expect, test } from '@playwright/test';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../../src/pages/photography-studio-qa.astro', import.meta.url));
const component = fileURLToPath(new URL('../../src/components/PhotographyStudioQA.jsx', import.meta.url));

test.beforeAll(async () => {
    await writeFile(component, `import { useEffect, useState } from 'react';
import PhotographyManager from './admin/PhotographyManager';
import { supabase } from '../lib/supabaseClient';
export default function PhotographyStudioQA() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getSession = async () => ({ data: { session: { access_token: 'qa-admin', user: { id: 'qa-user' } } } });
    setReady(true);
  }, []);
  return ready && <PhotographyManager />;
}`);
    await writeFile(fixture, `---
import PhotographyStudioQA from '../components/PhotographyStudioQA.jsx';
import '../styles/admin-global.css';
import '../styles/design-system.css';
import '../styles/ui-colors.css';
export const prerender = false;
---
<html class="admin-document" data-theme="light"><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><PhotographyStudioQA client:only="react" /></body></html>`);
});

test.afterAll(async () => { await Promise.all([unlink(fixture), unlink(component)]); });

const media = [1, 2, 3, 4].map((i) => ({
    id: `asset-${i}`,
    objectKey: `photos/originals/example/frame-${i}.jpg`,
    publicUrl: `https://assets.example.test/frame-${i}.jpg`,
    name: `frame-${i}.jpg`,
    mimeType: 'image/jpeg',
    catalogued: true,
}));
const photos = media.slice(0, 2).map((asset) => ({ ...asset, url: asset.publicUrl, imageTitle: 'An existing title' }));

test.beforeEach(async ({ page }) => {
    await expect.poll(async () => (await page.request.get('/photography-studio-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.route('**/rest/v1/profiles?*', (route) => route.fulfill({ json: { role: 'admin' } }));
    let series = { id: 'series-1', title: 'Field notes', slug: 'field-notes', cover_image: photos[0].url, gallery_images: photos, published: true };
    await page.route('**/rest/v1/photography?*', async (route) => {
        if (route.request().method() === 'PATCH') {
            series = { ...series, ...route.request().postDataJSON() };
            return route.fulfill({ json: series });
        }
        return route.fulfill({ json: [series] });
    });
    await page.route('**/api/admin/photography/revalidate', (route) => route.fulfill({ json: { refreshed: true } }));
    await page.route(/\/api\/admin\/media(?:\?.*)?$/, (route) => route.fulfill({ json:
        new URL(route.request().url()).searchParams.get('view') === 'tree' ? { nodes: [] } : { files: media, folders: [] },
    }));
    await page.route('https://assets.example.test/**', (route) => route.fulfill({
        contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>',
    }));
});

test('creates a folder, uploads into it, sequences the gallery and saves a mobile series', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const calls: string[] = [];
    const folder = 'photos/originals/fieldnotes';
    await page.route('**/api/admin/media/folders', (route) => {
        expect(route.request().postDataJSON()).toEqual({ parentPath: 'photos/originals', name: 'fieldnotes' });
        calls.push('folder');
        return route.fulfill({ json: { folder: { name: 'fieldnotes', path: folder } } });
    });
    await page.route('**/api/admin/media/presign', (route) => {
        expect(route.request().postDataJSON().folder).toBe(folder);
        calls.push('presign');
        return route.fulfill({ json: { uploadUrl: 'https://assets.example.test/upload', requiredHeaders: {}, objectKey: folder + '/frame-3.jpg' } });
    });
    await page.route('https://assets.example.test/upload', (route) => {
        expect(route.request().method()).toBe('PUT');
        expect(route.request().headers().authorization).toBeUndefined();
        calls.push('upload');
        return route.fulfill({ status: 200 });
    });
    await page.route('**/api/admin/media/complete', (route) => {
        calls.push('complete');
        return route.fulfill({ json: { asset: { ...media[2], objectKey: folder + '/frame-3.jpg' } } });
    });
    await page.route('**/api/admin/media/delete', () => { throw new Error('Gallery removal must never delete files'); });
    await page.goto('/photography-studio-qa');
    await page.getByRole('button', { name: /^Field notes/ }).click();
    await expect(page.getByRole('heading', { name: 'Series details' })).toBeVisible();
    await page.getByRole('button', { name: /Manage 2 photos/ }).click();
    const workspace = page.getByRole('dialog', { name: /Field notes/ });
    await expect(workspace).toBeVisible();
    await expect.poll(() => workspace.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await workspace.getByRole('button', { name: 'Add photos' }).click();
    const picker = page.getByRole('dialog', { name: 'Choose images', exact: true });
    await expect(picker).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept('fieldnotes'));
    await picker.getByRole('button', { name: 'New folder' }).click();
    await expect(picker.getByText('Drop files here · ' + folder)).toBeVisible();
    await picker.getByLabel('Insert').selectOption('0');
    await picker.locator('input[type=file]').setInputFiles({
        name: 'frame-3.jpg', mimeType: 'image/jpeg',
        buffer: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==', 'base64'),
    });
    await picker.getByRole('button', { name: 'Use 1 image' }).click();
    expect(calls).toEqual(['folder', 'presign', 'upload', 'complete']);
    const urls = () => workspace.locator('.tile .image img').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src')));
    expect(await urls()).toEqual([media[2].publicUrl, media[0].publicUrl, media[1].publicUrl]);
    await workspace.getByRole('button', { name: 'Select photo 1', exact: true }).click();
    await workspace.getByRole('button', { name: 'Select photo 2', exact: true }).click();
    await workspace.getByRole('button', { name: 'Swap positions' }).click();
    expect(await urls()).toEqual([media[0].publicUrl, media[2].publicUrl, media[1].publicUrl]);
    await workspace.getByRole('button', { name: 'Undo' }).click();
    expect((await urls())[0]).toBe(media[2].publicUrl);
    await workspace.getByRole('button', { name: 'Redo' }).click();
    await workspace.getByRole('button', { name: 'Select photo 2', exact: true }).click();
    await workspace.getByRole('button', { name: 'Set as cover' }).click();
    await expect(workspace.locator('.tile').nth(1)).toContainText('Cover');
    await workspace.getByRole('button', { name: 'Select photo 1', exact: true }).click();
    await workspace.getByRole('button', { name: 'Select photo 3', exact: true }).click();
    await workspace.getByLabel('Move to position').selectOption('1');
    expect((await urls())[0]).toBe(media[2].publicUrl);
    await workspace.getByRole('button', { name: 'Select photo 3', exact: true }).click();
    await workspace.getByRole('button', { name: 'Remove from series' }).click();
    const request = page.waitForRequest((req) => req.url().includes('/rest/v1/photography?') && req.method() === 'PATCH');
    await workspace.getByRole('button', { name: 'Save changes' }).click();
    const payload = (await request).postDataJSON();
    expect(payload.gallery_images.map((photo: { url: string }) => photo.url)).toEqual([media[2].publicUrl, media[0].publicUrl]);
    expect(payload.gallery_images[1].imageTitle).toBe('An existing title');
    expect(payload.cover_image).toBe(media[2].publicUrl);
    expect(payload.published).toBe(true);
    expect(payload.slug).toBe('field-notes');
    await expect(workspace.getByText('Photo series saved.')).toBeVisible();
});

test('reviews affected records before committing a replacement', async ({ page }) => {
    const actions: string[] = [];
    await page.route('**/api/admin/media/replace', (route) => {
        const request = route.request().postDataJSON();
        actions.push(request.action);
        expect(request.sourceUrl).toBe(media[0].publicUrl);
        expect(request.targetId).toBe(media[2].id);
        if (request.action === 'preview') return route.fulfill({ json: {
            original: 'frame-1.jpg', replacement: 'frame-3.jpg', revision: 'preview-revision',
            uses: [
                { key: 'photo', area: 'Photography', label: 'Field notes', fields: ['cover image', 'gallery images'] },
                { key: 'blog', area: 'Blog', label: 'An article', fields: ['blocks'] },
            ],
        } });
        expect(request.revision).toBe('preview-revision');
        return route.fulfill({ json: { updated: 2 } });
    });
    await page.goto('/photography-studio-qa?project=series-1');
    await page.getByRole('button', { name: /Manage 2 photos/ }).click();
    const workspace = page.getByRole('dialog', { name: /Field notes/ });
    const choose = async () => {
        await workspace.getByLabel('Actions for photo 1').click();
        await workspace.getByRole('button', { name: 'Replace everywhere…' }).click();
        const picker = page.getByRole('dialog', { name: 'Choose from Media Library' });
        await picker.getByRole('button', { name: /frame-3.jpg/ }).click();
        await picker.getByRole('button', { name: 'Use selected image' }).click();
    };
    await choose();
    const confirmation = page.getByRole('dialog', { name: 'Replace image everywhere?' });
    await expect(confirmation.getByText('Blog · An article')).toBeVisible();
    await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    expect(actions).toEqual(['preview']);
    await choose();
    await confirmation.getByRole('button', { name: 'Replace image', exact: true }).click();
    await expect(workspace.getByText('Replaced image in 2 content records.')).toBeVisible();
    expect(actions).toEqual(['preview', 'preview', 'commit']);
});
