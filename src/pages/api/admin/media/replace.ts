import type { APIRoute } from 'astro';
import { dangerouslyDeleteByTag } from '@vercel/functions';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { commitImageReplacement, planImageReplacement } from '../../../../lib/media/replacement';

export const prerender = false;

const assetColumns = 'id,public_url,object_key,original_filename,mime_type,width,height,file_size,processing_status,deleted_at,media_variants(variant_key,object_key,public_url)';
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    const body = await request.json().catch(() => null);
    const { action, sourceUrl, targetId, revision } = body || {};
    if (!['preview', 'commit'].includes(action) || typeof sourceUrl !== 'string'
        || sourceUrl.length > 2048 || typeof targetId !== 'string' || !uuid.test(targetId)
        || (action === 'commit' && (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)))) {
        return jsonResponse({ error: 'Choose a valid source and replacement image.' }, 400);
    }
    const parsed = URL.canParse(sourceUrl) ? new URL(sourceUrl) : null;
    if ((!parsed || !['https:', 'http:'].includes(parsed.protocol)) && !/^\/(?!\/)/.test(sourceUrl)) {
        return jsonResponse({ error: 'The source image URL is invalid.' }, 400);
    }

    const { supabase } = authorization;
    try {
        const [original, replacement] = await Promise.all([
            supabase.from('media_assets').select(assetColumns).eq('public_url', sourceUrl).maybeSingle(),
            supabase.from('media_assets').select(assetColumns).eq('id', targetId).maybeSingle(),
        ]);
        if (original.error || replacement.error) throw original.error || replacement.error;
        const target = replacement.data;
        if (!target?.public_url || target.deleted_at || !target.mime_type?.startsWith('image/')) {
            return jsonResponse({ error: 'Choose an active image from the Media Library.' }, 400);
        }
        let source = original.data;
        if (!source) {
            const variant = await supabase.from('media_variants').select('asset_id').eq('public_url', sourceUrl).maybeSingle();
            if (variant.error) throw variant.error;
            if (variant.data) {
                const parent = await supabase.from('media_assets').select(assetColumns).eq('id', variant.data.asset_id).single();
                if (parent.error) throw parent.error;
                source = parent.data;
            }
        }
        if (source?.mime_type?.startsWith('video/') || source?.id === target.id || sourceUrl === target.public_url) {
            return jsonResponse({ error: 'Choose a different image.' }, 400);
        }

        const plan = await planImageReplacement(supabase, source || { public_url: sourceUrl }, target, sourceUrl);
        if (action === 'commit' && revision !== plan.revision) {
            return jsonResponse({ error: 'Affected uses changed. Review a new replacement preview.' }, 409);
        }
        if (!plan.uses.length) return jsonResponse({ error: 'No editable placements use this image.' }, 404);
        if (action === 'preview') return jsonResponse({
            revision: plan.revision, uses: plan.uses,
            original: source?.original_filename || sourceUrl,
            replacement: target.original_filename || target.public_url,
        });

        const tags = await commitImageReplacement(supabase, target.id, plan.changes);
        const refresh = await Promise.allSettled(tags.map(async (tag) =>
            dangerouslyDeleteByTag(tag, { revalidationDeadlineSeconds: 0 })));
        const cacheWarning = refresh.some((result) => result.status === 'rejected')
            ? 'Image references were replaced. Some public caches could not be refreshed immediately.'
            : undefined;
        return jsonResponse({ updated: plan.uses.length, cacheWarning });
    } catch (error) {
        const code = (error as { code?: string })?.code;
        if (code === '40001' || code === '40P01') {
            return jsonResponse({ error: 'An affected record or image changed. Review a new replacement preview.' }, 409);
        }
        if (code === '23505') {
            return jsonResponse({ error: 'This image already occupies a unique slot in an affected collection. Choose another image.' }, 409);
        }
        if (code === 'PGRST202') {
            return jsonResponse({ error: 'The media replacement database migration is required.' }, 503);
        }
        console.error('[media replacement]', error);
        return jsonResponse({ error: error instanceof Error ? error.message : 'Could not replace image references.' }, 500);
    }
};
