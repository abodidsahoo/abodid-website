import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/supabaseClient', () => ({
    supabase: {
        auth: { getSession: async () => ({ data: { session: { access_token: 'admin-token', user: { id: 'admin' } } } }) },
        from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { role: 'admin' } }) }),
    },
}));
import { uploadPortfolioImage } from '../../src/lib/portfolio/services';
import { mediaKind } from '../../src/lib/media/uploadPolicy';

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.unstubAllGlobals(); });

it.each([
    ['interview.mp3', 'audio/mpeg'],
    ['research.pdf', 'application/pdf'],
    ['notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['source-file', ''],
])('uploads %s through central presign/complete using the permanent project folder', async (name, type) => {
    const key = 'photos/originals/permanent-project-folder/' + name;
    const fetch = vi.fn()
        .mockResolvedValueOnce(Response.json({ uploadUrl: 'https://r2.example.com/upload', objectKey: key, requiredHeaders: {} }))
        .mockResolvedValueOnce(new Response(null, { status: 200 }))
        .mockResolvedValueOnce(Response.json({ asset: { id: 'asset-id', publicUrl: 'https://assets.example.com/' + key, objectKey: key } }));
    vi.stubGlobal('fetch', fetch);
    const file = new File(['test file bytes'], name, { type });
    const placement = await uploadPortfolioImage({ id: 'project-id', slug: 'renamed-project', storage_folder: 'permanent-project-folder' }, file, { caption: 'Placement caption' });
    expect(fetch.mock.calls.map((args) => args[0])).toEqual(['/api/admin/media/presign', 'https://r2.example.com/upload', '/api/admin/media/complete']);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
        folder: 'photos/originals/permanent-project-folder',
        contentType: type || 'application/octet-stream',
    });
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({ objectKey: key, projectId: 'project-id', width: null, height: null });
    expect(placement).toMatchObject({ id: 'asset-id', storagePath: key, caption: 'Placement caption', mimeType: type || 'application/octet-stream' });
});

it.each([
    [{ mimeType: 'audio/mpeg' }, 'audio'],
    [{ url: '/recording.wav?download=1' }, 'audio'],
    [{ mimeType: 'application/pdf' }, 'document'],
    [{ url: '/notes.docx' }, 'document'],
    [{ mimeType: 'video/webm' }, 'video'],
    [{ url: '/legacy-image-without-extension' }, 'image'],
    [{ mimeType: 'application/octet-stream', url: '/legacy.webp' }, 'image'],
    [{ mimeType: 'application/octet-stream', url: '/source-file' }, 'document'],
])('classifies stored and legacy placements %j', (media, expected) => {
    expect(mediaKind(media)).toBe(expected);
});
