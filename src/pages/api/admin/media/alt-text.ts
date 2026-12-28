export const prerender = false;
import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import {
    ALT_TEXT_DEFAULT_CONCURRENCY,
    ALT_TEXT_MAX_LENGTH,
    generateAltTextViaOpenRouter,
    pickOptimisedImageUrl,
    runWithConcurrency,
    type ContextualAltContext,
} from '../../../../lib/media/altText';
import { invalidateLibraryIndex } from '../../../../lib/media/libraryIndex';
import {
    assertSafeR2ObjectKey,
    buildR2PublicUrl,
    getR2Basename,
    getR2Config,
    headR2Object,
} from '../../../../lib/media/r2';

const MAX_BULK_KEYS = 20;
const inFlightKeys = new Set<string>();

type AltTextAction = 'generate' | 'accept' | 'discard' | 'contextual' | 'usage';

const serializeAltFields = (row: any) => ({
    objectKey: row.object_key,
    altText: row.alt_text || '',
    altTextSource: row.alt_text_source || (row.alt_text ? 'manual' : 'empty'),
    altTextStatus: row.alt_text_status || 'idle',
    altTextModel: row.alt_text_model || null,
    altTextGeneratedAt: row.alt_text_generated_at || null,
    altTextError: row.alt_text_error || null,
    altTextSuggestion: row.alt_text_suggestion || '',
    altTextSuggestionModel: row.alt_text_suggestion_model || null,
    altTextSuggestionAt: row.alt_text_suggestion_at || null,
});

const ALT_SELECT = [
    'id',
    'object_key',
    'public_url',
    'mime_type',
    'alt_text',
    'alt_text_source',
    'alt_text_status',
    'alt_text_model',
    'alt_text_generated_at',
    'alt_text_error',
    'alt_text_suggestion',
    'alt_text_suggestion_model',
    'alt_text_suggestion_at',
    'media_variants(variant_key,object_key,public_url)',
].join(',');

/**
 * Explicit, on-demand AI alt text endpoint for Studio Drive and Creator Studio editors.
 * Never runs automatically on upload or page render — every OpenRouter call requires
 * an authenticated admin action.
 */
export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    let body: any;
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ error: 'Invalid JSON request.' }, 400);
    }

    const action = body?.action as AltTextAction;
    if (!['generate', 'accept', 'discard', 'contextual', 'usage'].includes(action)) {
        return jsonResponse({ error: 'Unsupported alt text action.' }, 400);
    }

    const config = getR2Config();
    const { supabase, user } = authorization;

    // On-demand cross-site usage lookup (zero load while browsing folders).
    if (action === 'usage') {
        let key: string;
        try {
            if (typeof body?.objectKey !== 'string' || body.objectKey.endsWith('/')) throw new Error();
            key = assertSafeR2ObjectKey(body.objectKey);
        } catch {
            return jsonResponse({ error: 'Valid objectKey is required.' }, 400);
        }
        try {
            const { data: existing } = await supabase
                .from('media_assets')
                .select('id,object_key,public_url,media_variants(object_key,public_url)')
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .eq('object_key', key)
                .maybeSingle();
            const needles = [...new Set([
                key,
                key.split('/').map(encodeURIComponent).join('/'),
                existing?.public_url || buildR2PublicUrl(config, key),
                ...(existing?.media_variants || []).flatMap((v: { object_key: string; public_url?: string }) => [
                    v.object_key,
                    v.public_url || buildR2PublicUrl(config, v.object_key),
                ]),
            ].filter(Boolean))];
            const { data: usage, error } = await supabase.rpc('media_asset_usage_summary', {
                p_asset_id: existing?.id || null,
                p_needles: needles,
            });
            if (error) throw error;
            return jsonResponse({
                objectKey: key,
                total: Number(usage?.total || 0),
                sources: Array.isArray(usage?.sources) ? usage.sources : [],
            });
        } catch (error) {
            console.error('Could not check media usage:', error);
            return jsonResponse({ error: 'Could not check where this file is used.' }, 500);
        }
    }

    // Contextual alt text draft for a specific content placement (never alters media_assets).
    if (action === 'contextual') {
        let imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';
        const objectKey = typeof body?.objectKey === 'string' && body.objectKey.trim()
            ? (() => { try { return assertSafeR2ObjectKey(body.objectKey); } catch { return ''; } })()
            : '';

        if (!imageUrl && objectKey) {
            const { data: existing } = await supabase
                .from('media_assets')
                .select('public_url,media_variants(variant_key,object_key,public_url)')
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .eq('object_key', objectKey)
                .maybeSingle();
            const variants = (existing?.media_variants || []).map((variant: any) => ({
                variant_key: variant.variant_key,
                public_url: variant.object_key ? buildR2PublicUrl(config, variant.object_key) : variant.public_url,
            }));
            imageUrl = pickOptimisedImageUrl({
                public_url: existing?.public_url || buildR2PublicUrl(config, objectKey),
                variants,
            });
        }
        if (!/^https?:\/\//i.test(imageUrl)) {
            return jsonResponse({ error: 'A valid public image URL is required.' }, 400);
        }

        const context: ContextualAltContext = {
            area: typeof body?.context?.area === 'string' ? body.context.area.slice(0, 80) : undefined,
            title: typeof body?.context?.title === 'string' ? body.context.title.slice(0, 240) : undefined,
            caption: typeof body?.context?.caption === 'string' ? body.context.caption.slice(0, 500) : undefined,
            surroundingText: typeof body?.context?.surroundingText === 'string' ? body.context.surroundingText.slice(0, 800) : undefined,
            editorialContext: typeof body?.context?.editorialContext === 'string' ? body.context.editorialContext.slice(0, 800) : undefined,
        };

        try {
            const generated = await generateAltTextViaOpenRouter({
                mode: 'contextual',
                imageUrl,
                context,
            });
            return jsonResponse({
                altText: generated.altText,
                decorativeSuggested: generated.decorativeSuggested,
                model: generated.model,
            });
        } catch (error) {
            console.error('Could not generate contextual alt text:', error);
            return jsonResponse({ error: (error as Error).message || 'Could not generate contextual alt text.' }, 502);
        }
    }

    // Accept or discard a pending AI suggestion for a standalone asset.
    if (action === 'accept' || action === 'discard') {
        let key: string;
        try {
            if (typeof body?.objectKey !== 'string' || body.objectKey.endsWith('/')) throw new Error();
            key = assertSafeR2ObjectKey(body.objectKey);
        } catch {
            return jsonResponse({ error: 'Valid objectKey is required.' }, 400);
        }
        try {
            const { data: existing, error: fetchError } = await supabase
                .from('media_assets')
                .select(ALT_SELECT)
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .eq('object_key', key)
                .single();
            if (fetchError || !existing) return jsonResponse({ error: 'Image record not found.' }, 404);

            const updatePayload = action === 'accept'
                ? (() => {
                    const suggestion = String((existing as any).alt_text_suggestion || '').trim().slice(0, ALT_TEXT_MAX_LENGTH);
                    if (!suggestion) return null;
                    return {
                        alt_text: suggestion,
                        alt_text_source: 'ai',
                        alt_text_status: 'ready',
                        alt_text_model: (existing as any).alt_text_suggestion_model || (existing as any).alt_text_model || null,
                        alt_text_generated_at: (existing as any).alt_text_suggestion_at || new Date().toISOString(),
                        alt_text_error: null,
                        alt_text_suggestion: '',
                        alt_text_suggestion_model: null,
                        alt_text_suggestion_at: null,
                    };
                })()
                : {
                    alt_text_suggestion: '',
                    alt_text_suggestion_model: null,
                    alt_text_suggestion_at: null,
                    alt_text_status: (existing as any).alt_text?.trim() ? 'ready' : 'idle',
                    alt_text_error: null,
                };

            if (!updatePayload) return jsonResponse({ error: 'No AI suggestion available to accept.' }, 400);

            const { data: updated, error: updateError } = await supabase
                .from('media_assets')
                .update(updatePayload)
                .eq('id', (existing as any).id)
                .select(ALT_SELECT)
                .single();
            if (updateError) throw updateError;
            invalidateLibraryIndex(false);
            return jsonResponse(serializeAltFields(updated));
        } catch (error) {
            console.error(`Could not ${action} AI alt text suggestion:`, error);
            return jsonResponse({ error: `Could not ${action} the AI suggestion.` }, 500);
        }
    }

    // action === 'generate': single or bounded bulk explicit click-to-generate.
    let objectKeys: string[];
    const regenerate = Boolean(body?.regenerate);
    try {
        const rawKeys = Array.isArray(body?.objectKeys)
            ? body.objectKeys
            : typeof body?.objectKey === 'string'
                ? [body.objectKey]
                : [];
        if (!rawKeys.length || rawKeys.length > MAX_BULK_KEYS) {
            throw new Error(`Select between 1 and ${MAX_BULK_KEYS} images.`);
        }
        objectKeys = [...new Set<string>(rawKeys.map((raw: unknown) => {
            if (typeof raw !== 'string' || raw.endsWith('/')) throw new Error('Invalid image key.');
            return assertSafeR2ObjectKey(raw);
        }))];
    } catch (error) {
        return jsonResponse({ error: (error as Error).message || 'Invalid image selection.' }, 400);
    }

    const results = await runWithConcurrency(objectKeys, ALT_TEXT_DEFAULT_CONCURRENCY, async (key) => {
        const lockKey = `${config.bucket}:${key}`;
        if (inFlightKeys.has(lockKey)) {
            return { objectKey: key, skipped: true, reason: 'in_flight', error: 'Already generating for this image.' };
        }
        inFlightKeys.add(lockKey);
        try {
            let { data: existing, error: lookupError } = await supabase
                .from('media_assets')
                .select(ALT_SELECT)
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .eq('object_key', key)
                .maybeSingle();
            if (lookupError) throw lookupError;

            // Ensure uncatalogued R2 images are registered without overwriting existing rows.
            if (!existing) {
                const { object } = await headR2Object(key);
                if (!object.ContentType?.startsWith('image/')) {
                    return { objectKey: key, error: 'Alt text generation is only available for image files.' };
                }
                await supabase.from('media_assets').upsert({
                    storage_provider: 'cloudflare_r2',
                    storage_bucket: config.bucket,
                    object_key: key,
                    folder_path: key.includes('/') ? key.split('/').slice(0, -1).join('/') : '',
                    public_url: buildR2PublicUrl(config, key),
                    original_filename: getR2Basename(key),
                    mime_type: object.ContentType || 'image/jpeg',
                    file_size: Number(object.ContentLength || 0),
                    created_by: user.id,
                }, { onConflict: 'storage_provider,storage_bucket,object_key', ignoreDuplicates: true });
                const reload = await supabase
                    .from('media_assets')
                    .select(ALT_SELECT)
                    .eq('storage_provider', 'cloudflare_r2')
                    .eq('storage_bucket', config.bucket)
                    .eq('object_key', key)
                    .single();
                if (reload.error) throw reload.error;
                existing = reload.data;
            }

            const asset = existing as any;
            if (!String(asset.mime_type || '').startsWith('image/')) {
                return { objectKey: key, error: 'Alt text generation is only available for image files.' };
            }

            const existingAlt = String(asset.alt_text || '').trim();
            if (existingAlt && !regenerate) {
                return { objectKey: key, skipped: true, reason: 'already_present', ...serializeAltFields(asset) };
            }

            const variants = (asset.media_variants || []).map((variant: any) => ({
                variant_key: variant.variant_key,
                public_url: variant.object_key ? buildR2PublicUrl(config, variant.object_key) : variant.public_url,
            }));
            const imageUrl = pickOptimisedImageUrl({
                public_url: asset.public_url || buildR2PublicUrl(config, key),
                variants,
            });

            await supabase
                .from('media_assets')
                .update({ alt_text_status: 'generating', alt_text_error: null })
                .eq('id', asset.id);

            const generated = await generateAltTextViaOpenRouter({
                mode: 'standalone',
                imageUrl,
            });

            // Never silently overwrite an existing manual or AI description — stage for review instead.
            const updatePayload = existingAlt
                ? {
                    alt_text_status: 'ready',
                    alt_text_error: null,
                    alt_text_suggestion: generated.altText,
                    alt_text_suggestion_model: generated.model,
                    alt_text_suggestion_at: new Date().toISOString(),
                }
                : {
                    alt_text: generated.altText,
                    alt_text_source: 'ai',
                    alt_text_status: 'ready',
                    alt_text_model: generated.model,
                    alt_text_generated_at: new Date().toISOString(),
                    alt_text_error: null,
                    alt_text_suggestion: '',
                    alt_text_suggestion_model: null,
                    alt_text_suggestion_at: null,
                };

            const { data: updated, error: updateError } = await supabase
                .from('media_assets')
                .update(updatePayload)
                .eq('id', asset.id)
                .select(ALT_SELECT)
                .single();
            if (updateError) throw updateError;

            return {
                objectKey: key,
                needsReview: Boolean(existingAlt),
                ...serializeAltFields(updated),
            };
        } catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 300) : 'Could not generate alt text.';
            await supabase
                .from('media_assets')
                .update({ alt_text_status: 'failed', alt_text_error: message })
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .eq('object_key', key);
            return { objectKey: key, error: message, altTextStatus: 'failed', altTextError: message };
        } finally {
            inFlightKeys.delete(lockKey);
        }
    });

    invalidateLibraryIndex(false);
    return jsonResponse({
        results,
        generatedCount: results.filter((r) => !r.error && !r.skipped).length,
        reviewCount: results.filter((r) => (r as any).needsReview).length,
        skippedCount: results.filter((r) => r.skipped).length,
        failedCount: results.filter((r) => r.error && !r.skipped).length,
    });
};
