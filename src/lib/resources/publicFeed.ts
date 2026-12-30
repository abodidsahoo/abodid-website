import { createSupabaseServiceClient } from '../supabaseServer';
import type { HubResource, ResourceAudience } from './types';

export interface PublicResourceFilters {
  query?: string;
  audience?: ResourceAudience | string | null;
  tags?: string[];
  sort?: 'newest' | 'top';
  username?: string;
}

/**
 * Server-only loader for publicly approved resources.
 * Uses the service-role client solely to read approved rows and safe public
 * profile fields without tripping the locked-down `profiles` table for anon.
 */
export async function getApprovedResourcesServer(
  filters: PublicResourceFilters = {},
): Promise<HubResource[]> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return [];

  let query = supabase
    .from('hub_resources')
    .select(`
      id,
      created_at,
      updated_at,
      title,
      description,
      url,
      submitted_by,
      status,
      audience,
      thumbnail_url,
      credit_text,
      upvotes_count,
      tags:hub_resource_tags (
        tag_id,
        tag:hub_tags (id, name)
      )
    `)
    .eq('status', 'approved');

  if (filters.query && filters.query.trim().length > 0) {
    query = query.textSearch('fts', filters.query, {
      type: 'websearch',
      config: 'english',
    });
  }

  if (filters.audience) {
    query = query.eq('audience', filters.audience);
  }

  if (filters.username) {
    const { data: profile } = await supabase
      .from('public_profiles')
      .select('id')
      .eq('username', filters.username)
      .single();
    if (!profile?.id) return [];
    query = query.eq('submitted_by', profile.id);
  }

  if (filters.sort === 'top') {
    query = query.order('upvotes_count', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error || !data) {
    console.error('Error fetching public approved resources:', error);
    return [];
  }

  // Enrich submitter_profile from the safe `public_profiles` view (never raw `profiles`).
  const submitterIds = [
    ...new Set(
      data
        .map((item: any) => item.submitted_by)
        .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0),
    ),
  ];
  const profileMap = new Map<string, { username: string | null; full_name: string | null; avatar_url: string | null }>();
  if (submitterIds.length > 0) {
    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', submitterIds);
    for (const p of profiles || []) {
      profileMap.set(p.id, {
        username: p.username ?? null,
        full_name: p.full_name ?? null,
        avatar_url: p.avatar_url ?? null,
      });
    }
  }

  let resources: HubResource[] = data.map((item: any) => ({
    ...item,
    submitter_profile: item.submitted_by ? profileMap.get(item.submitted_by) : undefined,
    tags: item.tags
      ?.map((t: any) => t.tag)
      ?.filter((tag: any) => tag !== null) || [],
  }));

  if (filters.tags && filters.tags.length > 0) {
    resources = resources.filter((res) => {
      const names = (res.tags || []).map((t) => t.name);
      return filters.tags!.some((tag) => names.includes(tag));
    });
  }

  // Visual-first default: items with thumbnails appear before bare links.
  if (filters.sort !== 'top') {
    resources.sort((a, b) => {
      const diff = Number(Boolean(b.thumbnail_url)) - Number(Boolean(a.thumbnail_url));
      if (diff !== 0) return diff;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }

  return resources;
}
