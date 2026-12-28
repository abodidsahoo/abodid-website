import type { SupabaseClient } from '@supabase/supabase-js';
import { MEDIA_CATALOGUE_COLUMNS, libraryFolder, mergeLibraryFiles } from './libraryCatalogue';
import { readLibraryFolder } from './libraryFolders';
import { getR2Config } from './r2';

/** Resolve generated files to their source only when picking media for reuse.
 * The storage browser must retain physical keys for downloads and transfers.
 */
export async function readLibraryPickerFolder(supabase: SupabaseClient, folder: string) {
    const listing = await readLibraryFolder(supabase, folder);
    const config = getR2Config();
    const variantKeys = listing.files
        .filter((file) => !file.catalogued && /^(?:photos\/)?variants\//.test(file.objectKey))
        .map((file) => file.objectKey);
    const sources = new Map<string, (typeof listing.files)[number]>();

    for (let offset = 0; offset < variantKeys.length; offset += 100) {
        const { data, error } = await supabase.from('media_variants')
            .select(`object_key,media_assets!inner(${MEDIA_CATALOGUE_COLUMNS})`)
            .eq('media_assets.storage_provider', 'cloudflare_r2')
            .eq('media_assets.storage_bucket', config.bucket)
            .in('object_key', variantKeys.slice(offset, offset + 100));
        if (error) throw error;
        for (const row of data || []) {
            const asset = row.media_assets as any;
            if (!asset || asset.deleted_at) continue;
            const source = mergeLibraryFiles([{
                objectKey: asset.object_key, fileSize: asset.file_size,
                etag: asset.etag, lastModified: asset.updated_at,
            }], [asset], libraryFolder(asset), config).files[0];
            if (source) sources.set(row.object_key, source);
        }
    }

    const files = new Map<string, (typeof listing.files)[number]>();
    for (const file of listing.files) {
        const selection = sources.get(file.objectKey) || file;
        files.set(selection.objectKey, selection);
    }
    return { ...listing, files: [...files.values()] };
}
