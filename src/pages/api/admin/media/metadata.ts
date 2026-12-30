import { invalidateLibraryIndex } from '../../../../lib/media/libraryIndex';
export const prerender = false;
import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { assertSafeR2ObjectKey, buildR2PublicUrl, getR2Config, getR2Basename, headR2Object } from '../../../../lib/media/r2';
import { photoDetails } from '../../../../lib/media/photoCaption';

export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;
    let key: string, name: string | undefined, altText: string | undefined;
    let imageDetails: ReturnType<typeof photoDetails> | undefined;
    try {
        const body = await request.json();
        if (typeof body.objectKey !== 'string' || body.objectKey.endsWith('/')) throw new Error();
        key = assertSafeR2ObjectKey(body.objectKey);
        if (body.name !== undefined) {
            if (typeof body.name !== 'string') throw new Error();
            name = body.name.trim();
            if (!name || name.length > 255 || /[\\/\x00-\x1f\x7f]/.test(name) || /^\.+$/.test(name)) throw new Error();
        }
        if (body.altText !== undefined) {
            if (typeof body.altText !== 'string' || body.altText.length > 2000) throw new Error();
            altText = body.altText;
        }
        if (body.photoDetails !== undefined) {
            const { imageTitle, imageMedium, captureYear } = body.photoDetails || {};
            if (typeof imageTitle !== 'string' || imageTitle.length > 240
                || typeof imageMedium !== 'string' || imageMedium.length > 120
                || typeof captureYear !== 'string' || (captureYear !== '' && !/^[1-9][0-9]{3}$/.test(captureYear))) {
                return jsonResponse({ error: 'Enter a four-digit capture year or leave it blank. Image titles can be up to 240 characters and mediums up to 120.' }, 400);
            }
            imageDetails = photoDetails({ imageTitle, imageMedium, captureYear });
        }
        if (name === undefined && altText === undefined && imageDetails === undefined) throw new Error();
    } catch {
        return jsonResponse({ error: 'Enter a valid filename (up to 255 characters) or image description (up to 2,000 characters).' }, 400);
    }
    try {
        const config = getR2Config();
        const { object } = await headR2Object(key);
        if ((altText !== undefined || imageDetails !== undefined) && !object.ContentType?.startsWith('image/')) return jsonResponse({ error: 'Image details are available for image files.' }, 400);
        const { error: registerError } = await authorization.supabase.from('media_assets').upsert({
            storage_provider: 'cloudflare_r2', storage_bucket: config.bucket, object_key: key,
            folder_path: key.split('/').slice(0, -1).join('/'), public_url: buildR2PublicUrl(config, key),
            original_filename: getR2Basename(key), mime_type: object.ContentType || 'application/octet-stream',
            file_size: Number(object.ContentLength || 0), created_by: authorization.user.id,
        }, { onConflict: 'storage_provider,storage_bucket,object_key', ignoreDuplicates: true });
        if (registerError) throw registerError;
        const assetKey = { storage_provider: 'cloudflare_r2', storage_bucket: config.bucket, object_key: key };
        let metadata;
        if (imageDetails) {
            const { data, error } = await authorization.supabase.from('media_assets').select('metadata').match(assetKey).single();
            if (error) throw error;
            metadata = data.metadata;
        }
        let update = authorization.supabase.from('media_assets')
            .update({
                ...(name === undefined ? {} : { library_filename: name }),
                ...(imageDetails ? { metadata: { ...metadata, photoDetails: imageDetails } } : {}),
                ...(altText === undefined ? {} : {
                    alt_text: altText,
                    alt_text_source: altText.trim() ? 'manual' : 'empty',
                    alt_text_status: 'idle',
                    alt_text_error: null,
                }),
            }).match(assetKey);
        // Preserve metadata written by another editor between the read and update.
        if (imageDetails) update = update.eq('metadata', JSON.stringify(metadata));
        const { data, error } = await update
            .select('object_key,original_filename,library_filename,alt_text,alt_text_source,alt_text_status,alt_text_error,alt_text_suggestion,metadata').maybeSingle();
        if (error) throw error;
        if (!data) return jsonResponse({ error: 'File details changed while you were editing. Refresh the file and retry.' }, 409);
        return jsonResponse({
            objectKey: key,
            name: data.library_filename || data.original_filename,
            altText: data.alt_text,
            altTextSource: data.alt_text_source || (data.alt_text ? 'manual' : 'empty'),
            altTextStatus: data.alt_text_status || 'idle',
            altTextError: data.alt_text_error || null,
            altTextSuggestion: data.alt_text_suggestion || '',
            ...photoDetails(data.metadata?.photoDetails),
        });
    } catch (error) {
        console.error('Could not update media details:', error);
        return jsonResponse({ error: 'Could not save the file details. Your changes have been kept so you can retry.' }, 500);
    } finally {
        invalidateLibraryIndex(false);
    }
};
