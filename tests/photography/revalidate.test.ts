import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/admin/serverAuth', () => ({
    authorizeAdminRequest: vi.fn(),
    jsonResponse: (body: unknown, status = 200) => Response.json(body, {
        status, headers: { 'Cache-Control': 'no-store' },
    }),
}));
vi.mock('@vercel/functions', () => ({ dangerouslyDeleteByTag: vi.fn() }));

import { authorizeAdminRequest } from '../../src/lib/admin/serverAuth';
import { dangerouslyDeleteByTag } from '@vercel/functions';
import { POST } from '../../src/pages/api/admin/photography/revalidate';

const publish = (headers = {}) => POST({
    request: new Request('https://abodid.com/api/admin/photography/revalidate', {
        method: 'POST', headers,
    }),
} as any);

beforeEach(() => vi.resetAllMocks());

describe('photography listing cache publishing', () => {
    for (const status of [401, 403]) {
        it(`does not touch the cache when authorization returns ${status}`, async () => {
            vi.mocked(authorizeAdminRequest).mockResolvedValue({
                ok: false, response: Response.json({ error: 'Denied' }, { status }),
            });
            expect((await publish()).status).toBe(status);
            expect(dangerouslyDeleteByTag).not.toHaveBeenCalled();
        });
    }

    it('rejects cross-site requests before checking authentication', async () => {
        expect((await publish({ 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
        expect(authorizeAdminRequest).not.toHaveBeenCalled();
        expect(dangerouslyDeleteByTag).not.toHaveBeenCalled();
    });

    it('waits for eviction of only the photography listing before returning success', async () => {
        vi.mocked(authorizeAdminRequest).mockResolvedValue({ ok: true } as any);
        let finish!: () => void;
        vi.mocked(dangerouslyDeleteByTag).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        let completed = false;
        const response = publish().then(value => { completed = true; return value; });
        await vi.waitFor(() => expect(dangerouslyDeleteByTag).toHaveBeenCalledExactlyOnceWith(
            'photography-index', { revalidationDeadlineSeconds: 0 },
        ));
        expect(completed).toBe(false);
        finish();
        const result = await response;
        expect(result.headers.get('Cache-Control')).toBe('no-store');
        expect(await result.json()).toEqual({ refreshed: true });
    });

    it('reports a purge failure instead of claiming the listing is refreshed', async () => {
        vi.mocked(authorizeAdminRequest).mockResolvedValue({ ok: true } as any);
        vi.mocked(dangerouslyDeleteByTag).mockRejectedValue(new Error('purge unavailable'));
        const result = await publish();
        expect(result.status).toBe(502);
        expect(await result.json()).toEqual({ error: 'Could not refresh the photography listing.' });
    });
});
