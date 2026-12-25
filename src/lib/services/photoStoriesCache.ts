import type { PhotoStoryAsset, PhotoStoryProject } from './photoStories';

export const PHOTO_STORIES_CACHE_KEY = 'admin-photo-stories-cache:v1';
export const PHOTO_STORIES_CACHE_VERSION = 1;
export const PHOTO_STORIES_SYNC_TTL_MS = 5 * 60 * 1000;

export type PhotoStoryData = {
    projects: PhotoStoryProject[];
    assets: PhotoStoryAsset[];
};

export type PhotoStoryCacheEntry = PhotoStoryData & {
    userId: string | null;
    savedAt: number;
    stale: boolean;
    lastSyncedAt: number;
};

type PersistedPhotoStoryCache = {
    version: number;
    userId: string | null;
    savedAt: number;
    stale: boolean;
    lastSyncedAt: number;
    projects: PhotoStoryProject[];
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type CacheOptions = {
    userId?: string | null;
    storage?: StorageLike | null;
};

let memoryCache: PhotoStoryCacheEntry | null = null;
let cacheGeneration = 0;
let inFlightRevalidation: {
    generation: number;
    userId: string | null;
    promise: Promise<{ data: PhotoStoryData | null; committed: boolean }>;
} | null = null;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
    if (storage !== undefined) return storage;
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

function normalizeUserId(userId?: string | null): string | null {
    return typeof userId === 'string' && userId.trim() ? userId.trim() : null;
}

function userIdsMatch(entryUserId: string | null, requestedUserId: string | null): boolean {
    if (!requestedUserId || !entryUserId) return true;
    return entryUserId === requestedUserId;
}

function isValidProjectArray(value: unknown): value is PhotoStoryProject[] {
    if (!Array.isArray(value)) return false;
    return value.every((project) => (
        Boolean(project)
        && typeof project === 'object'
        && typeof (project as PhotoStoryProject).id === 'string'
        && typeof (project as PhotoStoryProject).coreStoryline === 'string'
        && Array.isArray((project as PhotoStoryProject).assets)
        && (project as PhotoStoryProject).assets.every((asset) => (
            Boolean(asset)
            && typeof asset === 'object'
            && typeof (asset as PhotoStoryAsset).photoUrl === 'string'
        ))
    ));
}

/**
 * Rebuilds the globally deduplicated assets list in the exact order produced by
 * listPhotoStoryData(), avoiding storing two copies of every asset in localStorage.
 */
export function deriveAssetsFromProjects(projects: PhotoStoryProject[]): PhotoStoryAsset[] {
    const byUrl = new Map<string, PhotoStoryAsset>();
    for (const project of projects) {
        for (const asset of project.assets || []) {
            if (!asset?.photoUrl || byUrl.has(asset.photoUrl)) continue;
            byUrl.set(asset.photoUrl, asset);
        }
    }
    return Array.from(byUrl.values());
}

export function getPhotoStoryProjectsFingerprint(projects: PhotoStoryProject[]): string {
    return JSON.stringify(projects);
}

function persistEntry(entry: PhotoStoryCacheEntry, storage?: StorageLike | null): void {
    const target = resolveStorage(storage);
    if (!target) return;
    const payload: PersistedPhotoStoryCache = {
        version: PHOTO_STORIES_CACHE_VERSION,
        userId: entry.userId,
        savedAt: entry.savedAt,
        stale: entry.stale,
        lastSyncedAt: entry.lastSyncedAt,
        projects: entry.projects,
    };
    try {
        target.setItem(PHOTO_STORIES_CACHE_KEY, JSON.stringify(payload));
    } catch {
        // Quota or privacy-mode restrictions should never block the admin screen;
        // memoryCache still serves instant switches within this session.
    }
}

export function readPhotoStoryCache(options: CacheOptions = {}): PhotoStoryCacheEntry | null {
    const requestedUserId = normalizeUserId(options.userId);

    if (memoryCache) {
        if (!userIdsMatch(memoryCache.userId, requestedUserId)) return null;
        return memoryCache;
    }

    const target = resolveStorage(options.storage);
    if (!target) return null;

    try {
        const raw = target.getItem(PHOTO_STORIES_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<PersistedPhotoStoryCache> | null;
        if (
            !parsed
            || parsed.version !== PHOTO_STORIES_CACHE_VERSION
            || !isValidProjectArray(parsed.projects)
        ) {
            target.removeItem(PHOTO_STORIES_CACHE_KEY);
            return null;
        }

        const entryUserId = normalizeUserId(parsed.userId);
        if (!userIdsMatch(entryUserId, requestedUserId)) return null;

        const entry: PhotoStoryCacheEntry = {
            userId: entryUserId,
            savedAt: typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0,
            stale: Boolean(parsed.stale),
            lastSyncedAt: typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
                ? parsed.lastSyncedAt
                : 0,
            projects: parsed.projects,
            assets: deriveAssetsFromProjects(parsed.projects),
        };
        memoryCache = entry;
        return entry;
    } catch {
        try {
            target.removeItem(PHOTO_STORIES_CACHE_KEY);
        } catch {
            // Ignore cleanup failures in restricted storage contexts.
        }
        return null;
    }
}

export function writePhotoStoryCache(
    projects: PhotoStoryProject[],
    options: CacheOptions & {
        savedAt?: number;
        stale?: boolean;
        lastSyncedAt?: number;
    } = {},
): PhotoStoryData {
    cacheGeneration += 1;
    inFlightRevalidation = null;

    const existing = memoryCache;
    const requestedUserId = normalizeUserId(options.userId) ?? existing?.userId ?? null;
    const entry: PhotoStoryCacheEntry = {
        userId: requestedUserId,
        savedAt: options.savedAt ?? Date.now(),
        stale: options.stale ?? false,
        lastSyncedAt: options.lastSyncedAt ?? existing?.lastSyncedAt ?? 0,
        projects,
        assets: deriveAssetsFromProjects(projects),
    };
    memoryCache = entry;
    persistEntry(entry, options.storage);
    return { projects: entry.projects, assets: entry.assets };
}

/**
 * Keeps the last known snapshot on screen for instant opening, while invalidating
 * any in-flight refresh and forcing the next open to fetch and re-sync immediately.
 */
export function markPhotoStoryCacheStale(options: Pick<CacheOptions, 'storage'> = {}): void {
    cacheGeneration += 1;
    inFlightRevalidation = null;

    const current = memoryCache ?? readPhotoStoryCache({ storage: options.storage });
    if (!current) return;

    const next: PhotoStoryCacheEntry = {
        ...current,
        stale: true,
        lastSyncedAt: 0,
    };
    memoryCache = next;
    persistEntry(next, options.storage);
}

export function clearPhotoStoryCache(options: Pick<CacheOptions, 'storage'> = {}): void {
    cacheGeneration += 1;
    inFlightRevalidation = null;
    memoryCache = null;

    const target = resolveStorage(options.storage);
    if (!target) return;
    try {
        target.removeItem(PHOTO_STORIES_CACHE_KEY);
    } catch {
        // Ignore storage errors during sign-out cleanup.
    }
}

export function shouldSyncPhotoStories(options: CacheOptions & {
    now?: number;
    ttlMs?: number;
} = {}): boolean {
    const now = options.now ?? Date.now();
    const ttlMs = options.ttlMs ?? PHOTO_STORIES_SYNC_TTL_MS;
    const entry = readPhotoStoryCache(options);
    if (!entry || entry.stale || !entry.lastSyncedAt) return true;
    return now - entry.lastSyncedAt >= ttlMs;
}

export function markPhotoStoriesSynced(options: CacheOptions & { now?: number } = {}): void {
    const entry = readPhotoStoryCache(options);
    if (!entry) return;
    const next: PhotoStoryCacheEntry = {
        ...entry,
        lastSyncedAt: options.now ?? Date.now(),
    };
    memoryCache = next;
    persistEntry(next, options.storage);
}

/**
 * Coalesces concurrent fetches and drops any response whose generation was
 * superseded by a local save, stale invalidation, or sign-out clear.
 */
export function revalidatePhotoStoryCache(
    fetcher: () => Promise<PhotoStoryData>,
    options: CacheOptions & { now?: () => number } = {},
): Promise<{ data: PhotoStoryData | null; committed: boolean }> {
    const requestedUserId = normalizeUserId(options.userId);
    const nowFn = options.now ?? Date.now;

    if (
        inFlightRevalidation
        && inFlightRevalidation.generation === cacheGeneration
        && userIdsMatch(inFlightRevalidation.userId, requestedUserId)
    ) {
        return inFlightRevalidation.promise;
    }

    const requestGeneration = cacheGeneration;
    const entryHolder: {
        generation: number;
        userId: string | null;
        promise: Promise<{ data: PhotoStoryData | null; committed: boolean }>;
    } = {
        generation: requestGeneration,
        userId: requestedUserId,
        promise: undefined as unknown as Promise<{ data: PhotoStoryData | null; committed: boolean }>,
    };

    entryHolder.promise = Promise.resolve()
        .then(() => {
            if (requestGeneration !== cacheGeneration) return null;
            return fetcher();
        })
        .then((fetched) => {
            if (!fetched || requestGeneration !== cacheGeneration) {
                return { data: null, committed: false };
            }

            const existing = memoryCache && userIdsMatch(memoryCache.userId, requestedUserId)
                ? memoryCache
                : null;
            const nextEntry: PhotoStoryCacheEntry = {
                userId: requestedUserId ?? existing?.userId ?? null,
                savedAt: nowFn(),
                stale: false,
                lastSyncedAt: existing?.lastSyncedAt ?? 0,
                projects: fetched.projects,
                assets: deriveAssetsFromProjects(fetched.projects),
            };
            memoryCache = nextEntry;
            persistEntry(nextEntry, options.storage);
            return {
                data: { projects: nextEntry.projects, assets: nextEntry.assets },
                committed: true,
            };
        })
        .finally(() => {
            if (inFlightRevalidation === entryHolder) {
                inFlightRevalidation = null;
            }
        });

    inFlightRevalidation = entryHolder;
    return entryHolder.promise;
}
