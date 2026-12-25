import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhotoStoryAsset, PhotoStoryProject } from '../../src/lib/services/photoStories';
import {
    PHOTO_STORIES_CACHE_KEY,
    PHOTO_STORIES_SYNC_TTL_MS,
    clearPhotoStoryCache,
    deriveAssetsFromProjects,
    getPhotoStoryProjectsFingerprint,
    markPhotoStoriesSynced,
    markPhotoStoryCacheStale,
    readPhotoStoryCache,
    revalidatePhotoStoryCache,
    shouldSyncPhotoStories,
    writePhotoStoryCache,
} from '../../src/lib/services/photoStoriesCache';

function createMemoryStorage(options: { throwOnSet?: boolean } = {}) {
    const store = new Map<string, string>();
    return {
        store,
        getItem: vi.fn((key: string) => store.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => {
            if (options.throwOnSet) throw new Error('QuotaExceededError');
            store.set(key, value);
        }),
        removeItem: vi.fn((key: string) => {
            store.delete(key);
        }),
    };
}

function makeAsset(overrides: Partial<PhotoStoryAsset> = {}): PhotoStoryAsset {
    return {
        photoUrl: 'https://assets.abodid.com/photos/variants/a/800/1.jpg',
        previewUrl: 'https://assets.abodid.com/photos/variants/a/800/1.jpg',
        fullUrl: 'https://assets.abodid.com/photos/variants/a/1600/1.jpg',
        projectId: 'project-1',
        projectTitle: 'Series One',
        projectSlug: 'series-one',
        sourceType: 'cover',
        sortOrder: 0,
        projectCreatedAt: '2026-01-01T00:00:00.000Z',
        storyId: 'story-1',
        storyMarkdown: 'Initial story',
        sampleStoryMarkdown: '',
        effectiveStoryMarkdown: 'Initial story',
        projectCoreStoryline: 'Core one',
        isStoryLocked: true,
        genre: null,
        isArt: true,
        isCommercial: false,
        hasStory: true,
        storyUpdatedAt: '2026-01-02T00:00:00.000Z',
        storyCreatedAt: '2026-01-01T00:00:00.000Z',
        ...overrides,
    };
}

function makeProjects(): PhotoStoryProject[] {
    const sharedUrl = 'https://assets.abodid.com/photos/variants/shared/800/1.jpg';
    const secondUrl = 'https://assets.abodid.com/photos/variants/two/800/2.jpg';

    return [
        {
            id: 'project-1',
            title: 'Series One',
            slug: 'series-one',
            coverImage: sharedUrl,
            coverPreviewUrl: sharedUrl,
            coverFullUrl: sharedUrl,
            category: ['Documentary'],
            coreStoryline: 'Core one',
            sortOrder: 0,
            createdAt: '2026-01-01T00:00:00.000Z',
            assets: [makeAsset({ photoUrl: sharedUrl, projectId: 'project-1', storyMarkdown: 'First copy' })],
            completedCount: 1,
        },
        {
            id: 'project-2',
            title: 'Series Two',
            slug: 'series-two',
            coverImage: secondUrl,
            coverPreviewUrl: secondUrl,
            coverFullUrl: secondUrl,
            category: ['Editorial'],
            coreStoryline: '',
            sortOrder: 1,
            createdAt: '2026-01-02T00:00:00.000Z',
            assets: [
                makeAsset({ photoUrl: sharedUrl, projectId: 'project-2', storyMarkdown: 'Duplicate copy' }),
                makeAsset({
                    photoUrl: secondUrl,
                    projectId: 'project-2',
                    projectTitle: 'Series Two',
                    storyMarkdown: '',
                    hasStory: false,
                    isStoryLocked: false,
                }),
            ],
            completedCount: 1,
        },
    ];
}

beforeEach(() => {
    clearPhotoStoryCache({ storage: null });
});

describe('photo stories local cache', () => {
    it('persists projects once in localStorage and reconstructs deduplicated assets on cold reload', () => {
        const storage = createMemoryStorage();
        const projects = makeProjects();

        writePhotoStoryCache(projects, { userId: 'admin-1', storage, savedAt: 1000 });
        const persistedRaw = storage.store.get(PHOTO_STORIES_CACHE_KEY);
        expect(persistedRaw).toBeTruthy();

        const persisted = JSON.parse(persistedRaw!);
        expect(persisted).not.toHaveProperty('assets');
        expect(persisted.projects).toHaveLength(2);

        // Simulate full page reload by clearing only in-memory cache (keep storage intact).
        clearPhotoStoryCache({ storage: null });

        const restored = readPhotoStoryCache({ userId: 'admin-1', storage });
        expect(restored).not.toBeNull();
        expect(restored!.projects).toEqual(projects);
        expect(restored!.assets.map((asset) => [asset.photoUrl, asset.projectId])).toEqual([
            ['https://assets.abodid.com/photos/variants/shared/800/1.jpg', 'project-1'],
            ['https://assets.abodid.com/photos/variants/two/800/2.jpg', 'project-2'],
        ]);
        expect(restored!.assets[0].storyMarkdown).toBe('First copy');
    });

    it('drops corrupted or outdated persisted payloads safely', () => {
        const storage = createMemoryStorage();
        storage.store.set(PHOTO_STORIES_CACHE_KEY, '{not-json');
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })).toBeNull();
        expect(storage.store.has(PHOTO_STORIES_CACHE_KEY)).toBe(false);

        storage.store.set(PHOTO_STORIES_CACHE_KEY, JSON.stringify({ version: 99, projects: [] }));
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })).toBeNull();
        expect(storage.store.has(PHOTO_STORIES_CACHE_KEY)).toBe(false);

        storage.store.set(PHOTO_STORIES_CACHE_KEY, JSON.stringify({
            version: 1,
            projects: [{ id: 'missing-core-storyline', assets: [] }],
        }));
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })).toBeNull();
        expect(storage.store.has(PHOTO_STORIES_CACHE_KEY)).toBe(false);
    });

    it('keeps memory cache usable even when localStorage throws quota errors', () => {
        const storage = createMemoryStorage({ throwOnSet: true });
        const projects = makeProjects();

        expect(() => writePhotoStoryCache(projects, { userId: 'admin-1', storage })).not.toThrow();
        const cached = readPhotoStoryCache({ userId: 'admin-1', storage });
        expect(cached?.projects).toEqual(projects);
    });

    it('scopes cached entries by user id and wipes storage on clear', () => {
        const storage = createMemoryStorage();
        writePhotoStoryCache(makeProjects(), { userId: 'admin-a', storage });

        expect(readPhotoStoryCache({ userId: 'admin-b', storage })).toBeNull();
        expect(readPhotoStoryCache({ userId: 'admin-a', storage })).not.toBeNull();

        clearPhotoStoryCache({ storage });
        expect(readPhotoStoryCache({ userId: 'admin-a', storage })).toBeNull();
        expect(storage.store.has(PHOTO_STORIES_CACHE_KEY)).toBe(false);
    });

    it('coalesces concurrent background refreshes', async () => {
        const storage = createMemoryStorage();
        const projects = makeProjects();
        let resolveFetch!: (value: { projects: PhotoStoryProject[]; assets: PhotoStoryAsset[] }) => void;
        const fetcher = vi.fn(() => new Promise<{ projects: PhotoStoryProject[]; assets: PhotoStoryAsset[] }>((resolve) => {
            resolveFetch = resolve;
        }));

        const first = revalidatePhotoStoryCache(fetcher, { userId: 'admin-1', storage });
        const second = revalidatePhotoStoryCache(fetcher, { userId: 'admin-1', storage });
        expect(second).toBe(first);
        await Promise.resolve();
        expect(fetcher).toHaveBeenCalledTimes(1);

        resolveFetch({ projects, assets: deriveAssetsFromProjects(projects) });
        const result = await first;
        expect(result.committed).toBe(true);
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })?.projects).toEqual(projects);
    });

    it('discards stale in-flight fetches after a local save or stale invalidation', async () => {
        const storage = createMemoryStorage();
        const original = makeProjects();
        const locallySaved = makeProjects();
        locallySaved[0].assets[0].storyMarkdown = 'Saved locally';

        let resolveStale!: (value: { projects: PhotoStoryProject[]; assets: PhotoStoryAsset[] }) => void;
        const staleFetch = revalidatePhotoStoryCache(
            () => new Promise((resolve) => { resolveStale = resolve; }),
            { userId: 'admin-1', storage },
        );
        await Promise.resolve();

        writePhotoStoryCache(locallySaved, { userId: 'admin-1', storage });
        resolveStale({ projects: original, assets: deriveAssetsFromProjects(original) });

        const result = await staleFetch;
        expect(result).toEqual({ data: null, committed: false });
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })?.projects[0].assets[0].storyMarkdown).toBe('Saved locally');

        let resolveBeforeInvalidate!: (value: { projects: PhotoStoryProject[]; assets: PhotoStoryAsset[] }) => void;
        const invalidatedFetch = revalidatePhotoStoryCache(
            () => new Promise((resolve) => { resolveBeforeInvalidate = resolve; }),
            { userId: 'admin-1', storage },
        );
        await Promise.resolve();

        markPhotoStoryCacheStale({ storage });
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })?.stale).toBe(true);
        expect(shouldSyncPhotoStories({ userId: 'admin-1', storage })).toBe(true);

        resolveBeforeInvalidate({ projects: original, assets: deriveAssetsFromProjects(original) });
        const invalidatedResult = await invalidatedFetch;
        expect(invalidatedResult).toEqual({ data: null, committed: false });
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })?.stale).toBe(true);
        expect(readPhotoStoryCache({ userId: 'admin-1', storage })?.projects[0].assets[0].storyMarkdown).toBe('Saved locally');
    });

    it('throttles background sync RPC checks using persisted lastSyncedAt', () => {
        const storage = createMemoryStorage();
        writePhotoStoryCache(makeProjects(), { userId: 'admin-1', storage, savedAt: 1000 });
        expect(shouldSyncPhotoStories({ userId: 'admin-1', storage, now: 1000 })).toBe(true);

        markPhotoStoriesSynced({ userId: 'admin-1', storage, now: 1000 });
        expect(shouldSyncPhotoStories({ userId: 'admin-1', storage, now: 1000 + PHOTO_STORIES_SYNC_TTL_MS - 1 })).toBe(false);
        expect(shouldSyncPhotoStories({ userId: 'admin-1', storage, now: 1000 + PHOTO_STORIES_SYNC_TTL_MS })).toBe(true);

        // Reload simulation keeps lastSyncedAt in localStorage.
        clearPhotoStoryCache({ storage: null });
        expect(shouldSyncPhotoStories({ userId: 'admin-1', storage, now: 1000 + 60_000 })).toBe(false);
    });

    it('produces distinct fingerprints when stories or metadata change', () => {
        const base = makeProjects();
        const edited = makeProjects();
        edited[0].assets[0].storyMarkdown = 'Edited story';
        expect(getPhotoStoryProjectsFingerprint(base)).not.toBe(getPhotoStoryProjectsFingerprint(edited));
    });
});
