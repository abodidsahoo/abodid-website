import { supabase } from '../supabaseClient';

type Nullable<T> = T | null;

type SyncResultRow = {
    inserted_count: number;
    total_rows: number;
};

type PhotographyRow = {
    id: string;
    title: string;
    slug: string;
    cover_image: Nullable<string>;
    gallery_images: unknown;
    category: Nullable<string[]>;
    core_storyline: Nullable<string>;
    sort_order: Nullable<number>;
    created_at: Nullable<string>;
};

type PhotoStoryRow = {
    id: string;
    photo_url: string;
    story_markdown: Nullable<string>;
    sample_story_markdown: Nullable<string>;
    is_story_locked: Nullable<boolean>;
    genre: Nullable<string>;
    is_art: Nullable<boolean>;
    is_commercial: Nullable<boolean>;
    updated_at: Nullable<string>;
    created_at: Nullable<string>;
};

type BasePhotoAsset = {
    photoUrl: string;
    projectId: string;
    projectTitle: string;
    projectSlug: string;
    sourceType: 'cover' | 'gallery';
    sortOrder: Nullable<number>;
    projectCreatedAt: Nullable<string>;
};

export type PhotoStoryAsset = BasePhotoAsset & {
    previewUrl: string;
    fullUrl: string;
    storyId: Nullable<string>;
    storyMarkdown: string;
    sampleStoryMarkdown: string;
    effectiveStoryMarkdown: string;
    projectCoreStoryline: string;
    isStoryLocked: boolean;
    genre: Nullable<string>;
    isArt: boolean;
    isCommercial: boolean;
    hasStory: boolean;
    storyUpdatedAt: Nullable<string>;
    storyCreatedAt: Nullable<string>;
};

export type PhotoStoryProject = {
    id: string;
    title: string;
    slug: string;
    coverImage: string;
    coverPreviewUrl: string;
    coverFullUrl: string;
    category: string[];
    coreStoryline: string;
    sortOrder: Nullable<number>;
    createdAt: Nullable<string>;
    assets: PhotoStoryAsset[];
    completedCount: number;
};

const STORY_SELECT =
    'id, photo_url, story_markdown, sample_story_markdown, is_story_locked, genre, is_art, is_commercial, updated_at, created_at';

function normalizePhotoUrl(url: unknown): string {
    return typeof url === 'string' ? url.trim() : '';
}

function splitUrlsByEncodedFilterLength(
    urls: string[],
    maxEncodedLength = 5500,
): string[][] {
    const chunks: string[][] = [];
    let current: string[] = [];
    let currentLen = 0;

    for (const url of urls) {
        // PostgREST receives URL-encoded values for "in.(...)",
        // so chunk by encoded length to avoid 400 URI-too-long errors.
        const encodedLen = encodeURIComponent(url).length + 1; // include comma separator

        if (current.length > 0 && currentLen + encodedLen > maxEncodedLength) {
            chunks.push(current);
            current = [url];
            currentLen = encodedLen;
            continue;
        }

        current.push(url);
        currentLen += encodedLen;
    }

    if (current.length > 0) {
        chunks.push(current);
    }

    return chunks;
}

function getGalleryUrls(rawGallery: unknown): string[] {
    if (!Array.isArray(rawGallery)) return [];

    return rawGallery
        .map((entry: any) => {
            if (typeof entry === 'string') return normalizePhotoUrl(entry);
            if (entry && typeof entry === 'object') {
                return normalizePhotoUrl(entry.url);
            }
            return '';
        })
        .filter(Boolean);
}

async function fetchPhotoStoriesByUrls(photoUrls: string[]): Promise<PhotoStoryRow[]> {
    if (!photoUrls.length) return [];

    const chunks = splitUrlsByEncodedFilterLength(photoUrls);
    const results = await Promise.all(
        chunks.map(async (chunk) => {
            const { data, error } = await supabase
                .from('photo_stories')
                .select(STORY_SELECT)
                .in('photo_url', chunk);

            if (error) throw error;
            return (data || []) as PhotoStoryRow[];
        }),
    );

    return results.flat();
}

type VariantUrls = {
    previewUrl: string;
    fullUrl: string;
};

function deriveVariantWidthUrl(photoUrl: string, targetWidth: '800' | '1600'): string {
    try {
        const parsed = new URL(photoUrl);
        if (parsed.hostname !== 'assets.abodid.com') return photoUrl;
        const nextPath = parsed.pathname.replace(
            /^(\/photos\/variants\/[^/]+)\/(?:800|1600)\//,
            `$1/${targetWidth}/`,
        );
        if (nextPath === parsed.pathname) return photoUrl;
        parsed.pathname = nextPath;
        return parsed.toString();
    } catch {
        return photoUrl;
    }
}

async function fetchOriginalVariantsByUrls(photoUrls: string[]): Promise<Map<string, VariantUrls>> {
    const originalUrls = photoUrls.filter((url) => {
        try {
            const parsed = new URL(url);
            return parsed.hostname === 'assets.abodid.com' && parsed.pathname.includes('/originals/');
        } catch {
            return false;
        }
    });

    const variantMap = new Map<string, VariantUrls>();
    if (!originalUrls.length) return variantMap;

    try {
        const chunks = splitUrlsByEncodedFilterLength(originalUrls);
        const results = await Promise.all(
            chunks.map(async (chunk) => {
                const { data, error } = await supabase
                    .from('media_assets')
                    .select('public_url, media_variants(variant_key, public_url)')
                    .in('public_url', chunk);

                if (error) throw error;
                return (data || []) as Array<{
                    public_url: string;
                    media_variants?: Array<{ variant_key: string; public_url: string }> | null;
                }>;
            }),
        );

        for (const row of results.flat()) {
            const key = normalizePhotoUrl(row.public_url);
            if (!key) continue;
            const variants = row.media_variants || [];
            const v800 = normalizePhotoUrl(variants.find((item) => item.variant_key === '800')?.public_url);
            const v1600 = normalizePhotoUrl(variants.find((item) => item.variant_key === '1600')?.public_url);
            if (v800 || v1600) {
                variantMap.set(key, {
                    previewUrl: v800 || v1600 || key,
                    fullUrl: v1600 || v800 || key,
                });
            }
        }
    } catch (error) {
        console.warn('Could not resolve media_variants for original photo URLs:', error);
    }

    return variantMap;
}

function resolvePhotoVariantUrls(photoUrl: string, variantMap: Map<string, VariantUrls>): VariantUrls {
    const mapped = variantMap.get(photoUrl);
    if (mapped) return mapped;
    return {
        previewUrl: deriveVariantWidthUrl(photoUrl, '800'),
        fullUrl: deriveVariantWidthUrl(photoUrl, '1600'),
    };
}

export async function syncPhotoStoriesFromPhotography(): Promise<{
    insertedCount: number;
    totalRows: number;
}> {
    const { data, error } = await supabase.rpc('sync_photo_stories_from_photography');
    if (error) throw error;

    const row = Array.isArray(data) ? (data[0] as SyncResultRow | undefined) : (data as SyncResultRow | null);
    return {
        insertedCount: row?.inserted_count || 0,
        totalRows: row?.total_rows || 0,
    };
}

export async function listPhotoStoryData(): Promise<{
    projects: PhotoStoryProject[];
    assets: PhotoStoryAsset[];
}> {
    const { data: projectRows, error: projectsError } = await supabase
        .from('photography')
        .select('id, title, slug, cover_image, gallery_images, category, core_storyline, sort_order, created_at')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });

    if (projectsError) throw projectsError;

    const rows = (projectRows || []) as PhotographyRow[];
    const globalDeduped = new Map<string, BasePhotoAsset>();
    const projectBaseAssets = new Map<string, BasePhotoAsset[]>();

    for (const project of rows) {
        const localDeduped = new Map<string, BasePhotoAsset>();
        const addAsset = (photoUrl: unknown, sourceType: 'cover' | 'gallery') => {
            const normalized = normalizePhotoUrl(photoUrl);
            if (!normalized) return;

            const base: BasePhotoAsset = {
                photoUrl: normalized,
                projectId: project.id,
                projectTitle: project.title || 'Untitled Project',
                projectSlug: project.slug || '',
                sourceType,
                sortOrder: project.sort_order,
                projectCreatedAt: project.created_at,
            };

            if (!localDeduped.has(normalized)) {
                localDeduped.set(normalized, base);
            }
            if (!globalDeduped.has(normalized)) {
                globalDeduped.set(normalized, base);
            }
        };

        addAsset(project.cover_image, 'cover');
        for (const galleryUrl of getGalleryUrls(project.gallery_images)) {
            addAsset(galleryUrl, 'gallery');
        }
        projectBaseAssets.set(project.id, Array.from(localDeduped.values()));
    }

    const photoUrls = Array.from(globalDeduped.keys());
    const [stories, variantMap] = await Promise.all([
        fetchPhotoStoriesByUrls(photoUrls),
        fetchOriginalVariantsByUrls(photoUrls),
    ]);
    const storyByUrl = new Map(stories.map((row) => [normalizePhotoUrl(row.photo_url), row]));
    const coreByProjectId = new Map(rows.map((row) => [row.id, row.core_storyline || '']));

    const hydrateAsset = (asset: BasePhotoAsset): PhotoStoryAsset => {
        const story = storyByUrl.get(asset.photoUrl);
        const storyMarkdown = story?.story_markdown || '';
        const sampleStoryMarkdown = story?.sample_story_markdown || '';
        const projectCoreStoryline = coreByProjectId.get(asset.projectId) || '';
        const effectiveStoryMarkdown = storyMarkdown || projectCoreStoryline || sampleStoryMarkdown;
        const isStoryLocked = Boolean(story?.is_story_locked);
        const { previewUrl, fullUrl } = resolvePhotoVariantUrls(asset.photoUrl, variantMap);

        return {
            ...asset,
            previewUrl,
            fullUrl,
            storyId: story?.id || null,
            storyMarkdown,
            sampleStoryMarkdown,
            effectiveStoryMarkdown,
            projectCoreStoryline,
            isStoryLocked,
            genre: story?.genre || null,
            isArt: Boolean(story?.is_art),
            isCommercial: Boolean(story?.is_commercial),
            hasStory: isStoryLocked,
            storyUpdatedAt: story?.updated_at || null,
            storyCreatedAt: story?.created_at || null,
        };
    };

    const projects: PhotoStoryProject[] = rows.map((row) => {
        const projectAssets = (projectBaseAssets.get(row.id) || []).map(hydrateAsset);
        const categories = Array.isArray(row.category)
            ? row.category.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            : [];
        const coverImage = normalizePhotoUrl(row.cover_image) || projectAssets[0]?.photoUrl || '';
        const coverVariants = coverImage
            ? resolvePhotoVariantUrls(coverImage, variantMap)
            : { previewUrl: '', fullUrl: '' };
        return {
            id: row.id,
            title: row.title || 'Untitled Project',
            slug: row.slug || '',
            coverImage,
            coverPreviewUrl: coverVariants.previewUrl,
            coverFullUrl: coverVariants.fullUrl,
            category: categories,
            coreStoryline: row.core_storyline || '',
            sortOrder: row.sort_order,
            createdAt: row.created_at,
            assets: projectAssets,
            completedCount: projectAssets.filter((asset) => asset.hasStory).length,
        };
    });

    const assets = Array.from(globalDeduped.values()).map(hydrateAsset);
    return { projects, assets };
}

export async function listPhotoStoryAssets(): Promise<PhotoStoryAsset[]> {
    const { assets } = await listPhotoStoryData();
    return assets;
}

export async function updateProjectCoreStoryline(
    projectId: string,
    coreStoryline: string,
): Promise<{ id: string; core_storyline: string }> {
    if (!projectId) throw new Error('Project ID is required.');

    const { data, error } = await supabase
        .from('photography')
        .update({ core_storyline: coreStoryline ?? '' })
        .eq('id', projectId)
        .select('id, core_storyline')
        .single();

    if (error) throw error;
    return data as { id: string; core_storyline: string };
}

export async function getPhotoStoryMetaByUrls(photoUrls: string[]): Promise<Map<string, {
    isArt: boolean;
    isCommercial: boolean;
    genre: string | null;
}>> {
    const normalized = photoUrls.map(normalizePhotoUrl).filter(Boolean);
    const rows = await fetchPhotoStoriesByUrls(normalized);

    return new Map(
        rows.map((row) => [
            normalizePhotoUrl(row.photo_url),
            {
                isArt: Boolean(row.is_art),
                isCommercial: Boolean(row.is_commercial),
                genre: row.genre || null,
            },
        ]),
    );
}

export async function getPhotoStoryByUrl(photoUrl: string): Promise<PhotoStoryRow | null> {
    const normalized = normalizePhotoUrl(photoUrl);
    if (!normalized) return null;

    const { data, error } = await supabase
        .from('photo_stories')
        .select(STORY_SELECT)
        .eq('photo_url', normalized)
        .maybeSingle();

    if (error) throw error;
    return (data as PhotoStoryRow | null) || null;
}

export async function upsertPhotoStoryByUrl(
    photoUrl: string,
    storyMarkdown: string,
    genre: string | null = null,
): Promise<PhotoStoryRow> {
    const normalized = normalizePhotoUrl(photoUrl);
    if (!normalized) throw new Error('Photo URL is required.');

    const payload = {
        photo_url: normalized,
        story_markdown: storyMarkdown ?? '',
        is_story_locked: true,
        genre,
    };

    const { data, error } = await supabase
        .from('photo_stories')
        .upsert(payload, { onConflict: 'photo_url' })
        .select(STORY_SELECT)
        .single();

    if (error) throw error;
    return data as PhotoStoryRow;
}

export async function upsertPhotoStoryLabelsByUrl(
    photoUrl: string,
    labels: {
        isArt?: boolean;
        isCommercial?: boolean;
        genre?: string | null;
    },
): Promise<PhotoStoryRow> {
    const normalized = normalizePhotoUrl(photoUrl);
    if (!normalized) throw new Error('Photo URL is required.');

    const payload: Record<string, unknown> = {
        photo_url: normalized,
    };

    if (typeof labels.isArt === 'boolean') payload.is_art = labels.isArt;
    if (typeof labels.isCommercial === 'boolean') payload.is_commercial = labels.isCommercial;
    if ('genre' in labels) payload.genre = labels.genre ?? null;

    const { data, error } = await supabase
        .from('photo_stories')
        .upsert(payload, { onConflict: 'photo_url' })
        .select(STORY_SELECT)
        .single();

    if (error) throw error;
    return data as PhotoStoryRow;
}
