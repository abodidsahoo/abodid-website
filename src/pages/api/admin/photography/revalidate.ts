import type { APIRoute } from 'astro';
import { dangerouslyDeleteByTag } from '@vercel/functions';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { PHOTOGRAPHY_INDEX_CACHE_TAG } from '../../../../lib/photography/cache';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
    // This endpoint is called by the same-origin admin UI, never by a webhook.
    if (request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return jsonResponse({ error: 'Cross-site publishing is not allowed.' }, 403);
    }

    try {
        const authorization = await authorizeAdminRequest(request);
        if (!authorization.ok) return authorization.response;

        // Only this listing is evicted. Foreground regeneration ensures the
        // next visitor sees the saved order instead of one more stale response.
        await dangerouslyDeleteByTag(PHOTOGRAPHY_INDEX_CACHE_TAG, {
            revalidationDeadlineSeconds: 0,
        });
        return jsonResponse({ refreshed: true });
    } catch (error) {
        console.error('[photography] Listing cache refresh failed:', error);
        return jsonResponse({ error: 'Could not refresh the photography listing.' }, 502);
    }
};
