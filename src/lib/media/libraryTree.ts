import type { SupabaseClient } from '@supabase/supabase-js';
import { getR2Basename, getR2Config } from './r2';
import { createLibraryCache } from './libraryCache';
import { onLibraryInvalidate, readLibrarySnapshot } from './libraryIndex';

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_TTL_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type FolderTreeNode = {
    path: string;
    name: string;
    parent: string;
    childFolderCount: number;
    directFileCount: number;
    totalFileCount: number;
    lazyChildren?: boolean;
};

type SnapshotFile = { objectKey: string; fileSize: number; etag: string | null; lastModified: string | null };
type OverrideRow = { object_key: string; library_folder_path: string | null };

const treeCache = createLibraryCache<Awaited<ReturnType<typeof buildFolderTree>>>(300_000, 4);

export function invalidateLibraryTreeCache() {
    treeCache.clear();
}

onLibraryInvalidate(() => treeCache.clear());

export const isMissingTrashColumnError = (error: any) => {
    const code = String(error?.code || '');
    const msg = String(error?.message || '');
    return code === '42703' || /deleted_at|deleted_by/i.test(msg);
};

export const ancestorsOfPath = (folderPath: string) => {
    if (!folderPath) return [];
    const parts = folderPath.split('/').filter(Boolean);
    return parts.map((_, index) => parts.slice(0, index + 1).join('/'));
};

export const isHiddenPath = (folderPath: string, hidden: Set<string>) => {
    if (!folderPath || !hidden.size) return false;
    return ancestorsOfPath(folderPath).some((ancestor) => hidden.has(ancestor));
};

/**
 * Pure tree builder: derives every folder node, exact child-folder count,
 * and direct/total file counts from the R2 snapshot plus lightweight DB overrides.
 */
export function buildFolderTreeNodes(
    files: SnapshotFile[],
    roots: string[],
    relocatedOverrides: OverrideRow[],
    hiddenPaths: string[],
    trashedKeys: Set<string> = new Set(),
    requireSnapshotKey = false,
    skippedFolders: string[] = [],
) {
    const hidden = new Set(hiddenPaths.filter(Boolean));
    const overrideMap = new Map(relocatedOverrides.map((row) => [row.object_key, row.library_folder_path]));
    const folderSet = new Set<string>();
    const directCounts = new Map<string, number>();

    const registerFolder = (folderPath: string) => {
        if (!folderPath || isHiddenPath(folderPath, hidden)) return;
        for (const ancestor of ancestorsOfPath(folderPath)) {
            if (!isHiddenPath(ancestor, hidden)) folderSet.add(ancestor);
        }
    };

    for (const root of roots) registerFolder(root);
    const lazyFolderSet = new Set<string>();
    for (const skipped of skippedFolders) {
        if (!skipped || isHiddenPath(skipped, hidden)) continue;
        registerFolder(skipped);
        lazyFolderSet.add(skipped);
    }

    let rootFileCount = 0;
    let totalFiles = 0;

    for (const file of files) {
        if (trashedKeys.has(file.objectKey)) continue;
        const physicalFolder = file.objectKey.includes('/')
            ? file.objectKey.split('/').slice(0, -1).join('/')
            : '';
        const override = overrideMap.get(file.objectKey);
        const location = override !== undefined && override !== null ? override : physicalFolder;
        if (location && isHiddenPath(location, hidden)) continue;

        totalFiles += 1;
        if (!location) {
            rootFileCount += 1;
            continue;
        }
        registerFolder(location);
        directCounts.set(location, (directCounts.get(location) || 0) + 1);
    }

    // Ensure virtual destination folders exist even if all files inside are tracked by overrides,
    // except when we have a complete R2 snapshot (so deleted-from-R2 files never create ghost folders).
    if (!requireSnapshotKey) {
        for (const row of relocatedOverrides) {
            if (trashedKeys.has(row.object_key)) continue;
            if (row.library_folder_path) registerFolder(row.library_folder_path);
        }
    }

    const childMap = new Map<string, string[]>();
    const totalCounts = new Map<string, number>();

    for (const folderPath of folderSet) {
        const parent = folderPath.includes('/') ? folderPath.split('/').slice(0, -1).join('/') : '';
        if (!childMap.has(parent)) childMap.set(parent, []);
        childMap.get(parent)!.push(folderPath);
        const direct = directCounts.get(folderPath) || 0;
        if (direct > 0) {
            for (const ancestor of ancestorsOfPath(folderPath)) {
                totalCounts.set(ancestor, (totalCounts.get(ancestor) || 0) + direct);
            }
        }
    }

    const nodes: FolderTreeNode[] = [...folderSet]
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((folderPath) => {
            const parent = folderPath.includes('/') ? folderPath.split('/').slice(0, -1).join('/') : '';
            const lazyChildren = lazyFolderSet.has(folderPath);
            return {
                path: folderPath,
                name: getR2Basename(folderPath),
                parent,
                childFolderCount: (childMap.get(folderPath) || []).length,
                directFileCount: directCounts.get(folderPath) || 0,
                totalFileCount: totalCounts.get(folderPath) || 0,
                ...(lazyChildren ? { lazyChildren: true } : {}),
            };
        });

    const rootFolders = nodes
        .filter((node) => node.parent === '')
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    return { nodes, rootFolders, rootFileCount, totalFiles };
}

async function readRelocatedOverrides(supabase: SupabaseClient, bucket: string) {
    const rows: OverrideRow[] = [];
    for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
            .from('media_assets')
            .select('object_key,library_folder_path')
            .eq('storage_provider', 'cloudflare_r2')
            .eq('storage_bucket', bucket)
            .not('library_folder_path', 'is', null)
            .order('object_key')
            .range(offset, offset + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if ((data || []).length < 1000) break;
    }
    return rows;
}

async function readTrashedKeys(supabase: SupabaseClient, bucket: string) {
    const keys = new Set<string>();
    try {
        for (let offset = 0; ; offset += 1000) {
            const { data, error } = await supabase
                .from('media_assets')
                .select('object_key')
                .eq('storage_provider', 'cloudflare_r2')
                .eq('storage_bucket', bucket)
                .not('deleted_at', 'is', null)
                .order('object_key')
                .range(offset, offset + 999);
            if (error) {
                if (isMissingTrashColumnError(error)) return { keys, trashReady: false };
                throw error;
            }
            for (const row of data || []) keys.add(row.object_key);
            if ((data || []).length < 1000) break;
        }
        return { keys, trashReady: true };
    } catch (error) {
        if (isMissingTrashColumnError(error)) return { keys, trashReady: false };
        throw error;
    }
}

async function readHiddenPaths(supabase: SupabaseClient, bucket: string) {
    const hidden: string[] = [];
    for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
            .from('media_library_hidden_folders')
            .select('folder_path')
            .eq('storage_bucket', bucket)
            .order('folder_path')
            .range(offset, offset + 999);
        if (error) throw error;
        hidden.push(...(data || []).map((row) => row.folder_path));
        if ((data || []).length < 1000) break;
    }
    return hidden;
}

async function buildFolderTree(supabase: SupabaseClient) {
    const config = getR2Config();
    // Low-egress design: reuse the 5-min R2 snapshot and query only the tiny subset
    // of relocated/trashed/hidden override rows from Supabase instead of all 5,000+ assets.
    const [snapshot, relocated, hidden, trashed] = await Promise.all([
        readLibrarySnapshot(),
        readRelocatedOverrides(supabase, config.bucket),
        readHiddenPaths(supabase, config.bucket),
        readTrashedKeys(supabase, config.bucket),
    ]);
    const tree = buildFolderTreeNodes(snapshot.files, snapshot.roots, relocated, hidden, trashed.keys, !snapshot.truncated, (snapshot as any).skippedFolders || []);
    return {
        ...tree,
        trashCount: trashed.keys.size,
        trashReady: trashed.trashReady,
        truncated: snapshot.truncated,
        generatedAt: new Date().toISOString(),
    };
}

export async function readLibraryFolderTree(supabase: SupabaseClient, force = false) {
    const config = getR2Config();
    if (force) treeCache.clear();
    return treeCache.read(`${config.endpoint}/${config.bucket}`, () => buildFolderTree(supabase));
}

export async function readLibraryTrash(supabase: SupabaseClient) {
    const config = getR2Config();
    const { data, error } = await supabase
        .from('media_assets')
        .select('id,object_key,folder_path,library_folder_path,original_filename,library_filename,mime_type,file_size,width,height,public_url,alt_text,deleted_at,created_at,updated_at,media_variants(variant_key,target_width,actual_width,actual_height,object_key,public_url,file_size,mime_type)')
        .eq('storage_provider', 'cloudflare_r2')
        .eq('storage_bucket', config.bucket)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(500);

    if (error) {
        if (isMissingTrashColumnError(error)) {
            return { files: [], trashReady: false, retentionDays: TRASH_RETENTION_DAYS };
        }
        throw error;
    }

    const now = Date.now();
    const files = (data || []).map((asset: any) => {
        const deletedAt = asset.deleted_at;
        const deletedMs = new Date(deletedAt).getTime();
        const ageDays = Number.isFinite(deletedMs) ? Math.floor(Math.max(0, now - deletedMs) / 86_400_000) : 0;
        const daysLeft = Math.max(0, TRASH_RETENTION_DAYS - ageDays);
        const location = asset.library_folder_path ?? asset.folder_path ?? asset.object_key.split('/').slice(0, -1).join('/');
        return {
            id: asset.id,
            objectKey: asset.object_key,
            folderPath: location,
            name: asset.library_filename || asset.original_filename || getR2Basename(asset.object_key),
            publicUrl: asset.public_url,
            mimeType: asset.mime_type || 'application/octet-stream',
            fileSize: Number(asset.file_size || 0),
            width: asset.width || null,
            height: asset.height || null,
            altText: asset.alt_text || '',
            deletedAt,
            daysLeft,
            expired: daysLeft === 0,
            createdAt: asset.created_at,
            updatedAt: asset.updated_at,
            variants: Object.fromEntries((asset.media_variants || []).map((variant: any) => [String(variant.variant_key), {
                key: variant.variant_key,
                url: variant.public_url,
                width: variant.actual_width,
                height: variant.actual_height,
                targetWidth: variant.target_width,
                fileSize: variant.file_size,
                mimeType: variant.mime_type,
            }])),
        };
    });

    return { files, trashReady: true, retentionDays: TRASH_RETENTION_DAYS };
}
