import { test, expect } from '@playwright/test';
import { writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

test.describe.configure({ mode: 'serial' });
const pageFixture = fileURLToPath(new URL('../../src/pages/media-picker-qa.astro', import.meta.url));
const componentFixture = fileURLToPath(new URL('../../src/components/MediaPickerQA.jsx', import.meta.url));
test.beforeAll(async () => {
    await writeFile(componentFixture, `import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import PortfolioMediaPicker from './portfolio/admin/PortfolioMediaPicker';
export default function MediaPickerQA() {
 const [ready, setReady] = useState(false);
 const [open, setOpen] = useState(true);
 const [selected, setSelected] = useState([]);
 useEffect(() => {
  supabase.auth.getSession = async () => ({ data: { session: { access_token: 'qa-admin', user: { id: 'qa-user' } } }, error: null });
  setReady(true);
 }, []);
 return <>{ready && <PortfolioMediaPicker open={open} mediaTypes={new URLSearchParams(location.search).has('all-types') ? 'all' : 'visual'} multiple allowUncatalogued={new URLSearchParams(location.search).has('stored')} onClose={() => setOpen(false)} onSelect={setSelected} />}<output data-testid="selection">{JSON.stringify(selected)}</output></>;
}`);
    await writeFile(pageFixture, `---
import MediaPickerQA from '../components/MediaPickerQA.jsx';
import '../styles/admin-global.css';
import '../styles/portfolio-admin.css';
export const prerender = false;
---
<html class="admin-document" data-theme="light"><head><title>Media picker QA</title></head><body><MediaPickerQA client:only="react" /></body></html>`);
});
test.afterAll(async () => { await Promise.all([unlink(pageFixture), unlink(componentFixture)]); });
test.beforeEach(async ({ page }) => {
    // Astro's route watcher may still be registering the temporary QA page.
    await expect.poll(async () => (await page.request.get('/media-picker-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.route('**/rest/v1/profiles?*', (route) => route.fulfill({ json: { role: 'admin' } }));
    await page.route('https://assets.example.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" />' }));
});
const files = [1, 2].map((index) => ({
    id: `uuid-${index}`, objectKey: `photos/originals/srilanka-travel/frame-${index}.jpg`,
    name: `frame-${index}.jpg`, publicUrl: `https://assets.example.com/original-${index}.jpg`,
    mimeType: 'image/jpeg', catalogued: true, processingStatus: 'ready',
    variants: { '800': { url: `https://assets.example.com/800-${index}.webp` }, '1600': { url: `https://assets.example.com/1600-${index}.webp` } },
}));

test('shows newly catalogued photos on refresh and preserves ordered selections', async ({ page }) => {
    await page.clock.install();
    let requests = 0;
    await page.route(/\/api\/admin\/media(?:\?.*)?$/, (route) => {
        const view = new URL(route.request().url()).searchParams.get('view');
        if (view === 'tree') return route.fulfill({ json: { nodes: [] } });
        if (view === 'search-index') return route.fulfill({ json: { files: [] } });
        expect(view).toBeNull();
        expect(route.request().headers().authorization).toBe('Bearer qa-admin');
        requests += 1;
        return route.fulfill({ json: { files: requests === 1 ? files.map((file) => ({ ...file, catalogued: false, processingStatus: 'uncatalogued' })) : files, folders: [] } });
    });
    await page.goto('/media-picker-qa');
    const images = page.locator('.pmp-asset-grid > button');
    await expect(page.getByText('2 uncatalogued hidden', { exact: true })).toBeVisible();
    await expect(images).toHaveCount(0);
    await page.getByRole('button', { name: 'Refresh Media Library', exact: true }).click();
    await expect(images).toHaveCount(2);
    await expect(images.first()).toBeEnabled();
    await images.nth(1).click();
    await images.nth(0).click();
    await page.getByRole('button', { name: 'Refresh Media Library', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Use 2 images', exact: true })).toBeEnabled();
    await expect(images.nth(1).locator('.pmp-check-badge')).toHaveText('1');
    await expect(images.nth(0).locator('.pmp-check-badge')).toHaveText('2');
    await page.getByRole('button', { name: 'Use 2 images', exact: true }).click();
    const selected = JSON.parse(await page.getByTestId('selection').textContent() || '[]');
    expect(selected.map((file: any) => file.id)).toEqual(['uuid-2', 'uuid-1']);
    expect(selected[0].variants['1600'].url).toContain('1600');
    expect(selected[0].objectKey).toContain('photos/originals/srilanka-travel/');
    const completed = requests;
    await page.clock.runFor(10_000);
    expect(requests).toBe(completed);
});

test('Photography can select stored files immediately without requiring catalogue processing', async ({ page }) => {
    await page.clock.install();
    let requests = 0;
    await page.route(/\/api\/admin\/media(?:\?.*)?$/, (route) => {
        requests += 1;
        return route.fulfill({ json: { files: files.map((file) => ({ ...file, catalogued: false, processingStatus: 'uncatalogued' })), folders: [] } });
    });
    await page.goto('/media-picker-qa?stored');
    const images = page.locator('.pmp-asset-grid > button');
    await expect(images.first()).toBeEnabled();
    await expect(page.getByText('Uncatalogued', { exact: true })).toHaveCount(2);
    await images.first().click();
    await page.getByRole('button', { name: 'Use 1 image', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const completed = requests;
    await page.clock.runFor(10_000);
    expect(requests).toBe(completed);
    expect(JSON.parse(await page.getByTestId('selection').textContent() || '[]')).toHaveLength(1);
});

test('reports loading failures and supports retry without closing the picker', async ({ page }) => {
    let requests = 0;
    await page.route(/\/api\/admin\/media(?:\?.*)?$/, (route) => {
        const view = new URL(route.request().url()).searchParams.get('view');
        if (view === 'tree') return route.fulfill({ json: { nodes: [] } });
        if (view === 'search-index') return route.fulfill({ json: { files: [] } });
        requests += 1;
        return requests === 1
            ? route.fulfill({ status: 500, json: { error: 'Catalogue unavailable' } })
            : route.fulfill({ json: { files, folders: [] } });
    });
    await page.goto('/media-picker-qa');
    await expect(page.getByText('Catalogue unavailable', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Refresh Media Library', exact: true }).click();
    await expect(page.getByText('Catalogue unavailable', { exact: true })).toHaveCount(0);
    await expect(page.locator('.pmp-asset-grid > button')).toHaveCount(2);
});


test('audio and documents can be reused by ID through the Portfolio media picker', async ({ page }) => {
    const media = [
        { id: 'audio-id', objectKey: 'recordings/interview.mp3', name: 'interview.mp3', publicUrl: 'https://assets.example.com/interview.mp3', mimeType: 'audio/mpeg', catalogued: true, processingStatus: 'ready' },
        { id: 'document-id', objectKey: 'documents/research.pdf', name: 'research.pdf', publicUrl: 'https://assets.example.com/research.pdf', mimeType: 'application/pdf', catalogued: true, processingStatus: 'ready' },
    ];
    await page.route('**/api/admin/media**', (route) => {
        const view = new URL(route.request().url()).searchParams.get('view');
        return route.fulfill({ json: view === 'tree' ? { nodes: [] } : { files: media, folders: [] } });
    });
    await page.goto('/media-picker-qa?all-types');
    await expect(page.getByRole('heading', { name: 'Choose media' })).toBeVisible();
    const cards = page.locator('.pmp-asset-grid > button');
    await expect(cards).toHaveCount(2);
    await cards.nth(0).click();
    await cards.nth(1).click();
    await page.getByRole('button', { name: 'Use 2 files', exact: true }).click();
    const selected = JSON.parse(await page.getByTestId('selection').textContent() || '[]');
    expect(selected.map((item: any) => item.id)).toEqual(['audio-id', 'document-id']);
    expect(selected[0].mimeType).toBe('audio/mpeg');
    expect(selected[1].storagePath).toBe('documents/research.pdf');
});
