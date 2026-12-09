import { createClient } from 'npm:@supabase/supabase-js@2.112.0';
import { searchMoodboardRequest } from '../_shared/moodboard-search.ts';

const allowedOrigin = (origin: string) => [
    'https://abodid.com', 'https://www.abodid.com', 'http://localhost:4321', 'http://127.0.0.1:4321',
].includes(origin) || /^https:\/\/abodid-website-[a-z0-9]+-abodid-sahoos-projects\.vercel\.app$/.test(origin);

// A single lightweight database client, outside the site's large SSR bundle.
const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (request: Request) => {
    const origin = request.headers.get('origin') || '';
    const headers: Record<string, string> = {
        'Cache-Control': 'no-store', 'Vary': 'Origin',
        ...(allowedOrigin(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
        'Access-Control-Allow-Headers': 'content-type, apikey, authorization',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Max-Age': '86400',
    };
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
    if (origin && !allowedOrigin(origin)) return json({ error: 'Search from the moodboard page.' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);
    // Supabase's gateway validates the caller's JWT (including its public anon
    // JWT). The durable per-client limit then runs before any paid work.
    if (!request.headers.get('content-type')?.includes('application/json') || Number(request.headers.get('content-length') || 0) > 4096) {
        return json({ error: 'Invalid search request.' }, 400);
    }
    try {
        const configuredThreshold = Number(Deno.env.get('MOODBOARD_SEARCH_THRESHOLD') || '0.28');
        const result = await searchMoodboardRequest(request, {
            client,
            apiKey: Deno.env.get('OPENROUTER_API_KEY') || '',
            threshold: Number.isFinite(configuredThreshold) ? configuredThreshold : 0.28,
            clientIp: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown',
        });
        if ('retryAfter' in result.body) headers['Retry-After'] = String(result.body.retryAfter);
        return json(result.body, result.status);
    } catch (error) {
        if (error instanceof SyntaxError) return json({ error: 'Invalid search request.' }, 400);
        console.error('Moodboard search:', error instanceof Error ? error.message : 'Search failed.');
        return json({ error: 'Search is taking a break. Try again; keyword matches still work.' }, 503);
    }
});
