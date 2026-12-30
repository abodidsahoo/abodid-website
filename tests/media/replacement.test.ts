import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { commitImageReplacement, createReferenceReplacer, planImageReplacement } from '../../src/lib/media/replacement';

const original = {
    id: 'old-id', public_url: 'https://images.example/old.jpg',
    object_key: 'photos/old.jpg', original_filename: 'old.jpg',
    media_variants: [{ variant_key: '800', object_key: 'variants/old.webp', public_url: 'https://images.example/old.webp' }],
};
const replacement = {
    id: 'new-id', public_url: 'https://images.example/new.jpg',
    object_key: 'photos/new.jpg', original_filename: 'new.jpg', mime_type: 'image/jpeg', width: 800, height: 1200,
    media_variants: [{ variant_key: '800', object_key: 'variants/new.webp', public_url: 'https://images.example/new.webp' }],
};

describe('image replacement', () => {
    it('matches media IDs, storage paths, variants and rich-text URLs without changing placement details', () => {
        const rewrite = createReferenceReplacer(original, replacement);
        expect(rewrite({
            id: 'block-id', coverUrl: original.public_url, caption: original.public_url,
            text: `<img src="${original.public_url}"> [other](${original.public_url}.bak)`,
            images: [{ id: original.id, storagePath: original.object_key, url: original.public_url,
                variants: {}, imageTitle: 'Preserved', alt: 'Contextual', width: 100, height: 100 }],
            thumbnailUrl: original.media_variants[0].public_url,
        })).toEqual({
            id: 'block-id', coverUrl: replacement.public_url, caption: original.public_url,
            text: `<img src="${replacement.public_url}"> [other](${original.public_url}.bak)`,
            images: [{ id: replacement.id, storagePath: replacement.object_key, url: replacement.public_url,
                variants: { '800': { key: '800', objectKey: 'variants/new.webp', url: 'https://images.example/new.webp' } },
                imageTitle: 'Preserved', alt: 'Contextual', width: 800, height: 1200 }],
            thumbnailUrl: replacement.media_variants[0].public_url,
        });
        expect(rewrite([original.public_url, original.public_url + '.bak'])).toEqual([
            replacement.public_url, original.public_url + '.bak',
        ]);
    });

    it('plans affected draft and public rows and changes the revision when a reviewed field changes', async () => {
        const photography = {
            id: 'series', title: 'A series', cover_image: original.public_url,
            gallery_images: [original.public_url], content: '',
        };
        const portfolio = {
            id: 'project', title: 'A project', lock_version: 7,
            content: { coverMedia: { id: original.id, url: original.public_url } },
            published_content: { coverUrl: original.public_url },
        };
        const update = vi.fn();
        const db = {
            from: (table: string) => {
                const query = {
                    order: () => query,
                    range: () => query,
                    eq: () => query,
                    then: (done: (result: { data: unknown[] }) => unknown) => done({
                        data: table === 'photography' ? [photography] : table === 'portfolio_projects' ? [portfolio] : [],
                    }),
                };
                return { select: () => query, update };
            },
        } as unknown as SupabaseClient;
        const plan = await planImageReplacement(db, original, replacement, original.public_url);
        expect(plan.uses).toEqual([
            { key: 'Photography:series', area: 'Photography', label: 'A series', fields: ['cover image', 'gallery images'] },
            { key: 'Projects:project', area: 'Projects', label: 'A project', fields: ['content', 'published content'] },
        ]);
        expect(update).not.toHaveBeenCalled();
        photography.gallery_images = ['https://images.example/unrelated.jpg', ...photography.gallery_images];
        expect((await planImageReplacement(db, original, replacement, original.public_url)).revision).not.toBe(plan.revision);

        const rpc = vi.fn().mockResolvedValue({ data: 2, error: null });
        const writeDb = { rpc } as unknown as SupabaseClient;
        await expect(commitImageReplacement(writeDb, replacement.id, plan.changes)).resolves.toContain('photography-index');
        expect(rpc).toHaveBeenCalledOnce();
        expect(rpc).toHaveBeenCalledWith('commit_media_replacement', {
            p_target_id: replacement.id,
            p_changes: [
                { table: 'photography', id: 'series',
                    before: { cover_image: original.public_url, gallery_images: [original.public_url] },
                    after: { cover_image: replacement.public_url, gallery_images: [replacement.public_url] } },
                { table: 'portfolio_projects', id: 'project',
                    before: {
                        lock_version: 7, content: { coverMedia: { id: original.id, url: original.public_url } },
                        published_content: { coverUrl: original.public_url },
                    },
                    after: {
                        lock_version: 8, content: { coverMedia: { id: replacement.id, url: replacement.public_url } },
                        published_content: { coverUrl: replacement.public_url },
                    } },
            ],
        });
    });
});
