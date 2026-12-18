import { getTelegramConfig, isTelegramConfigured } from './telegram';

/** Keep the production bot/webhook on Vercel when developing without bot secrets. */
export async function relayTelegramConnectionInDevelopment(request: Request): Promise<Response | null> {
    if (!import.meta.env.DEV || isTelegramConfigured()) return null;
    const authorization = request.headers.get('authorization');
    if (!authorization || !/^Bearer \S+$/i.test(authorization)) return null;

    let endpoint: URL;
    try {
        const canonical = new URL(getTelegramConfig().siteUrl);
        const caller = new URL(request.url);
        if (canonical.protocol !== 'https:' || canonical.username || canonical.password
            || canonical.origin === caller.origin) return null;
        endpoint = new URL('/api/integrations/telegram/connection', canonical.origin);
    } catch {
        return null;
    }

    try {
        const hasBody = request.method === 'POST' || request.method === 'PATCH';
        const response = await fetch(endpoint, {
            method: request.method,
            headers: { Authorization: authorization, ...(hasBody ? { 'Content-Type': 'application/json' } : {}) },
            body: hasBody ? await request.text() : undefined,
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(15_000),
        });
        if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Unexpected response');
        return new Response(await response.text(), {
            status: response.status,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
    } catch {
        return new Response(JSON.stringify({
            error: 'Couldn’t reach Telegram. Please try again.',
            code: 'TELEGRAM_CONNECTION_UNAVAILABLE',
        }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
}
