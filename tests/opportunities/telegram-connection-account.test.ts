import { beforeEach, describe, expect, it, vi } from 'vitest';

const harness = vi.hoisted(() => ({ authorize: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() }));
vi.mock('../../src/lib/opportunities/userAuth', async original => ({
    ...await original<typeof import('../../src/lib/opportunities/userAuth')>(),
    authorizeOpportunityRequest: harness.authorize,
}));
vi.mock('../../src/lib/integrations/telegramConnectionRelay', () => ({ relayTelegramConnectionInDevelopment: vi.fn().mockResolvedValue(null) }));
vi.mock('../../src/lib/integrations/telegram', async original => ({
    ...await original<typeof import('../../src/lib/integrations/telegram')>(),
    isTelegramConfigured: () => true,
    getTelegramConfig: () => ({ botToken: 'configured', webhookSecret: 'configured', botUsername: 'ExampleBot', enabled: true }),
}));
import { GET } from '../../src/pages/api/integrations/telegram/connection';

const get = (query = '') => GET({ request: new Request(`https://abodid.com/api/integrations/telegram/connection${query}`) } as any);
beforeEach(() => {
    vi.clearAllMocks();
    harness.from.mockReturnValue(harness); harness.select.mockReturnValue(harness); harness.eq.mockReturnValue(harness);
    harness.authorize.mockResolvedValue({ ok: true, user: { id: 'signed-in-viewer' }, serviceClient: { from: harness.from } });
    harness.maybeSingle.mockResolvedValue({ data: null, error: null });
});

describe('Telegram connection belongs to the authenticated Tracker account', () => {
    it('does not treat a configured bot as a personal connection', async () => {
        expect(await (await get()).json()).toMatchObject({ enabled: true, status: 'disconnected', username: null, linked_at: null });
    });

    it('uses the authenticated user even while another collection is being viewed', async () => {
        await get('?username=another-person&user_id=someone-else');
        expect(harness.eq.mock.calls).toEqual([['user_id', 'signed-in-viewer'], ['provider', 'telegram']]);
    });

    it('changes the lookup when a different user signs in', async () => {
        await get();
        harness.authorize.mockResolvedValue({ ok: true, user: { id: 'second-viewer' }, serviceClient: { from: harness.from } });
        await get();
        expect(harness.eq.mock.calls.filter(([field]) => field === 'user_id')).toEqual([
            ['user_id', 'signed-in-viewer'], ['user_id', 'second-viewer'],
        ]);
    });

    it('returns the linked Telegram handle and date for this account only', async () => {
        harness.maybeSingle.mockResolvedValue({ data: { status: 'active', provider_username: 'ExamplePerson', linked_at: '2026-10-21T12:23:16Z' }, error: null });
        expect(await (await get()).json()).toMatchObject({ status: 'active', username: 'ExamplePerson', linked_at: '2026-10-21T12:23:16Z' });
    });

    it('keeps a started connection pending until Telegram confirms it', async () => {
        harness.maybeSingle.mockResolvedValue({ data: { status: 'pending' }, error: null });
        expect(await (await get()).json()).toMatchObject({ status: 'pending', username: null, linked_at: null });
    });

    it('does not look up a private connection without a verified session', async () => {
        harness.authorize.mockResolvedValue({ ok: false, response: new Response('{}', { status: 401 }) });
        expect((await get()).status).toBe(401);
        expect(harness.from).not.toHaveBeenCalled();
    });
});
