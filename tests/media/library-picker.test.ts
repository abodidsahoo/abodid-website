import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ read: vi.fn(), folders: vi.fn(), auth: vi.fn() }));
vi.mock('../../src/lib/media/libraryFolders', () => ({ readLibraryFolder: mocks.read, readLibraryFolderNames: mocks.folders }));
vi.mock('../../src/lib/media/r2', async (original) => ({
    ...await original<typeof import('../../src/lib/media/r2')>(),
    getR2Config: () => ({ bucket: 'assets', publicBaseUrl: 'https://assets.example.com' }),
}));
vi.mock('../../src/lib/admin/serverAuth', () => ({
    authorizeAdminRequest: mocks.auth,
    jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
}));

import { readLibraryPickerFolder } from '../../src/lib/media/libraryPicker';
import { GET } from '../../src/pages/api/admin/media/index';

const folder = 'photos/variants/srilanka-travel/1600';
const variantKey = `${folder}/frame-1234567890.webp`;
const originalKey = 'photos/originals/srilanka-travel/frame.jpg';
const stored = (objectKey: string) => ({ objectKey, id: objectKey, catalogued: false, name: objectKey.split('/').at(-1), processingStatus: 'uncatalogued' });
const source = {
    id: 'source-uuid', object_key: originalKey, folder_path: 'photos/originals/srilanka-travel',
    original_filename: 'frame.jpg', mime_type: 'image/jpeg', file_size: 500_000,
    width: 1920, height: 1280, processing_status: 'ready', alt_text: 'Existing description',
    media_variants: ['800', '1600'].map((width) => ({
        variant_key: width, object_key: `photos/variants/srilanka-travel/${width}/frame-1234567890.webp`,
        actual_width: Number(width), actual_height: Math.round(Number(width) / 1.5), mime_type: 'image/webp',
    })),
};
let records: any[];
const query = { select: vi.fn(), eq: vi.fn(), in: vi.fn() };
const db = { from: vi.fn(() => query) } as any;
const context = (search: string) => ({ request: new Request(`https://example.com/api/admin/media?${search}`) }) as any;

beforeEach(() => {
    vi.clearAllMocks();
    records = [{ object_key: variantKey, media_assets: source }];
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.in.mockImplementation(async (_column, keys) => ({ data: records.filter((row) => keys.includes(row.object_key)), error: null }));
    mocks.read.mockResolvedValue({ folderPath: folder, folders: [], files: [stored(variantKey)], truncated: false });
    mocks.auth.mockResolvedValue({ ok: true, supabase: db });
});

describe('media picker catalogue resolution', () => {
    it('selects the source UUID and complete responsive manifest from a generated variant', async () => {
        const result = await readLibraryPickerFolder(db, folder);
        expect(result.files).toHaveLength(1);
        expect(result.files[0]).toMatchObject({ id: source.id, objectKey: originalKey, catalogued: true, processingStatus: 'ready', altText: 'Existing description', width: 1920 });
        expect(result.files[0].variants['800'].url).toContain('/800/');
        expect(result.files[0].variants['1600'].url).toContain('/1600/');
        expect(query.eq).toHaveBeenCalledWith('media_assets.storage_bucket', 'assets');
        expect(query.eq).toHaveBeenCalledWith('media_assets.storage_provider', 'cloudflare_r2');
    });
    it('keeps the physical folder listing unchanged for storage operations', async () => {
        await readLibraryPickerFolder(db, folder);
        expect((await mocks.read()).files[0]).toEqual(stored(variantKey));
    });
    it('does not invent a catalogue entry for an unregistered file', async () => {
        records = [];
        expect((await readLibraryPickerFolder(db, folder)).files).toEqual([stored(variantKey)]);
    });
    it('keeps catalogued originals selectable without a variant lookup', async () => {
        const original = { ...stored(originalKey), id: source.id, catalogued: true, processingStatus: 'ready' };
        mocks.read.mockResolvedValue({ files: [original], folders: [], truncated: false });
        expect((await readLibraryPickerFolder(db, 'photos/originals/srilanka-travel')).files).toEqual([original]);
        expect(db.from).not.toHaveBeenCalled();
    });
    it('does not treat ordinary uncatalogued originals as generated variants', async () => {
        mocks.read.mockResolvedValue({ files: [stored(originalKey)], folders: [] });
        expect((await readLibraryPickerFolder(db, '')).files[0].catalogued).toBe(false);
        expect(db.from).not.toHaveBeenCalled();
    });
    it('deduplicates two generated sizes of the same source', async () => {
        const small = variantKey.replace('/1600/', '/800/');
        records.push({ object_key: small, media_assets: source });
        mocks.read.mockResolvedValue({ files: [stored(variantKey), stored(small)], folders: [] });
        expect((await readLibraryPickerFolder(db, folder)).files).toHaveLength(1);
    });
    it('resolves a logically moved source without changing its public URL', async () => {
        records = [{ object_key: variantKey, media_assets: { ...source, library_folder_path: 'photography/sri-lanka' } }];
        const [file] = (await readLibraryPickerFolder(db, folder)).files;
        expect(file.folderPath).toBe('photography/sri-lanka');
        expect(file.publicUrl).toBe(`https://assets.example.com/${originalKey}`);
    });
    it('batches large folders without dropping files', async () => {
        const keys = Array.from({ length: 205 }, (_, index) => `${folder}/frame-${index}.webp`);
        records = keys.map((key, index) => ({ object_key: key, media_assets: { ...source, id: `uuid-${index}`, object_key: `photos/originals/srilanka-travel/${index}.jpg` } }));
        mocks.read.mockResolvedValue({ files: keys.map(stored), folders: [] });
        expect((await readLibraryPickerFolder(db, folder)).files).toHaveLength(205);
        expect(query.in.mock.calls.map(([, keys]) => keys.length)).toEqual([100, 100, 5]);
    });
    it('reports failed catalogue lookups instead of claiming files are processing', async () => {
        query.in.mockResolvedValue({ data: null, error: new Error('Catalogue unavailable') });
        await expect(readLibraryPickerFolder(db, folder)).rejects.toThrow('Catalogue unavailable');
    });
});

describe('media picker API', () => {
    it('requires admin authorization before storage or catalogue access', async () => {
        mocks.auth.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
        expect((await GET(context('view=picker'))).status).toBe(401);
        expect(mocks.read).not.toHaveBeenCalled();
        expect(db.from).not.toHaveBeenCalled();
    });
    it('returns resolved sources only for the picker view', async () => {
        const selected = await (await GET(context(`view=picker&folder=${folder}`))).json();
        expect(selected.files[0].objectKey).toBe(originalKey);
        const physical = await (await GET(context(`folder=${folder}`))).json();
        expect(physical.files[0].objectKey).toBe(variantKey);
    });
});
