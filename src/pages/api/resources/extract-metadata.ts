export const prerender = false;

import type { APIRoute } from 'astro';
import { isAmazonHostedUrl } from '../../../lib/affiliate/amazon';
import { extractResourceMetadata } from '../../../lib/resources/extractMetadata';

export const GET: APIRoute = async ({ request }) => {
    const url = new URL(request.url);
    const targetUrl = url.searchParams.get('url');

    if (!targetUrl) {
        return new Response(JSON.stringify({ error: 'Missing URL parameter' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    try {
        new URL(targetUrl);
        if (isAmazonHostedUrl(targetUrl)) {
            return new Response(
                JSON.stringify({
                    error: 'Amazon URLs cannot be scraped. Enter title, description, and upload your own image to R2 or Supabase Storage.',
                    affiliateBlocked: true,
                }),
                {
                    status: 422,
                    headers: { 'Content-Type': 'application/json' },
                },
            );
        }

        const extracted = await extractResourceMetadata(targetUrl);

        return new Response(JSON.stringify(extracted), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error: any) {
        return new Response(JSON.stringify({ error: error?.message || 'Metadata extraction failed.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
