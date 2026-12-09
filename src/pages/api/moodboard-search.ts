export const prerender = false;
import type { APIRoute } from 'astro';
import { searchMoodboard } from '../../lib/moodboard/semanticSearchServer';

export const POST: APIRoute = async ({ request, url }) => {
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    const origin = request.headers.get('origin');
    if ((origin && origin !== url.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
        return new Response(JSON.stringify({ error: 'Search from the moodboard page.' }), { status: 403, headers });
    }
    if (!request.headers.get('content-type')?.includes('application/json') || Number(request.headers.get('content-length') || 0) > 4096) {
        return new Response(JSON.stringify({ error: 'Invalid search request.' }), { status: 400, headers });
    }
    try {
        const result = await searchMoodboard(request);
        return new Response(JSON.stringify(result.body), { status: result.status, headers: {
            ...headers,
            ...('retryAfter' in result.body ? { 'Retry-After': String(result.body.retryAfter) } : {}),
        } });
    } catch (error) {
        if (error instanceof SyntaxError) return new Response(JSON.stringify({ error: 'Invalid search request.' }), { status: 400, headers });
        console.error('Moodboard search:', error instanceof Error ? error.message : 'Search failed.');
        return new Response(JSON.stringify({ error: 'Search is taking a break. Try again; keyword matches still work.' }), { status: 503, headers });
    }
};
