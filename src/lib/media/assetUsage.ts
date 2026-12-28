import type { SupabaseClient } from '@supabase/supabase-js';

type UsageAsset = {
    id?: string;
    object_key: string;
    public_url?: string;
    media_variants?: { object_key: string; public_url?: string }[];
};

/** Check IDs and original/variant URLs across the existing site usage index. */
export async function readMediaAssetUsage(supabase: SupabaseClient, asset: UsageAsset) {
    const needles = [...new Set([asset, ...(asset.media_variants || [])].flatMap((item) => [
        item.object_key,
        item.object_key.split('/').map(encodeURIComponent).join('/'),
        item.public_url || '',
    ]).filter(Boolean))];
    const { data, error } = await supabase.rpc('media_asset_usage_summary', {
        p_asset_id: asset.id || null,
        p_needles: needles,
    });
    if (error) throw error;
    const total = Number(data?.total);
    if (!Number.isSafeInteger(total) || total < 0) {
        throw new Error('Could not verify media usage. Please try again.');
    }
    return { total, sources: Array.isArray(data.sources) ? data.sources : [] };
}
