export const prerender = false;
import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { ALT_TEXT_MAX_LENGTH, resolveImageAltText } from '../../../../lib/media/altText';

const cleanPlacementKey = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim().slice(0, 360);
    return /^[a-z0-9._:-]+$/i.test(trimmed) ? trimmed : '';
};

const lookupDefaultAlt = async (supabase: any, imageUrl: string, objectKey: string) => {
    if (objectKey) {
        const { data } = await supabase
            .from('media_assets')
            .select('id,alt_text,alt_text_source')
            .eq('object_key', objectKey)
            .is('deleted_at', null)
            .maybeSingle();
        if (data) return { id: data.id, altText: data.alt_text || '', source: data.alt_text_source || 'empty' };
    }
    if (imageUrl) {
        const { data } = await supabase
            .from('media_assets')
            .select('id,alt_text,alt_text_source')
            .eq('public_url', imageUrl)
            .is('deleted_at', null)
            .maybeSingle();
        if (data) return { id: data.id, altText: data.alt_text || '', source: data.alt_text_source || 'empty' };
    }
    return { id: null, altText: '', source: 'empty' };
};

export const GET: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    const params = new URL(request.url).searchParams;
    const placementKey = cleanPlacementKey(params.get('placementKey'));
    const imageUrl = (params.get('imageUrl') || '').trim();
    const objectKey = (params.get('objectKey') || '').trim();
    if (!placementKey) return jsonResponse({ error: 'Valid placementKey is required.' }, 400);

    try {
        const [{ data: override }, defaultAsset] = await Promise.all([
            authorization.supabase
                .from('media_alt_overrides')
                .select('placement_key,area,entity_id,slot,media_asset_id,image_url,object_key,alt_text_override,alt_text_source,alt_text_model,is_decorative,updated_at')
                .eq('placement_key', placementKey)
                .maybeSingle(),
            lookupDefaultAlt(authorization.supabase, imageUrl, objectKey),
        ]);

        const resolved = resolveImageAltText({
            decorative: Boolean(override?.is_decorative),
            contextualAlt: override?.alt_text_override || '',
            defaultAlt: defaultAsset.altText,
        });

        return jsonResponse({
            placementKey,
            override: override || null,
            defaultAlt: defaultAsset.altText,
            defaultAltSource: defaultAsset.source,
            mediaAssetId: defaultAsset.id || override?.media_asset_id || null,
            resolved,
        });
    } catch (error) {
        console.error('Could not read contextual alt override:', error);
        return jsonResponse({ error: 'Could not read contextual alt override.' }, 500);
    }
};

export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    let body: any;
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ error: 'Invalid JSON request.' }, 400);
    }

    const placementKey = cleanPlacementKey(body?.placementKey);
    if (!placementKey) return jsonResponse({ error: 'Valid placementKey is required.' }, 400);

    const isDecorative = Boolean(body?.isDecorative);
    const overrideText = typeof body?.altText === 'string' ? body.altText.trim().slice(0, ALT_TEXT_MAX_LENGTH) : '';
    const source = body?.source === 'ai' ? 'ai' : 'manual';
    const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const objectKey = typeof body?.objectKey === 'string' ? body.objectKey.trim() : '';

    try {
        const defaultAsset = await lookupDefaultAlt(authorization.supabase, imageUrl, objectKey);

        // If neither decorative nor override text is provided, remove the override
        // so the placement cleanly inherits live media_assets.alt_text.
        if (!isDecorative && !overrideText) {
            await authorization.supabase.from('media_alt_overrides').delete().eq('placement_key', placementKey);
            const resolved = resolveImageAltText({ defaultAlt: defaultAsset.altText });
            return jsonResponse({
                placementKey,
                override: null,
                defaultAlt: defaultAsset.altText,
                resolved,
            });
        }

        const record = {
            placement_key: placementKey,
            area: typeof body?.area === 'string' ? body.area.slice(0, 60) : 'general',
            entity_id: typeof body?.entityId === 'string' ? body.entityId.slice(0, 120) : '',
            slot: typeof body?.slot === 'string' ? body.slot.slice(0, 120) : '',
            media_asset_id: defaultAsset.id,
            image_url: imageUrl,
            object_key: objectKey,
            alt_text_override: isDecorative ? '' : overrideText,
            alt_text_source: source,
            alt_text_model: source === 'ai' && typeof body?.model === 'string' ? body.model.slice(0, 120) : null,
            is_decorative: isDecorative,
            updated_by: authorization.user.id,
        };

        const { data, error } = await authorization.supabase
            .from('media_alt_overrides')
            .upsert(record, { onConflict: 'placement_key' })
            .select('placement_key,area,entity_id,slot,media_asset_id,image_url,object_key,alt_text_override,alt_text_source,alt_text_model,is_decorative,updated_at')
            .single();
        if (error) throw error;

        const resolved = resolveImageAltText({
            decorative: data.is_decorative,
            contextualAlt: data.alt_text_override,
            defaultAlt: defaultAsset.altText,
        });

        return jsonResponse({
            placementKey,
            override: data,
            defaultAlt: defaultAsset.altText,
            resolved,
        });
    } catch (error) {
        console.error('Could not save contextual alt override:', error);
        return jsonResponse({ error: 'Could not save contextual alt override.' }, 500);
    }
};

export const DELETE: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    const params = new URL(request.url).searchParams;
    const placementKey = cleanPlacementKey(params.get('placementKey'));
    if (!placementKey) return jsonResponse({ error: 'Valid placementKey is required.' }, 400);

    try {
        const { error } = await authorization.supabase
            .from('media_alt_overrides')
            .delete()
            .eq('placement_key', placementKey);
        if (error) throw error;
        return jsonResponse({ placementKey, override: null, reset: true });
    } catch (error) {
        console.error('Could not reset contextual alt override:', error);
        return jsonResponse({ error: 'Could not reset contextual alt override.' }, 500);
    }
};
