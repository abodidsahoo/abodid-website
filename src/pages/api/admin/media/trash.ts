export const prerender = false;
import type { APIRoute } from 'astro';
import { readMediaAssetUsage } from '../../../../lib/media/assetUsage';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { invalidateLibraryIndex } from '../../../../lib/media/libraryIndex';
import { invalidateLibraryTreeCache, isMissingTrashColumnError, TRASH_TTL_MS } from '../../../../lib/media/libraryTree';
import { assertSafeR2ObjectKey, buildR2PublicUrl, deleteR2Objects, getR2Basename, getR2Config, headR2Object } from '../../../../lib/media/r2';

type TrashAction = 'trash' | 'restore' | 'purge' | 'purge_expired';

export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    let action: TrashAction;
    let objectKeys: string[] = [];
    let allowReferenced = false;
    try {
        const body = await request.json();
        if (!['trash', 'restore', 'purge', 'purge_expired'].includes(body?.action)) {
            throw new Error('Choose a valid Trash action.');
        }
        action = body.action;
        allowReferenced = Boolean(body?.allowReferenced);
        if (action !== 'purge_expired') {
            if (!Array.isArray(body?.objectKeys) || !body.objectKeys.length || body.objectKeys.length > 100) {
                throw new Error('Select up to 100 files.');
            }
            objectKeys = [...new Set<string>(body.objectKeys.map((key: unknown) => {
                if (typeof key !== 'string' || key.endsWith('/')) throw new Error('Invalid file key.');
                return assertSafeR2ObjectKey(key);
            }))];
        }
    } catch (error) {
        return jsonResponse({ error: (error as Error).message || 'Invalid Trash request.' }, 400);
    }

    const config = getR2Config();
    const { supabase, user } = authorization;

    try {
        if (action === 'purge_expired') {
            const cutoff = new Date(Date.now() - TRASH_TTL_MS).toISOString();
            const { data: expired, error } = await supabase
                .from('media_assets')
                .select('id,object_key,public_url,media_variants(object_key,public_url)')
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', config.bucket)
                .not('deleted_at', 'is', null)
                .lte('deleted_at', cutoff)
                .limit(100);
            if (error) {
                if (isMissingTrashColumnError(error)) {
                    return jsonResponse({ error: 'Trash migration has not been applied in Supabase yet.', setupRequired: true }, 503);
                }
                throw error;
            }
            let purged = 0;
            const failures: string[] = [];
            for (const asset of expired || []) {
                try {
                    const usage = await readMediaAssetUsage(supabase, asset);
                    if (usage.total > 0) {
                        failures.push(asset.object_key);
                        continue;
                    }
                } catch {
                    failures.push(asset.object_key);
                    continue;
                }
                const keys = [asset.object_key, ...((asset.media_variants || []).map((v: { object_key: string }) => v.object_key))];
                const result = await deleteR2Objects(keys);
                if (result.errors.length) {
                    failures.push(asset.object_key);
                    continue;
                }
                const { error: delError } = await supabase.from('media_assets').delete().eq('id', asset.id);
                if (delError) failures.push(asset.object_key);
                else purged += 1;
            }
            invalidateLibraryIndex(true);
            invalidateLibraryTreeCache();
            return jsonResponse({ action, purged, failures });
        }

        const results: any[] = [];
        for (let offset = 0; offset < objectKeys.length; offset += 4) {
            results.push(...await Promise.all(objectKeys.slice(offset, offset + 4).map(async (objectKey) => {
                try {
                    const { data: existing, error: lookupError } = await supabase
                        .from('media_assets')
                        .select('id,object_key,public_url,deleted_at,media_variants(object_key,public_url)')
                        .eq('storage_provider', 'cloudflare_r2')
                        .eq('storage_bucket', config.bucket)
                        .eq('object_key', objectKey)
                        .maybeSingle();
                    if (lookupError) {
                        if (isMissingTrashColumnError(lookupError)) throw lookupError;
                        throw lookupError;
                    }

                    if (action === 'trash') {
                        if (!allowReferenced) {
                            const usage = await readMediaAssetUsage(supabase, existing || {
                                object_key: objectKey,
                                public_url: buildR2PublicUrl(config, objectKey),
                            });
                            if (usage.total > 0) {
                                const sources = Array.isArray(usage.sources) ? usage.sources : [];
                                const summary = sources.map((s: any) => `${s.area} (${s.count})`).join(', ');
                                return {
                                    objectKey,
                                    error: `Used in ${usage.total} ${Number(usage.total) === 1 ? 'place' : 'places'}${summary ? `: ${summary}` : ''}. Update those pages first or confirm moving to Trash.`,
                                    reason: 'referenced',
                                    referenceCount: Number(usage.total),
                                    sources,
                                };
                            }
                        }
                        if (!existing) {
                            const { object } = await headR2Object(objectKey);
                            const { error: insertError } = await supabase.from('media_assets').upsert({
                                storage_provider: 'cloudflare_r2',
                                storage_bucket: config.bucket,
                                object_key: objectKey,
                                folder_path: objectKey.includes('/') ? objectKey.split('/').slice(0, -1).join('/') : '',
                                public_url: buildR2PublicUrl(config, objectKey),
                                original_filename: getR2Basename(objectKey),
                                mime_type: object.ContentType || 'application/octet-stream',
                                file_size: Number(object.ContentLength || 0),
                                etag: object.ETag?.replace(/^"|"$/g, '') || null,
                                created_by: user.id,
                                deleted_at: new Date().toISOString(),
                                deleted_by: user.id,
                            }, { onConflict: 'storage_provider,storage_bucket,object_key', ignoreDuplicates: true });
                            if (insertError) throw insertError;
                        } else {
                            const { error: updateError } = await supabase
                                .from('media_assets')
                                .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
                                .eq('id', existing.id);
                            if (updateError) throw updateError;
                        }
                        return { objectKey, trashed: true };
                    }

                    if (action === 'restore') {
                        if (!existing) return { objectKey, error: 'File record not found.' };
                        const { error: restoreError } = await supabase
                            .from('media_assets')
                            .update({ deleted_at: null, deleted_by: null })
                            .eq('id', existing.id);
                        if (restoreError) throw restoreError;
                        return { objectKey, restored: true };
                    }

                    // action === 'purge' (permanent delete — only allowed on already-trashed items)
                    if (!existing || !existing.deleted_at) {
                        return { objectKey, error: 'Move this file to Trash before deleting permanently.' };
                    }
                    const usage = await readMediaAssetUsage(supabase, existing);
                    if (usage.total > 0) {
                        return { objectKey, error: 'This file is still in use.', reason: 'referenced', referenceCount: usage.total, sources: usage.sources };
                    }
                    const keys = [existing.object_key, ...((existing.media_variants || []).map((v: { object_key: string }) => v.object_key))];
                    const storageResult = await deleteR2Objects(keys);
                    if (storageResult.errors.length) {
                        return { objectKey, error: 'Cloudflare could not delete every stored object.' };
                    }
                    const { error: deleteError } = await supabase.from('media_assets').delete().eq('id', existing.id);
                    if (deleteError) throw deleteError;
                    return { objectKey, purged: true };
                } catch (error) {
                    if (isMissingTrashColumnError(error)) throw error;
                    return { objectKey, error: (error as Error).message || 'Could not update Trash.' };
                }
            })));
        }

        invalidateLibraryIndex(action === 'purge');
        invalidateLibraryTreeCache();
        return jsonResponse({ action, results });
    } catch (error) {
        if (isMissingTrashColumnError(error)) {
            return jsonResponse({
                error: 'Trash needs the 20261227162000_media_library_trash.sql migration in Supabase before soft delete is active.',
                setupRequired: true,
            }, 503);
        }
        console.error('Could not update Media Library Trash:', error);
        return jsonResponse({ error: (error as Error).message || 'Could not update Trash.' }, 500);
    }
};
