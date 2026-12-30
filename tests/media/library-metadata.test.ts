import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), head: vi.fn(), upsert: vi.fn(), select: vi.fn(), update: vi.fn(), updateResult: vi.fn(), checkMetadata: vi.fn() }));
vi.mock('../../src/lib/admin/serverAuth', () => ({ authorizeAdminRequest: mocks.auth, jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }) }));
vi.mock('../../src/lib/media/r2', async (original) => ({ ...await original<typeof import('../../src/lib/media/r2')>(), getR2Config: () => ({ bucket: 'assets', publicBaseUrl: 'https://assets.example.com' }), headR2Object: mocks.head }));
import { POST } from '../../src/pages/api/admin/media/metadata';
const context = (body: unknown) => ({ request: new Request('https://example.com/api', { method: 'POST', body: JSON.stringify(body) }) }) as any;
beforeEach(() => {
    vi.clearAllMocks();
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.head.mockResolvedValue({ object: { ContentLength: 8, ContentType: 'image/jpeg' } });
    mocks.select.mockReturnValue({ match() { return this; }, single: async () => ({ data: { metadata: { instagramAsset: { url: 'https://example.com/preview' } } }, error: null }) });
    mocks.updateResult.mockResolvedValue({ data: { object_key: 'photos/a.jpg', original_filename: 'a.jpg', library_filename: 'Final.jpg', alt_text: 'A photo' }, error: null });
    mocks.update.mockReturnValue({
        match() { return this; },
        eq(column, value) { mocks.checkMetadata(column, value); return this; },
        select() { return this; },
        maybeSingle: mocks.updateResult,
    });
    mocks.auth.mockResolvedValue({ ok: true, user: { id: 'admin' }, supabase: { from: () => ({ upsert: mocks.upsert, select: mocks.select, update: mocks.update }) } });
});
describe('file details and rename', () => {
    it('requires an admin before reading storage or changing metadata', async () => {
        mocks.auth.mockResolvedValue({ ok: false, response: new Response(null, { status: 403 }) });
        expect((await POST(context({}))).status).toBe(403); expect(mocks.head).not.toHaveBeenCalled();
    });
    it.each(['', '../a.jpg', 'folder/a.jpg', '\u0000name', '..'])('rejects invalid display name %j', async (name) => {
        expect((await POST(context({ objectKey: 'photos/a.jpg', name }))).status).toBe(400);
        expect(mocks.update).not.toHaveBeenCalled();
    });
    it('renames only the display name and leaves URLs, keys, tags and captions untouched', async () => {
        const response = await POST(context({ objectKey: 'photos/a.jpg', name: 'Final.jpg' }));
        expect(response.status).toBe(200); expect(mocks.update).toHaveBeenCalledWith({ library_filename: 'Final.jpg' });
        expect(mocks.upsert.mock.calls[0][1]).toMatchObject({ ignoreDuplicates: true });
    });
    it('saves an image description without overwriting the filename or other metadata', async () => {
        expect((await POST(context({ objectKey: 'photos/a.jpg', altText: 'A photo' }))).status).toBe(200);
        expect(mocks.update).toHaveBeenCalledWith({
            alt_text: 'A photo',
            alt_text_source: 'manual',
            alt_text_status: 'idle',
            alt_text_error: null,
        });
    });
    it('does not offer an image description for a non-image file', async () => {
        mocks.head.mockResolvedValue({ object: { ContentLength: 8, ContentType: 'application/pdf' } });
        expect((await POST(context({ objectKey: 'documents/a.pdf', altText: 'A photo' }))).status).toBe(400);
        expect(mocks.update).not.toHaveBeenCalled();
    });
    it('saves photo details and returns them without overwriting other asset metadata', async () => {
        const photoDetails = { imageTitle: 'Morning light', imageMedium: 'Film photograph', captureYear: '2024' };
        const metadata = { instagramAsset: { url: 'https://example.com/preview' } };
        mocks.updateResult.mockResolvedValueOnce({ data: { metadata: { ...metadata, photoDetails } }, error: null });
        const response = await POST(context({ objectKey: 'photos/a.jpg', photoDetails }));
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject(photoDetails);
        expect(mocks.update).toHaveBeenCalledWith({ metadata: { ...metadata, photoDetails } });
        expect(mocks.checkMetadata).toHaveBeenCalledWith('metadata', JSON.stringify(metadata));
    });
    it('rejects an incomplete capture year before changing the asset', async () => {
        const response = await POST(context({ objectKey: 'photos/a.jpg', photoDetails: { imageTitle: '', imageMedium: '', captureYear: '202' } }));
        expect(response.status).toBe(400);
        expect(mocks.upsert).not.toHaveBeenCalled();
    });
});
