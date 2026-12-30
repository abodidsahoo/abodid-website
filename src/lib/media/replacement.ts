import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CATALOGUE_CACHE_TAGS } from '../catalogueCache';
import { PHOTOGRAPHY_INDEX_CACHE_TAG } from '../photography/cache';

type Variant = { variant_key: string; object_key: string; public_url: string };
export type ReplacementAsset = {
    id?: string;
    public_url: string;
    object_key?: string;
    original_filename?: string;
    mime_type?: string;
    width?: number | null;
    height?: number | null;
    file_size?: number;
    processing_status?: string;
    media_variants?: Variant[];
};

type Placement = {
    table: string;
    area: string;
    label?: string;
    fields: string[];
    key?: string;
    filter?: [string, string];
    optional?: boolean;
    version?: string;
    cache?: string[];
};

const { home, work, research, lab, blog } = CATALOGUE_CACHE_TAGS;
// Backups and sent/published external records are historical snapshots.
const placements: Placement[] = [
    { table: 'photography', area: 'Photography', label: 'title', fields: ['cover_image', 'gallery_images', 'content'], cache: [PHOTOGRAPHY_INDEX_CACHE_TAG] },
    { table: 'portfolio_projects', area: 'Projects', label: 'title', fields: ['content', 'published_content'], version: 'lock_version', cache: [home, work] },
    { table: 'blog', area: 'Blog', label: 'title', fields: ['cover_image', 'blocks', 'content'], cache: [home, blog] },
    { table: 'research', area: 'Research', label: 'title', fields: ['cover_image', 'gallery_images', 'blocks', 'content'], cache: [home, research] },
    { table: 'lab_catalogue_entries', area: 'Lab', label: 'entry_key', fields: ['thumbnail_url'], cache: [home, lab] },
    { table: 'lab_catalogue_entries', area: 'Lab About', label: 'entry_key', fields: ['blocks'], optional: true, cache: [lab] },
    { table: 'lab_about_drafts', area: 'Lab About draft', key: 'project_id', fields: ['document'], version: 'lock_version', optional: true },
    { table: 'blog_project_drafts', area: 'Blog draft', key: 'project_id', fields: ['document'], version: 'lock_version', optional: true },
    { table: 'research_project_drafts', area: 'Research draft', key: 'project_id', fields: ['document'], version: 'lock_version', optional: true },
    { table: 'photo_stories', area: 'Photo Stories', label: 'genre', fields: ['photo_url', 'story_markdown', 'sample_story_markdown'] },
    { table: 'moodboard_items', area: 'Moodboard', label: 'title', fields: ['image_url', 'storage_path'] },
    { table: 'newsletters', area: 'Newsletter draft', label: 'subject', fields: ['blocks', 'settings'], filter: ['status', 'draft'], version: 'updated_at' },
    { table: 'social_posts', area: 'Social draft', label: 'platform', fields: ['media_ids', 'media_order'], filter: ['status', 'draft'], version: 'updated_at' },
    { table: 'featured_projects', area: 'Featured Projects', label: 'title', fields: ['image_url'], cache: [home, work] },
    { table: 'films', area: 'Films', label: 'title', fields: ['thumbnail_url'] },
    { table: 'media_mentions', area: 'Press', label: 'title', fields: ['image_url'], cache: [home] },
    { table: 'page_metadata', area: 'SEO', label: 'page_path', fields: ['og_image_url'] },
    { table: 'hub_resources', area: 'Resources', label: 'title', fields: ['thumbnail_url', 'url'] },
    { table: 'xr_showcase_items', area: 'XR Showcase', label: 'title', fields: ['manual_image_url', 'preview_image_url'] },
    { table: 'brands', area: 'Brands', label: 'name', fields: ['logo_url'], cache: [home] },
];

const encodedKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');
const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const referenceFields = new Set([
    'url', 'src', 'href', 'publicUrl', 'originalUrl', 'imageUrl', 'thumbnailUrl', 'coverImage', 'coverUrl',
    'objectKey', 'storagePath', 'storage_path', 'public_url', 'object_key', 'assetId', 'mediaAssetId', 'mediaId',
    'image', 'images', 'galleryImages', 'gallery_images', 'cover_image', 'photo_url', 'image_url',
    'poster', 'posterUrl', 'previewUrl', 'socialImageUrl', 'backgroundImage', 'backgroundImageUrl',
]);

export function createReferenceReplacer(source: ReplacementAsset, target: ReplacementAsset, sourceUrl = source.public_url) {
    const aliases = new Map<string, string>();
    const urls = new Map<string, string>();
    const variants = new Map((target.media_variants || []).map((variant) => [variant.variant_key, variant]));
    function add(before: ReplacementAsset | Variant, after: ReplacementAsset | Variant) {
        if (before.public_url && after.public_url) {
            urls.set(before.public_url, after.public_url);
            aliases.set(before.public_url, after.public_url);
        }
        if (before.object_key && after.object_key) {
            aliases.set(before.object_key, after.object_key);
            aliases.set(encodedKey(before.object_key), encodedKey(after.object_key));
        }
    }
    add(source, target);
    if (!aliases.has(sourceUrl)) {
        aliases.set(sourceUrl, target.public_url);
        urls.set(sourceUrl, target.public_url);
    }
    for (const variant of source.media_variants || []) add(variant, variants.get(variant.variant_key) || target);
    if (source.id && target.id) aliases.set(source.id, target.id);
    const pattern = new RegExp(
        `(^|[\\s"'(=<>])(${[...urls.keys()].sort((a, b) => b.length - a.length).map(escapePattern).join('|')})(?=$|[\\s"')<>\\]?#,])`,
        'g',
    );
    const updateText = (value: string) => value.replace(pattern, (_match, prefix, url) => prefix + urls.get(url));
    const variantMap = Object.fromEntries((target.media_variants || []).map((variant) => [variant.variant_key, {
        key: variant.variant_key, url: variant.public_url, objectKey: variant.object_key,
    }]));

    const rewrite = (value: unknown, allowExact = true): unknown => {
        if (typeof value === 'string') return (allowExact && aliases.get(value)) || (allowExact ? updateText(value) : value);
        if (Array.isArray(value)) return value.map((item) => rewrite(item, allowExact));
        if (!value || typeof value !== 'object') return value;

        const original = value as Record<string, unknown>;
        const matchesMedia = Object.entries(original).some(([key, item]) =>
            (referenceFields.has(key) || key === 'id') && typeof item === 'string' && aliases.has(item));
        const result = Object.fromEntries(Object.entries(original).map(([key, item]) => [
            key,
            typeof item === 'string' && ['html', 'markdown', 'content', 'text'].includes(key)
                ? updateText(item)
                : rewrite(item, referenceFields.has(key) || (matchesMedia && key === 'id')),
        ]));
        if (!matchesMedia) return result;

        const metadata = {
            originalFilename: target.original_filename,
            mimeType: target.mime_type,
            width: target.width ?? null,
            height: target.height ?? null,
            fileSize: target.file_size,
            variants: variantMap,
            processingStatus: target.processing_status,
            processingError: null,
            is_vertical: Boolean(target.width && target.height && target.height > target.width),
        };
        for (const [key, item] of Object.entries(metadata)) {
            if (key in original) result[key] = item ?? null;
        }
        return result;
    };
    return rewrite;
}

type Row = Record<string, unknown>;
type Change = {
    placement: Placement;
    id: string;
    label: string;
    version: unknown;
    before: Row;
    after: Row;
};

const equal = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

export async function planImageReplacement(db: SupabaseClient, source: ReplacementAsset, target: ReplacementAsset, sourceUrl: string) {
    const rewrite = createReferenceReplacer(source, target, sourceUrl);
    const groups = await Promise.all(placements.map(async (placement) => {
        const { table, key = 'id', fields, filter, version, optional, label } = placement;
        if (table === 'social_posts' && !source.id) return [];
        const changes: Change[] = [];
        const columns = [...new Set([key, label, version, ...fields].filter(Boolean))].join(',');
        const batchSize = 200;
        for (let offset = 0; ; offset += batchSize) {
            let query = db.from(table).select(columns).order(key).range(offset, offset + batchSize - 1);
            if (filter) query = query.eq(...filter);
            const { data, error } = await query;
            if (error) {
                if (optional && ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code)) return [];
                throw new Error(`Could not check ${placement.area} for image references.`, { cause: error });
            }
            for (const row of (data || []) as unknown as Row[]) {
                const before: Row = {};
                const after: Row = {};
                for (const field of fields) {
                    const next = rewrite(row[field]);
                    if (equal(next, row[field])) continue;
                    before[field] = row[field];
                    after[field] = next;
                }
                if (Object.keys(after).length) changes.push({
                    placement, id: String(row[key]), label: String(row[label || key] || row[key]),
                    version: version ? row[version] : undefined, before, after,
                });
            }
            if ((data?.length || 0) < batchSize) break;
        }
        return changes;
    }));
    const changes = groups.flat();
    const revision = createHash('sha256').update(JSON.stringify({ sourceUrl, target: target.id, changes })).digest('hex');
    const uses = changes.map(({ placement, id, label, after }) => ({
        key: `${placement.area}:${id}`, area: placement.area, label,
        fields: Object.keys(after).map((field) => field.replaceAll('_', ' ')),
    }));
    return { changes, revision, uses };
}

export async function commitImageReplacement(db: SupabaseClient, targetId: string, changes: Change[]) {
    const writes = changes.map(({ placement, id, version, before, after }) => ({
        table: placement.table,
        id,
        before: {
            ...before,
            ...(placement.version ? { [placement.version]: version } : {}),
            ...(placement.filter ? { [placement.filter[0]]: placement.filter[1] } : {}),
        },
        after: {
            ...after,
            ...(placement.version === 'lock_version' ? { lock_version: Number(version) + 1 } : {}),
        },
    }));
    const { data, error } = await db.rpc('commit_media_replacement', { p_target_id: targetId, p_changes: writes });
    if (error) throw error;
    if (data !== changes.length) throw new Error('The replacement returned an unexpected update count.');
    return [...new Set(changes.flatMap(({ placement }) => placement.cache || []))];
}
