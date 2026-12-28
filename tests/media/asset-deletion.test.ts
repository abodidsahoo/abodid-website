import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    authorize: vi.fn(), usage: vi.fn(), removeObjects: vi.fn(), removeRow: vi.fn(),
}));
vi.mock('../../src/lib/admin/serverAuth', () => ({
    authorizeAdminRequest: mocks.authorize,
    jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
}));
vi.mock('../../src/lib/media/r2', () => ({
    getR2Config: () => ({ bucket: 'assets', publicBaseUrl: 'https://assets.example.com' }),
    assertSafeR2ObjectKey: (key: string) => key,
    buildR2PublicUrl: (_config: unknown, key: string) => 'https://assets.example.com/' + key,
    deleteR2Objects: mocks.removeObjects,
    getR2Basename: (key: string) => key.split('/').pop(),
    headR2Object: vi.fn(),
}));
vi.mock('../../src/lib/media/libraryIndex', () => ({ invalidateLibraryIndex: vi.fn() }));
vi.mock('../../src/lib/media/libraryTree', () => ({
    invalidateLibraryTreeCache: vi.fn(), isMissingTrashColumnError: () => false, TRASH_TTL_MS: 1000,
}));

import { POST as remove } from '../../src/pages/api/admin/media/delete';
import { POST as trash } from '../../src/pages/api/admin/media/trash';
import { readMediaAssetUsage } from '../../src/lib/media/assetUsage';

const asset = {
    id: '11111111-1111-4111-8111-111111111111',
    storage_provider: 'cloudflare_r2', object_key: 'photos/originals/shared/image one.jpg',
    public_url: 'https://assets.example.com/photos/originals/shared/image%20one.jpg',
    deleted_at: '2020-01-01',
    media_variants: [{ object_key: 'photos/variants/shared/image.webp', public_url: 'https://assets.example.com/photos/variants/shared/image.webp' }],
};
const context = (body: unknown) => ({
    request: new Request('https://example.com/api', { method: 'POST', body: JSON.stringify(body) }),
}) as any;
const client = () => ({
    rpc: mocks.usage,
    from: () => ({
        select() {
            const query = {
                eq() { return this; }, not() { return this; }, lte() { return this; },
                maybeSingle: async () => ({ data: asset, error: null }),
                limit: async () => ({ data: [asset], error: null }),
            };
            return query;
        },
        delete: () => ({ eq: mocks.removeRow }),
    }),
}) as any;

beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue({ ok: true, user: { id: 'admin' }, supabase: client() });
    mocks.usage.mockResolvedValue({ data: { total: 0, sources: [] }, error: null });
    mocks.removeObjects.mockResolvedValue({ errors: [], deleted: 2 });
    mocks.removeRow.mockResolvedValue({ error: null });
});

const requests = [
    ['direct delete', () => remove(context({ assetId: asset.id }))],
    ['manual purge', () => trash(context({ action: 'purge', objectKeys: [asset.object_key], allowReferenced: true }))],
    ['expired purge', () => trash(context({ action: 'purge_expired' }))],
] as const;

describe('all permanent media deletion entry points', () => {
    it.each(requests)('%s preserves referenced originals and variants', async (_name, invoke) => {
        mocks.usage.mockResolvedValue({ data: { total: 2, sources: [{ area: 'Blog', count: 2 }] }, error: null });
        await invoke();
        expect(mocks.removeObjects).not.toHaveBeenCalled();
        expect(mocks.removeRow).not.toHaveBeenCalled();
        expect(mocks.usage).toHaveBeenCalledWith('media_asset_usage_summary', {
            p_asset_id: asset.id,
            p_needles: expect.arrayContaining([asset.object_key, asset.public_url, asset.media_variants[0].object_key, asset.media_variants[0].public_url]),
        });
    });
    it.each(requests)('%s fails closed when usage cannot be checked', async (_name, invoke) => {
        mocks.usage.mockResolvedValue({ data: null, error: new Error('Usage unavailable') });
        await invoke();
        expect(mocks.removeObjects).not.toHaveBeenCalled();
        expect(mocks.removeRow).not.toHaveBeenCalled();
    });
    it.each(requests)('%s deletes unreferenced originals and variants', async (_name, invoke) => {
        await invoke();
        expect(mocks.removeObjects).toHaveBeenCalledWith([asset.object_key, asset.media_variants[0].object_key]);
        expect(mocks.removeRow).toHaveBeenCalledWith('id', asset.id);
    });
    it('does not interpret a missing usage response as zero references', async () => {
        mocks.usage.mockResolvedValue({ data: null, error: null });
        await expect(readMediaAssetUsage(client(), asset)).rejects.toThrow('Could not verify media usage');
    });
});
