export const prerender = false;

import type { APIRoute } from 'astro';
import { getApprovedResourcesServer } from '../../../lib/resources/publicFeed';

export const GET: APIRoute = async ({ url }) => {
  try {
    const query = url.searchParams.get('q') || undefined;
    const audience = url.searchParams.get('audience') || undefined;
    const username = url.searchParams.get('username') || undefined;
    const sortParam = url.searchParams.get('sort');
    const sort = sortParam === 'top' ? 'top' : 'newest';
    const tagsParam = url.searchParams.get('tags');
    const tags = tagsParam
      ? tagsParam.split(',').map((tag) => tag.trim()).filter(Boolean)
      : undefined;

    const resources = await getApprovedResourcesServer({
      query,
      audience,
      username,
      sort,
      tags,
    });

    return new Response(JSON.stringify({ resources }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (error: any) {
    console.error('Public resources API failed:', error);
    return new Response(JSON.stringify({ error: 'Could not load resources.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
