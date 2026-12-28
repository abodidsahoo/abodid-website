import type { SupabaseClient } from '@supabase/supabase-js';
import { getR2Config, listAllR2Files, normalizeR2FolderPath } from './r2';
import { MEDIA_CATALOGUE_COLUMNS, mergeLibraryFiles } from './libraryCatalogue';
import { filterLibraryFiles } from './libraryView';
import { createLibraryCache } from './libraryCache';

const snapshots = createLibraryCache<Awaited<ReturnType<typeof listAllR2Files>>>(300_000, 4);
// Match the 5-minute R2 snapshot TTL so normal browsing doesn't repeatedly
// pull the entire media_assets table from Supabase on the free plan.
const indexes = createLibraryCache<Awaited<ReturnType<typeof buildLibraryIndex>>>(300_000, 4);
const invalidationListeners = new Set<(storageChanged: boolean) => void>();

export function onLibraryInvalidate(listener: (storageChanged: boolean) => void) {
    invalidationListeners.add(listener);
    return () => invalidationListeners.delete(listener);
}

export function invalidateLibraryIndex(storageChanged = true) {
    indexes.clear();
    if (storageChanged) snapshots.clear();
    for (const listener of invalidationListeners) listener(storageChanged);
}

export async function readLibrarySnapshot() {
    const config = getR2Config();
    return snapshots.read(`${config.endpoint}/${config.bucket}`, listAllR2Files);
}

/**
 * Only verifies relocated rows that aren't already in the current R2 prefix listing.
 * Reuses the 5-minute R2 snapshot (zero extra Supabase reads) and fails open if truncated.
 */
export async function readExistingR2KeysIfNeeded(physicalKeys: Set<string>, assets: any[]) {
    const hasUnverifiedRelocated = assets.some(
        (asset) => asset?.library_folder_path != null && !asset.deleted_at && !physicalKeys.has(asset.object_key),
    );
    if (!hasUnverifiedRelocated) return undefined;
    const snapshot = await readLibrarySnapshot();
    if (snapshot.truncated) return undefined;
    return new Set(snapshot.files.map((file) => file.objectKey));
}

async function buildLibraryIndex(supabase: SupabaseClient) {
    const config = getR2Config();
    const cacheKey = `${config.endpoint}/${config.bucket}`;
    // Storage, catalogue and folder visibility are independent network reads.
    const [snapshot, assets, hidden] = await Promise.all([
        snapshots.read(cacheKey, listAllR2Files),
        readCatalogue(supabase, config.bucket),
        readHiddenFolders(supabase, config.bucket),
    ]);
    const trashedKeys = new Set(assets.filter((asset) => asset.deleted_at).map((asset) => asset.object_key));
    const keys = new Set(snapshot.files.map((file) => file.objectKey));
    const merged = mergeLibraryFiles(snapshot.files, assets.filter((asset) => keys.has(asset.object_key)), '', config, '', { recursive: true, limit: 25_000 });
    return {
        files: merged.files.filter((file) => !trashedKeys.has(file.objectKey) && !hidden.some((path) => file.folderPath === path || file.folderPath.startsWith(`${path}/`))),
        folders: snapshot.roots.filter((path) => !hidden.includes(path)).map((path) => ({ name: path, path })),
        truncated: snapshot.truncated || merged.truncated,
    };
}

async function readCatalogue(supabase: SupabaseClient, bucket: string) {
    const assets: any[] = [];
    for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('media_assets').select(MEDIA_CATALOGUE_COLUMNS)
            .eq('storage_provider', 'cloudflare_r2').eq('storage_bucket', bucket).order('object_key').range(offset, offset + 999);
        if (error) throw error;
        assets.push(...data || []);
        if ((data || []).length < 1000) break;
    }
    return assets;
}

async function readHiddenFolders(supabase: SupabaseClient, bucket: string) {
    const hidden: string[] = [];
    for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('media_library_hidden_folders').select('folder_path').eq('storage_bucket', bucket).order('folder_path').range(offset, offset + 999);
        if (error) throw error;
        hidden.push(...(data || []).map((row) => row.folder_path));
        if ((data || []).length < 1000) break;
    }
    return hidden;
}

/** Call only after admin authorization; this cache is never a public HTTP cache. */
export async function readAllLibraryFiles(supabase: SupabaseClient, params: URLSearchParams) {
    const config = getR2Config();
    if (params.get('refresh')) invalidateLibraryIndex(params.get('refresh') !== 'catalogue');
    const folder = normalizeR2FolderPath(params.get('folder') || '');
    const index = await indexes.read(`${config.endpoint}/${config.bucket}`, () => buildLibraryIndex(supabase));
    const scoped = folder
        ? index.files.filter((file) => file.folderPath === folder || file.folderPath.startsWith(`${folder}/`))
        : index.files;
    const sorted = filterLibraryFiles(scoped, { type: params.get('type') || 'all', sort: params.get('sort') || 'date-desc', query: params.get('q') || '' });
    const page = Math.max(0, Math.floor(Number(params.get('page')) || 0));
    const pageSize = 120;
    return { folderPath: folder, files: sorted.slice(page * pageSize, (page + 1) * pageSize), totalCount: sorted.length,
        folders: folder ? [] : index.folders,
        hasMore: (page + 1) * pageSize < sorted.length, page,
        truncated: index.truncated };
}

/**
 * Lightweight cached search snapshot (reuses the 5-min buildLibraryIndex cache —
 * zero extra R2 or Supabase calls) so browser typing runs fuzzy matching at 0ms.
 */
export async function readLibrarySearchIndex(supabase: SupabaseClient, force = false) {
    const config = getR2Config();
    if (force) invalidateLibraryIndex(true);
    const index = await indexes.read(`${config.endpoint}/${config.bucket}`, () => buildLibraryIndex(supabase));
    const files = index.files.map((file) => ({
        id: file.id,
        objectKey: file.objectKey,
        folderPath: file.folderPath,
        name: file.name,
        publicUrl: file.publicUrl,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
        width: file.width,
        height: file.height,
        altText: file.altText,
        altTextSource: file.altTextSource,
        altTextStatus: file.altTextStatus,
        altTextModel: file.altTextModel,
        altTextGeneratedAt: file.altTextGeneratedAt,
        altTextError: file.altTextError,
        altTextSuggestion: file.altTextSuggestion,
        altTextSuggestionModel: file.altTextSuggestionModel,
        altTextSuggestionAt: file.altTextSuggestionAt,
        createdAt: file.createdAt,
        updatedAt: file.updatedAt,
        catalogued: file.catalogued,
        ...(file.variants && Object.keys(file.variants).length ? {
            variants: Object.fromEntries(
                Object.entries(file.variants).map(([key, v]: [string, any]) => [key, { url: v.url, width: v.width, height: v.height }]),
            ),
        } : {}),
    }));
    return {
        files,
        folders: index.folders,
        totalCount: files.length,
        truncated: index.truncated,
        generatedAt: new Date().toISOString(),
    };
}
