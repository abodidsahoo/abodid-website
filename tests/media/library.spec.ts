import { test, expect } from '@playwright/test';
import { writeFile, unlink, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';

test.describe.configure({ mode: 'serial' });

const selectionAction = async (page: any, name: string) => {
    await page.getByRole('button', { name: 'More file actions', exact: true }).click();
    await page.getByRole('menuitem', { name, exact: true }).click();
};

const chooseMediaType = async (page: any, type: string) => {
    const chips = page.getByRole('group', { name: 'Filter files by type' });
    if (await chips.isVisible()) {
        const labels: Record<string, string> = { all: 'All files', images: 'Images', videos: 'Videos', documents: 'Documents', audio: 'Audio', other: 'Other' };
        await chips.getByRole('button', { name: labels[type], exact: true }).click();
    } else await page.getByRole('combobox', { name: 'File type', exact: true }).selectOption(type);
};

const fixture = fileURLToPath(new URL('../../src/pages/media-library-qa.astro', import.meta.url));
test.beforeAll(async () => {
    await writeFile(fixture, `---
import MediaLibrary from '../components/admin/MediaLibrary.jsx';
import '../styles/admin-base.css';
import '../styles/admin-global.css';
export const prerender = false;
---
<html class="admin-document" data-theme="light"><head><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Media Library QA</title></head><body><MediaLibrary client:only="react" accessToken="qa-admin" /><style is:global>:root { --font-sans:Arial,sans-serif; --admin-page-content-max:1600px; } html[data-theme="light"] { color-scheme:light; } html[data-theme="dark"] { color-scheme:dark; } body { background:var(--bg-color); color:var(--text-primary); margin:0; padding:20px; } * { box-sizing:border-box; }</style></body></html>`);
});
test.afterAll(async () => { await unlink(fixture); });

test('prefetches folders, reuses navigation and local filters, and invalidates listings after edits', async ({ page }) => {
    const counts = { all: 0, documents: 0 };
    const refreshes: Array<string | null> = [];
    let name = 'Folder book.pdf';
    await page.route('**/api/admin/media?*', async (route) => {
        const params = new URL(route.request().url()).searchParams;
        if (params.get('view') === 'tree') return route.fulfill({ json: { nodes: null } });
        const folder = params.get('folder');
        if (folder) counts.documents += 1;
        else { counts.all += 1; refreshes.push(params.get('refresh')); }
        await new Promise((resolve) => setTimeout(resolve, 150));
        await route.fulfill({ json: {
            files: [{ objectKey: 'documents/book.pdf', name: folder ? name : `All: ${name}`, folderPath: 'documents', mimeType: 'application/pdf', fileSize: 20 }],
            folders: folder ? [] : [{ name: 'documents', path: 'documents' }], totalCount: 1,
        } });
    });
    await page.route('**/api/admin/media/metadata', async (route) => {
        name = route.request().postDataJSON().name;
        await route.fulfill({ json: { name, altText: '' } });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.goto('/media-library-qa');
    await expect(page.getByRole('checkbox', { name: 'Select All: Folder book.pdf', exact: true })).toBeVisible();
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    const documents = sidebar.getByRole('button', { name: 'documents', exact: true });
    await documents.hover();
    await expect.poll(() => counts.documents).toBe(1);
    await page.mouse.move(0, 0);
    await documents.click(); // Joins the in-flight prefetch instead of fetching twice.
    await expect(page.getByRole('checkbox', { name: 'Select Folder book.pdf', exact: true })).toBeVisible();
    expect(counts.documents).toBe(1);
    await chooseMediaType(page, 'documents');
    await page.getByRole('combobox', { name: 'Sort media', exact: true }).selectOption('name-asc');
    await expect(page.getByRole('checkbox', { name: 'Select Folder book.pdf', exact: true })).toBeVisible();
    expect(counts.documents).toBe(1);
    // Return to the original filter to verify the cached All files response.
    await chooseMediaType(page, 'all');
    await page.getByRole('combobox', { name: 'Sort media', exact: true }).selectOption('date-desc');
    await sidebar.getByRole('button', { name: 'Studio Drive', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Select All: Folder book.pdf', exact: true })).toBeVisible();
    expect(counts.all).toBe(1);
    expect(refreshes).toEqual([null]);
    await documents.click();
    await page.getByRole('checkbox', { name: 'Select Folder book.pdf', exact: true }).check();
    await selectionAction(page, 'Details');
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await page.getByRole('textbox', { name: 'File name', exact: true }).fill('Renamed.pdf');
    await page.getByRole('dialog').getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await sidebar.getByRole('button', { name: 'Studio Drive', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Select All: Renamed.pdf', exact: true })).toBeVisible();
    expect(refreshes).toEqual([null, 'catalogue']);
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect.poll(() => refreshes).toEqual([null, 'catalogue', '1']);
    await expect(page.getByRole('checkbox', { name: 'Select All: Renamed.pdf', exact: true })).toBeVisible();
});

const files = ['Book.pdf', 'Notes.txt', 'Design.psd'].map((name, index) => ({
    objectKey: `documents/${name.toLowerCase()}`, name, mimeType: ['application/pdf', 'text/plain', 'application/octet-stream'][index],
    publicUrl: `https://assets.example/${name}`, fileSize: 20, createdAt: '2026-11-04T00:00:00Z',
}));

test('image details can be entered and reopened after saving', async ({ page }) => {
    const image = {
        objectKey: 'photos/morning.jpg', name: 'morning.jpg', mimeType: 'image/jpeg',
        publicUrl: 'https://assets.example/morning.jpg', altText: 'A window at sunrise',
    };
    const expected = { imageTitle: 'Morning light', imageMedium: 'Film photograph', captureYear: '2024' };
    let saved = {};
    await page.route('**/api/admin/media?*', (route) => route.fulfill({ json: { files: [{ ...image, ...saved }], folders: [] } }));
    await page.route('**/api/admin/media/metadata', (route) => {
        expect(route.request().postDataJSON()).toEqual({ objectKey: image.objectKey, photoDetails: expected });
        saved = expected;
        return route.fulfill({ json: { ...image, ...saved } });
    });
    const openDetails = async () => {
        await page.getByRole('checkbox', { name: 'Select morning.jpg', exact: true }).check();
        await selectionAction(page, 'Details');
    };
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.goto('/media-library-qa');
    await openDetails();
    await page.getByRole('textbox', { name: 'Image title', exact: true }).fill(expected.imageTitle);
    await page.getByRole('textbox', { name: 'Medium', exact: true }).fill(expected.imageMedium);
    await page.getByRole('textbox', { name: 'Capture year', exact: true }).fill(expected.captureYear);
    await page.getByRole('button', { name: 'Save image details', exact: true }).click();
    await expect(page.getByText('Image details saved.', { exact: true })).toBeVisible();
    await page.reload();
    await openDetails();
    await expect(page.getByRole('textbox', { name: 'Image title', exact: true })).toHaveValue(expected.imageTitle);
    await expect(page.getByRole('textbox', { name: 'Medium', exact: true })).toHaveValue(expected.imageMedium);
    await expect(page.getByRole('textbox', { name: 'Capture year', exact: true })).toHaveValue(expected.captureYear);
    await expect(page.getByRole('textbox', { name: 'Image description', exact: true })).toHaveValue(image.altText);
});

test('mixed uploads bypass site body limits; checkboxes download complete ZIP in grid and list', async ({ page }, testInfo) => {
    const completed: string[] = [];
    const presigned: any[] = [];
    const directUploads: number[] = [];
    await page.route('**/api/admin/media?*', (route) => route.fulfill({ json: { folderPath: 'documents', files, folders: [] } }));
    await page.route('**/api/admin/media/presign', async (route) => {
        const body = route.request().postDataJSON();
        presigned.push(body);
        if (body.filename === 'Bad.bin') return route.fulfill({ status: 500, json: { error: 'Test failure' } });
        return route.fulfill({ json: { uploadUrl: `http://localhost:4321/__r2-put/${body.filename}`, objectKey: `documents/${body.filename}`, requiredHeaders: { 'Content-Type': body.contentType } } });
    });
    await page.route('**/__r2-put/*', async (route) => {
        expect(route.request().headers().authorization).toBeUndefined();
        directUploads.push(route.request().postDataBuffer()!.length);
        await route.fulfill({ status: 200, body: '' });
    });
    await page.route('**/api/admin/media/complete', async (route) => {
        completed.push(route.request().postDataJSON().originalFilename);
        await route.fulfill({ json: { asset: {} } });
    });
    await page.route('**/api/admin/media/download', async (route) => {
        expect(route.request().headers().authorization).toBe('Bearer qa-admin');
        await route.fulfill({ contentType: 'application/octet-stream', body: `Original ${route.request().postDataJSON().objectKey}` });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.goto('/media-library-qa');
    await expect(page.getByText('Library connected', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Grid view', exact: true }).click();
    expect(await page.locator('input[type=file]').getAttribute('accept')).toBeNull();
    await page.locator('input[type=file]').setInputFiles([
        { name: 'Large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(6 * 1024 * 1024, 42) },
        { name: 'Bad.bin', mimeType: '', buffer: Buffer.from('bad') },
        { name: 'Source.psd', mimeType: '', buffer: Buffer.from('design') },
    ]);
    await expect(page.getByText('2 files uploaded successfully.')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Bad.bin: Test failure');
    expect(completed).toEqual(['Large.pdf', 'Source.psd']);
    expect(directUploads).toEqual([6 * 1024 * 1024, 6]);
    expect(presigned[2].contentType).not.toBe('');
    await page.getByRole('checkbox', { name: 'Select Book.pdf', exact: true }).check();
    await expect(page.getByRole('checkbox', { name: 'Select all shown' })).toHaveJSProperty('indeterminate', true);
    await expect(page.getByText('1 selected', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Select all', exact: true })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Select Notes.txt', exact: true }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        selectionAction(page, 'Download files (ZIP)'),
    ]);
    const archive = unzipSync(await readFile((await download.path())!));
    expect(Object.keys(archive).sort()).toEqual(['Book.pdf', 'Notes.txt']);
    expect(strFromU8(archive['Book.pdf'])).toBe('Original documents/book.pdf');
    await page.getByRole('button', { name: 'Clear selection', exact: true }).click();
    await page.getByRole('button', { name: 'List view' }).click();
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    await expect(page.getByText('3 selected', { exact: true })).toBeVisible();
    const listIconBox = (await page.locator('.is-list .file-visual > svg').first().boundingBox())!;
    const listThumbBox = (await page.locator('.is-list .file-visual').first().boundingBox())!;
    expect(Math.round(listIconBox.width)).toBe(20);
    expect(Math.round(listIconBox.height)).toBe(20);
    expect(listIconBox.y).toBeGreaterThanOrEqual(listThumbBox.y);
    expect(listIconBox.y + listIconBox.height).toBeLessThanOrEqual(listThumbBox.y + listThumbBox.height);
    await page.screenshot({ path: testInfo.outputPath('media-library-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Grid view' }).click();
    await page.getByRole('button', { name: 'More file actions' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('media-library-mobile.png') });
    await expect(page.getByRole('button', { name: 'More file actions' })).toBeInViewport();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('media-library-mobile.png') });
});


test('drag selected files into presentations, then copy and cut using the preview and context menu', async ({ page }, testInfo) => {
    const root = 'documents/2026';
    const target = `${root}/presentations`;
    const entries = files.slice(0, 2).map((file) => ({ ...file, objectKey: `${root}/${file.name.toLowerCase()}`, folderPath: root }));
    const operations: any[] = [];
    await page.route('**/api/admin/media?*', (route) => {
        const params = new URL(route.request().url()).searchParams;
        const folder = params.get('folder') || '';
        const children: Record<string, any[]> = {
            '': [{ name: 'documents', path: 'documents' }],
            documents: [{ name: '2026', path: root }],
            [root]: [{ name: 'presentations', path: target }],
        };
        if (params.get('foldersOnly') === '1') {
            return route.fulfill({ json: { folderPath: folder, folders: children[folder] || [] } });
        }
        return route.fulfill({ json: { folderPath: folder, files: entries.filter((file) => file.folderPath === folder), folders: children[folder] || [] } });
    });
    await page.route('**/api/admin/media/organize', (route) => {
        const body = route.request().postDataJSON();
        operations.push(body);
        const results = body.objectKeys.map((key: string) => {
            const file = entries.find((item) => item.objectKey === key)!;
            if (body.action === 'move') {
                file.folderPath = body.destinationFolder;
                return { objectKey: key, newObjectKey: key, folderPath: body.destinationFolder };
            }
            const newKey = `${body.destinationFolder}/copy-${entries.length}-${file.name}`;
            entries.push({ ...file, objectKey: newKey, folderPath: body.destinationFolder });
            return { objectKey: key, newObjectKey: newKey, folderPath: body.destinationFolder };
        });
        return route.fulfill({ json: { results } });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.goto('/media-library-qa');
    await expect(page.getByText('Library connected', { exact: true })).toBeVisible();
    await expect(page.locator('.finder-folder-items')).toHaveCount(0);
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    await sidebar.getByRole('button', { name: 'Expand documents', exact: true }).click();
    await sidebar.getByRole('button', { name: 'Expand 2026', exact: true }).click();
    await sidebar.getByRole('button', { name: '2026', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    await selectionAction(page, 'Details');
    await expect(page.getByText('2 files selected', { exact: true })).toBeVisible();
    await page.locator('.file-item').filter({ hasText: 'Book.pdf' }).dragTo(sidebar.getByRole('button', { name: 'presentations', exact: true }));
    await expect(page.getByText(`2 files moved to ${target}.`, { exact: true })).toBeVisible();
    expect(operations[0]).toMatchObject({ action: 'move', destinationFolder: target, objectKeys: entries.slice(0, 2).map((file) => file.objectKey) });
    await expect(page.locator('.file-entry')).toHaveCount(0);
    await sidebar.getByRole('button', { name: 'presentations', exact: true }).click();
    await expect(page.locator('.file-entry')).toHaveCount(2);
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    await selectionAction(page, 'Details');
    await page.getByRole('complementary', { name: 'Selected file details' }).getByRole('button', { name: 'Copy files', exact: true }).click();
    await page.locator('.breadcrumbs button').filter({ hasText: /^2026$/ }).click();
    const area = page.locator('.browser-scroll');
    const bounds = (await area.boundingBox())!;
    await area.click({ button: 'right', position: { x: bounds.width - 12, y: bounds.height - 12 } });
    await expect(page.getByRole('menu', { name: 'Media Library actions' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Paste into this folder' }).click();
    await expect(page.getByText(`2 files copied to ${root}.`, { exact: true })).toBeVisible();
    await expect(page.locator('.file-entry')).toHaveCount(2);
    expect(entries.filter((file) => file.folderPath === target)).toHaveLength(2);
    await expect(page.locator('.floating-selection-bar')).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    await page.locator('.file-item').filter({ hasText: 'Book.pdf' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Cut files' }).click();
    await sidebar.getByRole('button', { name: 'presentations', exact: true }).click();
    await page.getByRole('button', { name: 'Paste here (2)' }).click();
    await expect(page.locator('.file-entry')).toHaveCount(4);
    await expect(page.getByText(`2 files moved to ${target}.`, { exact: true })).toBeVisible();
    // Actions stay contextual: select files to reveal the command toolbar.
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    // Keyboard menu navigation and Escape restore focus, without trapping Tab.
    const actions = page.getByRole('button', { name: 'More file actions' });
    await actions.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('End');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(actions).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('media-library-folders.png') });
    await page.getByRole('checkbox', { name: 'Select all shown' }).check();
    await page.locator('.file-item').first().focus();
    await page.keyboard.press('Control+c');
    await expect(page.getByText('4 files copied. Open a folder and choose Paste.')).toBeVisible();
    await page.locator('.breadcrumbs button').filter({ hasText: /^2026$/ }).click();
    await sidebar.getByRole('button', { name: 'presentations', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Paste into this folder' }).click();
    await expect(page.getByText(`4 files copied to ${target}.`, { exact: true })).toBeVisible();
    expect(operations.at(-1).destinationFolder).toBe(target);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'More file actions' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    const menuBounds = (await page.locator('.media-context-menu').boundingBox())!;
    expect(menuBounds.x).toBeGreaterThanOrEqual(0);
    expect(menuBounds.y).toBeGreaterThanOrEqual(0);
    expect(menuBounds.x + menuBounds.width).toBeLessThanOrEqual(390);
    expect(menuBounds.y + menuBounds.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: testInfo.outputPath('media-library-menu-mobile.png') });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
});


test('folder Copy and Cut include nested files and empty subfolders, with collision-safe destinations', async ({ page }) => {
    const folderPaths = new Set(['documents', 'documents/presentations', 'documents/presentations/nested', 'documents/presentations/empty', 'archive']);
    const hidden = new Set<string>();
    const entries = files.slice(0, 2).map((file, index) => ({ ...file,
        objectKey: `documents/presentations/${index ? 'nested/' : ''}${file.name.toLowerCase()}`,
        folderPath: `documents/presentations${index ? '/nested' : ''}`,
    }));
    const operations: any[] = [];
    const isVisible = (path: string) => ![...hidden].some((source) => path === source || path.startsWith(`${source}/`));
    await page.route('**/api/admin/media?*', (route) => {
        const params = new URL(route.request().url()).searchParams;
        const folder = params.get('folder') || '';
        const children = [...folderPaths].filter((path) => path.split('/').slice(0, -1).join('/') === folder && isVisible(path));
        if (params.get('foldersOnly') === '1') {
            return route.fulfill({ json: { folderPath: folder, folders: children.map((path) => ({ name: path.split('/').pop(), path })) } });
        }
        return route.fulfill({ json: { folderPath: folder, files: entries.filter((file) => file.folderPath === folder), folders: children.map((path) => ({ name: path.split('/').pop(), path })) } });
    });
    await page.route('**/api/admin/media/folder-organize', (route) => {
        const body = route.request().postDataJSON();
        operations.push(body);
        const source = body.sourceFolder;
        if (body.destinationFolder === source || body.destinationFolder.startsWith(`${source}/`)) return route.fulfill({ status: 400, json: { error: 'A folder cannot be pasted into itself or one of its subfolders.' } });
        if (body.phase === 'finish') {
            expect(entries.some((file) => file.folderPath === source || file.folderPath.startsWith(`${source}/`))).toBe(false);
            for (const path of folderPaths) if (path === source || path.startsWith(`${source}/`)) hidden.add(path);
            return route.fulfill({ json: { completed: true } });
        }
        const name = body.destinationName ? body.destinationName.toLowerCase().replace(/\s+/g, '-') : source.split('/').pop();
        const first = `${body.destinationFolder}/${name}`;
        let destination = first;
        for (let copy = 2; folderPaths.has(destination); copy += 1) destination = `${first}-${copy}`;
        const sourceTree = [...folderPaths].filter((path) => (path === source || path.startsWith(`${source}/`)) && isVisible(path));
        const groups = sourceTree.map((path) => ({ folder: path, destinationFolder: `${destination}${path.slice(source.length)}`, files: entries.filter((file) => file.folderPath === path).map((file) => ({ objectKey: file.objectKey, name: file.name })) }));
        groups.forEach((group) => folderPaths.add(group.destinationFolder));
        return route.fulfill({ json: { sourceFolder: source, destinationFolder: destination, groups, fileCount: groups.reduce((sum, group) => sum + group.files.length, 0) } });
    });
    await page.route('**/api/admin/media/organize', (route) => {
        const body = route.request().postDataJSON();
        const results = body.objectKeys.map((key: string) => {
            const file = entries.find((item) => item.objectKey === key)!;
            if (body.action === 'copy') {
                const newKey = `${body.destinationFolder}/copy-${entries.length}-${file.name}`;
                entries.push({ ...file, objectKey: newKey, folderPath: body.destinationFolder });
                return { objectKey: key, newObjectKey: newKey };
            }
            file.folderPath = body.destinationFolder;
            return { objectKey: key, newObjectKey: key };
        });
        return route.fulfill({ json: { results } });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.goto('/media-library-qa');
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    await sidebar.getByRole('button', { name: 'Expand documents', exact: true }).click();
    await sidebar.getByRole('button', { name: 'documents', exact: true }).click();
    await sidebar.getByRole('button', { name: 'presentations', exact: true }).click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Copy folder', exact: true })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Cut folder', exact: true })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Copy folder', exact: true }).click();
    await sidebar.getByRole('button', { name: 'archive', exact: true }).click();
    await page.getByRole('button', { name: 'Paste here (1)' }).click();
    await expect(page.getByText('Folder “presentations” copied to archive/presentations.', { exact: true })).toBeVisible();
    expect(folderPaths.has('archive/presentations/empty')).toBe(true);
    expect(entries.filter((file) => file.folderPath.startsWith('documents/presentations'))).toHaveLength(2);
    expect(entries.filter((file) => file.folderPath.startsWith('archive/presentations'))).toHaveLength(2);
    // archive auto-expands after gaining its new subfolder.
    await expect(sidebar.locator('[data-folder-path="archive/presentations"]')).toBeVisible();
    await sidebar.locator('[data-folder-path="archive/presentations"]').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Cut folder', exact: true }).click();
    await sidebar.getByRole('button', { name: 'documents', exact: true }).click();
    await page.getByRole('button', { name: 'Paste here (1)' }).click();
    await expect(page.getByText('Folder “presentations” moved to documents/presentations-2.', { exact: true })).toBeVisible();
    await expect(sidebar.locator('[data-folder-path="documents/presentations-2"]')).toBeVisible();
    expect(hidden.has('archive/presentations')).toBe(true);
    expect(folderPaths.has('documents/presentations-2/empty')).toBe(true);
    expect(operations.some((operation) => operation.phase === 'finish')).toBe(true);
    // Dragging a folder right in the sidebar moves it with stable file keys.
    const copiedKeys = entries.slice(2).map((file) => file.objectKey);
    await sidebar.locator('[data-folder-path="documents/presentations-2"]').dragTo(sidebar.getByRole('button', { name: 'archive', exact: true }));
    await expect(page.getByText('Folder “presentations-2” moved to archive/presentations-2.', { exact: true })).toBeVisible();
    expect(entries.slice(2).map((file) => file.objectKey)).toEqual(copiedKeys);
    // Self-drop is ignored safely without an API error.
    const opsBeforeSelfDrop = operations.length;
    await sidebar.locator('[data-folder-path="documents/presentations"]').dragTo(sidebar.locator('[data-folder-path="documents/presentations"]'));
    expect(operations.length).toBe(opsBeforeSelfDrop);
    // Renaming the currently open folder keeps you inside it at its new path.
    const originalKeys = entries.slice(0, 2).map((file) => file.objectKey);
    const sourceFolder = sidebar.locator('[data-folder-path="documents/presentations"]');
    await sourceFolder.click();
    await expect(page).toHaveURL(/folder=documents%2Fpresentations/);
    await sourceFolder.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menuitem', { name: 'Rename folder', exact: true })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Rename folder', exact: true }).click();
    await page.getByRole('textbox', { name: 'Folder name', exact: true }).fill('Updated talks');
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(page.getByText('Folder renamed to “updated-talks”.', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/folder=documents%2Fupdated-talks/);
    expect(entries.slice(0, 2).map((file) => file.objectKey)).toEqual(originalKeys);
});


test('clean browsing layout supports type filters, rename, details, Move picker and mobile folders', async ({ page }, testInfo) => {
    const folderPaths = ['photos', 'documents', 'archive', 'archive/presentations', 'documents/slides'];
    const pictures = [
        ['Cloud installation.jpg', '/images/research-portfolio/cloud-installation.jpg'],
        ['Exhibition cover.jpg', '/images/research-portfolio/cries-cover.jpg'],
        ['Study.jpg', '/images/research-portfolio/ghosts-cover.jpg'],
        ['Project invitation.jpg', '/images/research-portfolio/bsa-invitation.jpg'],
    ].map(([name, publicUrl], index) => ({ name, publicUrl, objectKey: `photos/${index}.jpg`, folderPath: 'photos', mimeType: 'image/jpeg', fileSize: 4_200_000 + index * 1000, width: 2560, height: 1706, createdAt: '2026-11-04T00:00:00Z', altText: 'An installation study' }));
    const entries = [...pictures, ...Array.from({ length: 3 }, (_, index) => ({ name: ['Research notes.pdf', 'Presentation.pdf', 'Case study.pdf'][index], publicUrl: `https://assets.example/documents/${index}.pdf`, objectKey: `documents/${index}.pdf`, folderPath: index === 2 ? 'archive/presentations' : 'documents', mimeType: 'application/pdf', fileSize: 2_100_000, width: 0, height: 0, createdAt: '2026-11-04T00:00:00Z', altText: '' }))];
    const listing = (route: any) => {
        const params = new URL(route.request().url()).searchParams;
        const path = params.get('folder') || '';
        let found = entries.filter((file) => !path || file.folderPath === path);
        if (params.get('type') === 'documents') found = found.filter((file) => file.mimeType === 'application/pdf');
        if (params.get('type') === 'images') found = found.filter((file) => file.mimeType.startsWith('image/'));
        if (params.get('q')) found = found.filter((file) => file.name.toLowerCase().includes(params.get('q')!.toLowerCase()));
        const folders = folderPaths.filter((folder) => folder.split('/').slice(0, -1).join('/') === path).map((folder) => ({ name: folder.split('/').pop(), path: folder }));
        return route.fulfill({ json: { files: found, folders, folderPath: path, totalCount: found.length, hasMore: false } });
    };
    await page.route('**/api/admin/media?*', listing);
    await page.route('**/api/admin/media/search?*', listing);
    await page.route('**/api/admin/media/folders', (route) => {
        const body = route.request().postDataJSON();
        const name = body.name.toLowerCase().replace(/\s+/g, '-');
        const path = body.parentPath ? `${body.parentPath}/${name}` : name;
        folderPaths.push(path);
        return route.fulfill({ json: { folder: { name, path } } });
    });
    await page.route('**/api/admin/media/metadata', (route) => {
        const body = route.request().postDataJSON();
        const file = entries.find((entry) => entry.objectKey === body.objectKey)!;
        if (body.name !== undefined) file.name = body.name;
        if (body.altText !== undefined) file.altText = body.altText;
        return route.fulfill({ json: { objectKey: file.objectKey, name: file.name, altText: file.altText } });
    });
    await page.route('**/api/admin/media/organize', (route) => {
        const body = route.request().postDataJSON();
        body.objectKeys.forEach((key: string) => { entries.find((entry) => entry.objectKey === key)!.folderPath = body.destinationFolder; });
        return route.fulfill({ json: { results: body.objectKeys.map((key: string) => ({ objectKey: key, newObjectKey: key, folderPath: body.destinationFolder })) } });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.setViewportSize({ width: 1520, height: 1000 });
    await page.goto('/media-library-qa');
    await expect(page.getByRole('button', { name: 'New folder', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload', exact: true })).toBeVisible();
    await expect(page.getByText('Collections', { exact: true })).toHaveCount(0);
    await expect(page.locator('.file-entry')).toHaveCount(7);
    await expect(page.getByRole('complementary', { name: 'Selected file details' })).toHaveCount(0);
    await expect(page.locator('.file-action-toolbar')).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Select Cloud installation.jpg', exact: true }).check();
    await expect(page.getByRole('complementary', { name: 'Selected file details' })).toHaveCount(0);
    await selectionAction(page, 'Details');
    const originalUrl = pictures[0].publicUrl;
    await expect(page.getByRole('region', { name: 'Public link', exact: true })).toHaveText(originalUrl);
    await page.getByRole('textbox', { name: 'Image description', exact: true }).fill('A suspended installation in a gallery');
    await page.getByRole('button', { name: 'Save description', exact: true }).click();
    await expect(page.getByText('Image description saved.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss message', exact: true }).click();
    await page.getByRole('complementary', { name: 'Selected file details' }).evaluate((element) => element.scrollTop = 0);
    await page.screenshot({ path: testInfo.outputPath('media-library-redesign-light.png') });
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await page.getByRole('textbox', { name: 'File name', exact: true }).fill('Installation final.jpg');
    await page.getByRole('dialog').getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.item-name').filter({ hasText: 'Installation final.jpg' })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Public link', exact: true })).toHaveText(originalUrl);
    await selectionAction(page, 'Move to folder…');
    const dialog = page.getByRole('dialog', { name: 'Move to folder', exact: true });
    await dialog.getByRole('button', { name: 'archive', exact: true }).click();
    await dialog.getByRole('button', { name: 'presentations', exact: true }).click();
    await dialog.getByRole('button', { name: 'Move here', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('1 file moved to archive/presentations.', { exact: true })).toBeVisible();
    expect(pictures[0].objectKey).toBe('photos/0.jpg');
    expect(pictures[0].publicUrl).toBe(originalUrl);
    await chooseMediaType(page, 'documents');
    await expect(page.locator('.file-entry')).toHaveCount(3);
    await page.getByRole('searchbox', { name: 'Search files', exact: true }).fill('Case');
    await expect(page.locator('.file-entry')).toHaveCount(1);
    await expect(page.locator('.item-name')).toHaveText('Case study.pdf');
    await page.getByRole('button', { name: 'Clear search' }).click();
    await chooseMediaType(page, 'all');
    await page.getByRole('button', { name: 'New folder', exact: true }).click();
    await page.getByRole('textbox', { name: 'Folder name', exact: true }).fill('New presentations');
    await page.getByRole('button', { name: 'Create folder', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    await expect(sidebar.getByRole('button', { name: 'new-presentations', exact: true })).toBeVisible();
    await expect(page.locator('.finder-folder-items')).toHaveCount(0);
    await sidebar.getByRole('button', { name: 'Expand documents', exact: true }).click();
    await expect(sidebar.getByRole('button', { name: 'slides', exact: true })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Select Installation final.jpg', exact: true }).check();
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: testInfo.outputPath('media-library-redesign-dark.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.getByRole('button', { name: 'Close details', exact: true }).click();
    await page.getByRole('button', { name: 'Show folders', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Media folders' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('media-library-redesign-mobile.png') });
});

test('root browse skips recursive recent files and transparent icons render without fallback icon overlay', async ({ page }, testInfo) => {
    const requests: string[] = [];
    const svgIcon = (shape: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" stroke="#111" stroke-width="6">${shape}</svg>`)}`;
    const iconFiles = [
        { objectKey: 'web-assets/apps/opportunity-tracker/open-call.png', name: 'open-call.png', folderPath: 'web-assets/apps/opportunity-tracker', mimeType: 'image/png', fileSize: 173_000, width: 1254, height: 1254, publicUrl: svgIcon('<polygon points="22,68 88,36 88,92 22,68"/><path d="M40 76v22"/>') },
        { objectKey: 'web-assets/apps/opportunity-tracker/residency.png', name: 'residency.png', folderPath: 'web-assets/apps/opportunity-tracker', mimeType: 'image/png', fileSize: 168_000, width: 1254, height: 1254, publicUrl: svgIcon('<path d="M22 58 60 28l38 30v38H22z"/><circle cx="78" cy="78" r="14"/>') },
        { objectKey: 'web-assets/apps/opportunity-tracker/broken.png', name: 'broken-icon-with-a-longer-descriptive-filename-v2.png', folderPath: 'web-assets/apps/opportunity-tracker', mimeType: 'image/png', fileSize: 90_000, width: 1254, height: 1254, publicUrl: 'http://127.0.0.1:4321/__missing-preview.png', variants: { '800': { url: 'http://127.0.0.1:4321/__missing-variant.png' } } },
    ];
    await page.route('**/__missing-*.png', (route) => route.fulfill({ status: 404, body: '' }));
    await page.route('**/api/admin/media?*', (route) => {
        const url = new URL(route.request().url());
        requests.push(`${url.pathname}${url.search}`);
        const view = url.searchParams.get('view');
        const folder = url.searchParams.get('folder') || '';
        const foldersMap: Record<string, any[]> = {
            '': [{ name: 'photos', path: 'photos' }, { name: 'web-assets', path: 'web-assets' }],
            'web-assets': [{ name: 'apps', path: 'web-assets/apps' }],
            'web-assets/apps': [{ name: 'opportunity-tracker', path: 'web-assets/apps/opportunity-tracker' }],
            'web-assets/apps/opportunity-tracker': [],
        };
        if (view === 'tree') {
            return route.fulfill({ json: {
                nodes: [
                    { path: 'photos', name: 'photos', parent: '', childFolderCount: 0, directFileCount: 0, totalFileCount: 0 },
                    { path: 'web-assets', name: 'web-assets', parent: '', childFolderCount: 1, directFileCount: 0, totalFileCount: 3 },
                    { path: 'web-assets/apps', name: 'apps', parent: 'web-assets', childFolderCount: 1, directFileCount: 0, totalFileCount: 3 },
                    { path: 'web-assets/apps/opportunity-tracker', name: 'opportunity-tracker', parent: 'web-assets/apps', childFolderCount: 0, directFileCount: 3, totalFileCount: 3 },
                ],
                rootFileCount: 0,
                totalFiles: 3,
                trashCount: 1,
                trashReady: true,
            } });
        }
        if (view === 'search-index') {
            return route.fulfill({ json: {
                files: [
                    ...iconFiles,
                    { objectKey: 'photos/open-call-photo.png', name: 'open-call-photo.png', folderPath: 'photos', mimeType: 'image/png', fileSize: 50_000, width: 800, height: 800, publicUrl: iconFiles[0].publicUrl },
                ],
                folders: foldersMap[''],
                totalCount: 4,
            } });
        }
        if (url.searchParams.get('foldersOnly') === '1') {
            return route.fulfill({ json: { folderPath: folder, folders: foldersMap[folder] || [] } });
        }
        if (view === 'all') {
            return route.fulfill({ json: { folderPath: '', files: iconFiles, folders: foldersMap[''], totalCount: iconFiles.length } });
        }
        if (folder === 'web-assets/apps/opportunity-tracker') {
            return route.fulfill({ json: { folderPath: folder, files: iconFiles, folders: [] } });
        }
        return route.fulfill({ json: { folderPath: folder, files: [], folders: foldersMap[folder] || [] } });
    });
    await page.route('**/api/admin/media/search?*', (route) => {
        const url = new URL(route.request().url());
        requests.push(`${url.pathname}${url.search}`);
        return route.fulfill({ json: { folderPath: '', files: [iconFiles[0]], folders: [{ name: 'web-assets', path: 'web-assets' }], folderMatches: [{ path: 'web-assets', count: 1 }], totalCount: 1 } });
    });
    await expect.poll(async () => (await page.request.get('/media-library-qa')).status(), { timeout: 15000 }).toBe(200);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/media-library-qa');
    await expect(page.locator('.finder-folder-items')).toHaveCount(0);
    await expect(page.locator('.selection-toolbar')).toHaveCount(0);
    await expect(page.locator('.drive-folder-card')).toHaveCount(2);
    await expect(page.locator('.file-entry')).toHaveCount(0);
    const sidebarInit = page.getByRole('complementary', { name: 'Media folders' });
    await expect(sidebarInit.getByRole('button', { name: 'Trash', exact: true })).toBeVisible();
    await expect(sidebarInit.getByRole('button', { name: 'Expand photos', exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('media-library-root-folders.png') });
    expect(requests[0]).toBe('/api/admin/media?folder=');

    // Search at root still scans across all folders and shows sidebar match badge.
    const searchInput = page.getByRole('searchbox', { name: 'Search files', exact: true });
    await searchInput.focus();
    const inputStyles = await searchInput.evaluate((el) => {
        const s = getComputedStyle(el);
        return { borderTopWidth: s.borderTopWidth, boxShadow: s.boxShadow, outlineStyle: s.outlineStyle };
    });
    expect(inputStyles).toEqual({ borderTopWidth: '0px', boxShadow: 'none', outlineStyle: 'none' });
    await page.locator('.finder-toolbar').screenshot({ path: testInfo.outputPath('media-library-search-focus.png') });
    await searchInput.fill('open-call');
    await expect(page.locator('.file-entry')).toHaveCount(2);
    await expect(sidebarInit.locator('.folder-tree-badge.is-match')).toHaveCount(2);
    expect(requests.some((req) => req.startsWith('/api/admin/media/search'))).toBe(false);
    expect(requests.filter((req) => req.includes('view=search-index'))).toHaveLength(1);
    // Fuzzy matching works instantaneously in memory with zero extra requests.
    await searchInput.fill('rsdncy');
    await expect(page.locator('.file-entry')).toHaveCount(1);
    await expect(page.locator('.item-name')).toHaveText('residency.png');
    // Nested folder names also match fuzzily and surface as direct clickable cards.
    await searchInput.fill('opprtnty');
    await expect(page.locator('.drive-folder-card').filter({ hasText: 'opportunity-tracker' })).toBeVisible();
    await expect(page.locator('.drive-folder-card').filter({ hasText: 'web-assets/apps' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.locator('.file-entry')).toHaveCount(0);

    // Search inside a folder only searches that folder (and its subfolders).
    await sidebarInit.getByRole('button', { name: 'photos', exact: true }).click();
    await searchInput.fill('open-call');
    await expect(page.locator('.file-entry')).toHaveCount(1);
    await expect(page.locator('.item-name')).toHaveText('open-call-photo.png');
    expect(requests.some((req) => req.startsWith('/api/admin/media/search'))).toBe(false);
    await page.getByRole('button', { name: 'Clear search' }).click();

    // Navigate via the sidebar tree; deep folder syncs to the URL.
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    await sidebar.getByRole('button', { name: 'Expand web-assets', exact: true }).click();
    await sidebar.getByRole('button', { name: 'Expand apps', exact: true }).click();
    await sidebar.getByRole('button', { name: 'opportunity-tracker', exact: true }).click();
    await expect(page).toHaveURL(/folder=web-assets%2Fapps%2Fopportunity-tracker/);
    await expect(page.locator('.file-entry')).toHaveCount(3);
    await page.getByRole('button', { name: 'Grid view', exact: true }).click();
    const openCall = page.locator('.file-entry').filter({ hasText: 'open-call.png' });
    await expect(openCall.locator('.file-visual')).toHaveClass(/is-contain/);
    await expect(openCall.locator('.image-fallback')).toHaveCount(0);
    const broken = page.locator('.file-entry').filter({ hasText: 'broken-icon' });
    await expect(broken.locator('.file-visual')).toHaveClass(/is-broken/);
    await expect(broken.locator('.image-fallback')).toHaveCount(1);
    const openCallBox = (await openCall.locator('.file-visual').boundingBox())!;
    expect(Math.abs(openCallBox.width / openCallBox.height - 1.5)).toBeLessThan(0.05);
    // Hovering an active sidebar folder keeps a single uniform background with no native tooltip.
    const activeSidebarBtn = sidebar.getByRole('button', { name: 'opportunity-tracker', exact: true });
    expect(await activeSidebarBtn.getAttribute('title')).toBeNull();
    await activeSidebarBtn.hover();
    expect(await activeSidebarBtn.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await page.screenshot({ path: testInfo.outputPath('media-library-icons-light.png') });

    // Spacebar Quick Look opens, ArrowRight steps to next file, Escape closes.
    // Sidebar position and width must remain identical before and after selecting an item.
    const sidebarBoxBefore = (await sidebar.boundingBox())!;
    await openCall.locator('.file-item').click();
    const sidebarBoxAfter = (await sidebar.boundingBox())!;
    expect(sidebarBoxAfter.x).toBe(sidebarBoxBefore.x);
    expect(sidebarBoxAfter.width).toBe(sidebarBoxBefore.width);
    await openCall.locator('.file-item').focus();
    await page.keyboard.press('Space');
    const quickLook = page.locator('dialog.media-quicklook-dialog');
    await expect(quickLook).toBeVisible();
    await expect(quickLook.locator('h3')).toHaveText('open-call.png');
    const qlMediaBox = (await quickLook.locator('.quicklook-media').boundingBox())!;
    const qlImgBox = (await quickLook.locator('.quicklook-media img').boundingBox())!;
    expect(qlImgBox.height).toBeLessThanOrEqual(qlMediaBox.height + 1);
    expect(qlImgBox.width).toBeLessThanOrEqual(qlMediaBox.width + 1);
    expect(await quickLook.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    await page.screenshot({ path: testInfo.outputPath('media-library-quicklook.png') });
    await page.keyboard.press('ArrowRight');
    await expect(quickLook.locator('h3')).toHaveText('residency.png');
    await page.keyboard.press('Escape');
    await expect(quickLook).toHaveCount(0);

    // Path-only folders keep their child folders navigable in the browser.
    await page.getByRole('button', { name: 'Close details', exact: true }).click();
    await sidebar.getByRole('button', { name: 'apps', exact: true }).click();
    await expect(page.locator('.drive-folder-card').filter({ hasText: 'opportunity-tracker' })).toBeVisible();
    await expect(page.locator('.file-entry')).toHaveCount(0);
    await expect(page.getByText('This folder is empty')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('media-library-subfolder-only.png') });
    await page.getByRole('button', { name: 'Show all files inside', exact: true }).click();
    await expect(page.locator('.file-entry')).toHaveCount(3);
    await expect.poll(() => requests.some((req) => req.includes('view=all') && req.includes('folder=web-assets%2Fapps'))).toBe(true);
    await page.getByRole('button', { name: 'Direct files only', exact: true }).click();
    await expect(page.locator('.drive-folder-card').filter({ hasText: 'opportunity-tracker' })).toBeVisible();

    // Reloading the deep ?folder= URL loads the sidebar and auto-expands ancestors.
    await sidebar.getByRole('button', { name: 'opportunity-tracker', exact: true }).click();
    await page.reload();
    await expect(sidebar.getByRole('button', { name: 'opportunity-tracker', exact: true })).toBeVisible();
    await expect(page.locator('.file-entry')).toHaveCount(3);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: testInfo.outputPath('media-library-icons-dark.png') });
});

test('Inspector defaults, compact type roles and saved preferences reuse listings without changing assets', async ({ page }, testInfo) => {
    const entries = Array.from({ length: 30 }, (_, index) => ({
        name: `Study ${String(index).padStart(2, '0')}.png`, objectKey: `photos/originals/study-${index}.png`,
        folderPath: 'photos/originals', publicUrl: `https://assets.example/study-${index}.png`,
        mimeType: 'image/png', fileSize: 42000 + index, width: 2400, height: 1600,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-12-26T12:00:00Z', altText: `Study ${index}`,
    }));
    const requests: string[] = [];
    const writes: any[] = [];
    await page.route('https://assets.example/**', (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1sAAAAASUVORK5CYII=', 'base64') }));
    await page.route('**/api/admin/media?*', (route) => {
        requests.push(route.request().url());
        const params = new URL(route.request().url()).searchParams;
        if (params.get('view') === 'tree') return route.fulfill({ json: { nodes: [{ path: 'photos', name: 'photos', parent: '', childFolderCount: 1, totalFileCount: 30 }] } });
        return route.fulfill({ json: { files: entries, folders: [] } });
    });
    await page.route('**/api/admin/media/metadata', (route) => {
        const body = route.request().postDataJSON();
        writes.push(body);
        const file = entries.find((entry) => entry.objectKey === body.objectKey)!;
        file.altText = body.altText;
        return route.fulfill({ json: { objectKey: file.objectKey, name: file.name, altText: file.altText } });
    });
    await page.setViewportSize({ width: 1520, height: 1000 });
    await page.goto('/media-library-qa?folder=photos%2Foriginals');
    await expect(page.locator('.file-entry')).toHaveCount(30);
    await expect(page.getByRole('button', { name: 'List view', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const sidebar = page.getByRole('complementary', { name: 'Media folders' });
    expect((await sidebar.boundingBox())!.width).toBe(244);
    const type = await page.evaluate(() => {
        const style = (query: string) => getComputedStyle(document.querySelector(query)!);
        return { family: style('.media-library').fontFamily, file: style('.item-name').fontSize, nav: style('.sidebar-location').fontSize, heading: style('.folder-title-line h2').fontSize, meta: style('.item-copy small').fontSize };
    });
    expect(type.family).toContain('Studio Inter');
    expect(type).toMatchObject({ file: '14px', nav: '14px', heading: '28px', meta: '13px' });
    await expect.poll(() => requests.some((url) => url.includes('view=tree'))).toBe(true);
    const before = requests.length;
    await page.locator('.file-item').first().click();
    const inspector = page.getByRole('complementary', { name: 'Selected file details' });
    await expect(inspector).toBeVisible();
    await expect(page.getByRole('group', { name: 'Selected item actions' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Public link', exact: true })).toHaveText(entries[0].publicUrl);
    const pane = (await inspector.boundingBox())!;
    const browser = (await page.locator('.finder-main').boundingBox())!;
    expect(pane.width).toBeGreaterThanOrEqual(320);
    expect(pane.width).toBeLessThanOrEqual(380);
    expect(browser.x + browser.width).toBeLessThanOrEqual(pane.x + 1);
    expect((await sidebar.boundingBox())!.width).toBe(244);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { (window as any).copiedPath = text; } } }));
    await page.getByRole('button', { name: 'Copy public link', exact: true }).click();
    expect(await page.evaluate(() => (window as any).copiedPath)).toBe(entries[0].publicUrl);
    const description = page.getByRole('textbox', { name: 'Image description', exact: true });
    await description.fill('A draft kept while navigating');
    await page.getByRole('button', { name: 'Next file', exact: true }).click();
    await expect(description).toHaveValue('Study 1');
    await page.getByRole('button', { name: 'Previous file', exact: true }).click();
    await expect(description).toHaveValue('A draft kept while navigating');
    await page.getByRole('button', { name: 'Save description', exact: true }).click();
    expect(writes).toEqual([{ objectKey: entries[0].objectKey, altText: 'A draft kept while navigating' }]);
    expect(requests).toHaveLength(before);
    await page.getByRole('button', { name: 'Close details', exact: true }).click();
    // Native Tab reaches the first deferred row across a content-visibility boundary.
    await page.locator('.file-entry').nth(23).getByRole('button', { name: /Actions for/ }).focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.file-entry').nth(24).getByRole('checkbox')).toBeFocused();
    await page.getByRole('button', { name: 'Hide folders', exact: true }).click();
    await page.getByRole('button', { name: 'Grid view', exact: true }).click();
    await page.getByRole('combobox', { name: 'Sort media', exact: true }).selectOption('name-desc');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Grid view', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Sort media', exact: true })).toHaveValue('name-desc');
    await expect(sidebar).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('inspector-preferences.png') });
});

test('large folders render in pages, filter the entire dataset and search 4,000 assets without refetching', async ({ page }, testInfo) => {
    const entries = Array.from({ length: 4000 }, (_, index) => ({
        name: index === 3999 ? 'Final needle.pdf' : `Asset ${String(index).padStart(4, '0')}.txt`,
        objectKey: `documents/archive/asset-${index}.txt`, folderPath: 'documents/archive',
        publicUrl: `https://assets.example/${index}`, mimeType: index === 3999 ? 'application/pdf' : 'text/plain', fileSize: index + 1,
    }));
    const requests: string[] = [];
    await page.route('**/api/admin/media?*', (route) => {
        requests.push(route.request().url());
        const params = new URL(route.request().url()).searchParams;
        if (params.get('view') === 'tree') return route.fulfill({ json: { nodes: [] } });
        return route.fulfill({ json: { files: entries, folders: [] } });
    });
    await page.goto('/media-library-qa?folder=documents%2Farchive');
    await expect(page.locator('.file-entry')).toHaveCount(120);
    await expect(page.locator('.folder-title-line')).toContainText('4,000 files');
    await page.getByRole('button', { name: 'Load more files', exact: true }).click();
    await expect(page.locator('.file-entry')).toHaveCount(240);
    const before = requests.length;
    await page.getByRole('combobox', { name: 'Sort media', exact: true }).selectOption('size-desc');
    await expect(page.locator('.item-name').first()).toHaveText('Final needle.pdf');
    await expect(page.locator('.file-entry')).toHaveCount(120);
    await page.getByRole('searchbox', { name: 'Search files', exact: true }).fill('needle');
    await expect(page.locator('.file-entry')).toHaveCount(1);
    await expect(page.locator('.item-name')).toHaveText('Final needle.pdf');
    await page.getByRole('searchbox', { name: 'Search files', exact: true }).fill('Asset 0123');
    await expect(page.locator('.item-name').filter({ hasText: 'Asset 0123.txt' })).toBeVisible();
    expect(requests.slice(before).filter((url) => url.includes('view=search-index'))).toHaveLength(1);
    expect(requests.slice(before).filter((url) => !url.includes('view=search-index'))).toHaveLength(0);
    await page.screenshot({ path: testInfo.outputPath('inspector-4000-assets.png') });
});

test('responsive drawers and full-screen Inspector trap focus, close with Escape and keep controls usable at 320px', async ({ page }, testInfo) => {
    const entries = files.slice(0, 2);
    await page.route('**/api/admin/media?*', (route) => {
        if (new URL(route.request().url()).searchParams.get('view') === 'tree') return route.fulfill({ json: { nodes: [] } });
        return route.fulfill({ json: { files: entries, folders: [] } });
    });
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/media-library-qa');
    await page.getByRole('button', { name: 'Show folders', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Media folders', exact: true });
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('aria-modal', 'true');
    await expect(drawer.getByRole('button', { name: 'Close folders', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(drawer.getByRole('button', { name: 'Trash', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Show folders', exact: true })).toBeFocused();
    await page.locator('.file-item').first().click();
    const docked = page.getByRole('complementary', { name: 'Selected file details', exact: true });
    await expect(docked).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const inspector = page.getByRole('dialog', { name: 'Selected file details', exact: true });
    await expect(inspector).toBeVisible();
    expect((await inspector.boundingBox())!.width).toBe(390);
    await page.keyboard.press('Escape');
    await expect(inspector).toHaveCount(0);
    await expect(page.locator('.file-item').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(inspector).toBeVisible();
    await expect(inspector.locator('.inspector-name')).toHaveText('Notes.txt');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(page.locator('dialog.media-quicklook-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.media-quicklook-dialog')).toHaveCount(0);
    await expect(inspector).toBeVisible();
    await page.getByRole('button', { name: 'Close details', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 844 });
    await page.getByRole('button', { name: 'Grid view', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'File type', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('inspector-320px.png') });
});

test('Trash keeps reference warnings, cancellation and restoration using the original object key', async ({ page }) => {
    const entry = { ...files[0], folderPath: 'documents' };
    let trashed = false;
    const actions: any[] = [];
    await page.route('**/api/admin/media?*', (route) => {
        const view = new URL(route.request().url()).searchParams.get('view');
        if (view === 'tree') return route.fulfill({ json: { nodes: [], trashReady: true, trashCount: trashed ? 1 : 0 } });
        if (view === 'trash') return route.fulfill({ json: { files: trashed ? [{ ...entry, daysLeft: 30 }] : [], trashReady: true } });
        return route.fulfill({ json: { files: trashed ? [] : [entry], folders: [] } });
    });
    await page.route('**/api/admin/media/trash', (route) => {
        expect(route.request().headers().authorization).toBe('Bearer qa-admin');
        const body = route.request().postDataJSON();
        actions.push(body);
        if (body.action === 'trash' && !body.allowReferenced) return route.fulfill({ json: { results: [{ objectKey: entry.objectKey, reason: 'referenced', referenceCount: 2, sources: [{ area: 'Portfolio', count: 2, examples: ['Published project'] }] }] } });
        trashed = body.action === 'trash';
        return route.fulfill({ json: { results: [{ objectKey: entry.objectKey }] } });
    });
    await page.goto('/media-library-qa');
    await page.locator('.file-item').click();
    await page.getByRole('button', { name: 'Move to Trash', exact: true }).click();
    let confirmation = page.getByRole('dialog', { name: 'Move file to Trash?', exact: true });
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
    expect(actions).toHaveLength(0);
    await page.getByRole('button', { name: 'Move to Trash', exact: true }).click();
    await confirmation.getByRole('button', { name: 'Move to Trash', exact: true }).click();
    await expect(confirmation).toContainText('Portfolio (2)');
    await expect(confirmation).toContainText('Published project');
    await confirmation.getByRole('button', { name: 'Move to Trash anyway', exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(page.locator('.file-entry')).toHaveCount(0);
    await page.getByRole('complementary', { name: 'Media folders', exact: true }).getByRole('button', { name: 'Trash', exact: true }).click();
    await expect(page.locator('.trash-row')).toHaveCount(1);
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.locator('.trash-row')).toHaveCount(0);
    await page.getByRole('complementary', { name: 'Media folders', exact: true }).getByRole('button', { name: 'Studio Drive', exact: true }).click();
    await expect(page.locator('.file-entry')).toHaveCount(1);
    expect(actions.map((action) => action.objectKeys)).toEqual([[entry.objectKey], [entry.objectKey], [entry.objectKey]]);
    expect(entry.publicUrl).toBe(files[0].publicUrl);
});
