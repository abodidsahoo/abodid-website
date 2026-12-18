import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const harness = vi.hoisted(() => ({ configured: vi.fn(), config: vi.fn(), fetch: vi.fn() }));
vi.mock('../../src/lib/integrations/telegram', () => ({
    isTelegramConfigured: harness.configured,
    getTelegramConfig: harness.config,
}));
import { relayTelegramConnectionInDevelopment } from '../../src/lib/integrations/telegramConnectionRelay';

const request = (method = 'GET', url = 'http://localhost:4321/api/integrations/telegram/connection') => new Request(url, {
    method,
    headers: { Authorization: 'Bearer test-session', Cookie: 'private=local', 'X-Forwarded-Host': 'attacker.example' },
    ...(['POST', 'PATCH'].includes(method) ? { body: JSON.stringify({ timezone: 'Asia/Kolkata' }) } : {}),
});

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('DEV', true);
    vi.stubGlobal('fetch', harness.fetch);
    harness.configured.mockReturnValue(false);
    harness.config.mockReturnValue({ siteUrl: 'https://abodid.com:443/ignored-path?ignored=yes' });
    harness.fetch.mockResolvedValue(Response.json({ enabled: true, status: 'disconnected' }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('Development Telegram connection relay', () => {
    it.each(['GET', 'POST', 'PATCH', 'DELETE'])('relays %s only to the configured live endpoint with the user session', async method => {
        const response = await relayTelegramConnectionInDevelopment(request(method));
        expect(await response?.json()).toEqual({ enabled: true, status: 'disconnected' });
        expect(response?.headers.get('cache-control')).toBe('no-store');
        const [url, options] = harness.fetch.mock.calls[0];
        expect(url.href).toBe('https://abodid.com/api/integrations/telegram/connection');
        expect(options).toMatchObject({ method, cache: 'no-store', redirect: 'error' });
        expect(options.headers).toEqual({ Authorization: 'Bearer test-session',
            ...(['POST', 'PATCH'].includes(method) ? { 'Content-Type': 'application/json' } : {}) });
        expect(options.body).toBe(['POST', 'PATCH'].includes(method) ? JSON.stringify({ timezone: 'Asia/Kolkata' }) : undefined);
        expect(options.signal).toBeInstanceOf(AbortSignal);
    });

    it('keeps production requests and locally configured bots on their existing path', async () => {
        vi.stubEnv('DEV', false);
        expect(await relayTelegramConnectionInDevelopment(request())).toBeNull();
        vi.stubEnv('DEV', true);
        harness.configured.mockReturnValue(true);
        expect(await relayTelegramConnectionInDevelopment(request())).toBeNull();
        expect(harness.fetch).not.toHaveBeenCalled();
    });

    it.each(['http://abodid.com', 'https://user:password@abodid.com', 'not a URL', 'data:text/plain,hello'])('rejects an unsafe configured destination: %s', async siteUrl => {
        harness.config.mockReturnValue({ siteUrl });
        expect(await relayTelegramConnectionInDevelopment(request())).toBeNull();
        expect(harness.fetch).not.toHaveBeenCalled();
    });

    it('does not loop through the canonical site or relay unauthenticated requests', async () => {
        expect(await relayTelegramConnectionInDevelopment(request('GET', 'https://abodid.com:443/api/integrations/telegram/connection'))).toBeNull();
        expect(await relayTelegramConnectionInDevelopment(new Request('http://localhost:4321/api/integrations/telegram/connection'))).toBeNull();
        expect(harness.fetch).not.toHaveBeenCalled();
    });

    it('preserves rejection of an invalid user session by the live site', async () => {
        harness.fetch.mockResolvedValue(Response.json({ error: 'Unauthorized' }, { status: 401 }));
        const response = await relayTelegramConnectionInDevelopment(request());
        expect(response?.status).toBe(401);
        expect(await response?.json()).toEqual({ error: 'Unauthorized' });
    });

    it.each(['network failure', 'unexpected HTML'])('returns a retryable message for %s', async failure => {
        if (failure === 'network failure') harness.fetch.mockRejectedValue(new TypeError('fetch failed'));
        else harness.fetch.mockResolvedValue(new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } }));
        const response = await relayTelegramConnectionInDevelopment(request());
        expect(response?.status).toBe(503);
        expect(await response?.json()).toMatchObject({ code: 'TELEGRAM_CONNECTION_UNAVAILABLE' });
    });
});
