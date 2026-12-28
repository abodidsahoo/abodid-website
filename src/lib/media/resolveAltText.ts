import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveImageAltText, type AltTextResolution } from './altText';

export interface AltLookupRequest {
    placementKey?: string;
    imageUrl?: string;
    objectKey?: string;
    localAlt?: string;
    decorative?: boolean;
}

export interface AltLookupMaps {
    overridesByPlacement: Map<string, { alt_text_override: string; is_decorative: boolean; alt_text_source: string }>;
    defaultsByUrl: Map<string, string>;
    defaultsByKey: Map<string, string>;
}

const emptyMaps = (): AltLookupMaps => ({
    overridesByPlacement: new Map(),
    defaultsByUrl: new Map(),
    defaultsByKey: new Map(),
});

/**
 * Batch-fetches contextual overrides and default media_assets.alt_text in at most
 * two lightweight Supabase queries per page render (zero N+1, zero AI calls).
 * Fails open to local/default values if the migration hasn't been applied yet.
 */
export async function loadAltLookupMaps(
    supabase: SupabaseClient | null | undefined,
    requests: AltLookupRequest[],
): Promise<AltLookupMaps> {
    if (!supabase || !requests.length) return emptyMaps();

    const placementKeys = [...new Set(requests.map((item) => item.placementKey?.trim()).filter(Boolean) as string[])];
    const imageUrls = [...new Set(requests.map((item) => item.imageUrl?.trim()).filter(Boolean) as string[])];
    const objectKeys = [...new Set(requests.map((item) => item.objectKey?.trim()).filter(Boolean) as string[])];

    const maps = emptyMaps();

    const tasks: Promise<void>[] = [];
    if (placementKeys.length) {
        tasks.push((async () => {
            const { data, error } = await supabase
                .from('media_alt_overrides')
                .select('placement_key,alt_text_override,is_decorative,alt_text_source')
                .in('placement_key', placementKeys);
            if (error || !data) return;
            for (const row of data) {
                maps.overridesByPlacement.set(row.placement_key, row);
            }
        })());
    }
    if (imageUrls.length || objectKeys.length) {
        tasks.push((async () => {
            if (imageUrls.length) {
                const { data, error } = await supabase
                    .from('media_assets')
                    .select('public_url,object_key,alt_text')
                    .is('deleted_at', null)
                    .in('public_url', imageUrls);
                if (!error && data) {
                    for (const row of data) {
                        if (row.public_url) maps.defaultsByUrl.set(row.public_url, row.alt_text || '');
                        if (row.object_key) maps.defaultsByKey.set(row.object_key, row.alt_text || '');
                    }
                }
            }
            if (objectKeys.length) {
                const { data, error } = await supabase
                    .from('media_assets')
                    .select('public_url,object_key,alt_text')
                    .is('deleted_at', null)
                    .in('object_key', objectKeys);
                if (!error && data) {
                    for (const row of data) {
                        if (row.public_url) maps.defaultsByUrl.set(row.public_url, row.alt_text || '');
                        if (row.object_key) maps.defaultsByKey.set(row.object_key, row.alt_text || '');
                    }
                }
            }
        })());
    }

    await Promise.all(tasks);
    return maps;
}

/** Resolves a single placement using preloaded maps. */
export function resolvePlacementAlt(
    maps: AltLookupMaps,
    request: AltLookupRequest,
): AltTextResolution {
    const override = request.placementKey ? maps.overridesByPlacement.get(request.placementKey) : undefined;
    const defaultAlt = (request.objectKey ? maps.defaultsByKey.get(request.objectKey) : '')
        || (request.imageUrl ? maps.defaultsByUrl.get(request.imageUrl) : '')
        || '';

    return resolveImageAltText({
        decorative: request.decorative === true || override?.is_decorative === true,
        contextualAlt: override?.alt_text_override || request.localAlt || '',
        defaultAlt,
    });
}
