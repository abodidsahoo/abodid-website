export const prerender = false;
import { getGlobalSiteSearchIndex } from '../../lib/globalSiteSearch.js';

export async function GET() {
  try {
    const items = await getGlobalSiteSearchIndex();
    return new Response(JSON.stringify({ items }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (error) {
    console.error('[site-search] Failed to build public index:', error?.message);
    return new Response(JSON.stringify({ items: [] }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
}
