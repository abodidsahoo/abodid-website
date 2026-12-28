import { describe, expect, it } from 'vitest';
import { buildFolderTreeNodes } from '../../src/lib/media/libraryTree';
import { filterLibraryFiles, matchesMediaQuery } from '../../src/lib/media/libraryView';

describe('buildFolderTreeNodes (low-egress virtual tree)', () => {
    it('computes accurate childFolderCount, direct counts, and total counts', () => {
        const files = [
            { objectKey: 'documents/nift-bbsr/2026/lecture.pdf', fileSize: 10, etag: null, lastModified: null },
            { objectKey: 'documents/nift-bbsr/2026/slides.pdf', fileSize: 10, etag: null, lastModified: null },
            { objectKey: 'documents/send/brief.pdf', fileSize: 10, etag: null, lastModified: null },
            { objectKey: 'root-note.txt', fileSize: 10, etag: null, lastModified: null },
        ];
        const tree = buildFolderTreeNodes(files, ['documents'], [], []);
        const byPath = new Map(tree.nodes.map((n) => [n.path, n]));

        expect(tree.totalFiles).toBe(4);
        expect(tree.rootFileCount).toBe(1);
        expect(byPath.get('documents')).toMatchObject({ childFolderCount: 2, directFileCount: 0, totalFileCount: 3 });
        expect(byPath.get('documents/nift-bbsr')).toMatchObject({ childFolderCount: 1, directFileCount: 0, totalFileCount: 2 });
        expect(byPath.get('documents/nift-bbsr/2026')).toMatchObject({ childFolderCount: 0, directFileCount: 2, totalFileCount: 2 });
        expect(byPath.get('documents/send')).toMatchObject({ childFolderCount: 0, directFileCount: 1, totalFileCount: 1 });
    });

    it('respects virtual moves, hidden folders, and trashed files', () => {
        const files = [
            { objectKey: 'old/a.jpg', fileSize: 10, etag: null, lastModified: null },
            { objectKey: 'old/b.jpg', fileSize: 10, etag: null, lastModified: null },
            { objectKey: 'photos/c.jpg', fileSize: 10, etag: null, lastModified: null },
        ];
        const relocated = [{ object_key: 'old/a.jpg', library_folder_path: 'uploads/2026/12' }];
        const trashed = new Set(['photos/c.jpg']);
        const tree = buildFolderTreeNodes(files, ['old', 'photos'], relocated, ['old'], trashed);
        const byPath = new Map(tree.nodes.map((n) => [n.path, n]));

        expect(byPath.has('old')).toBe(false);
        expect(byPath.get('uploads/2026/12')).toMatchObject({ childFolderCount: 0, directFileCount: 1, totalFileCount: 1 });
        expect(byPath.get('photos')).toMatchObject({ childFolderCount: 0, directFileCount: 0, totalFileCount: 0 });
        expect(tree.totalFiles).toBe(1);
    });

    it('does not create ghost folders for relocated rows missing from a complete R2 snapshot', () => {
        const tree = buildFolderTreeNodes([], [], [{ object_key: 'deleted/ghost.jpg', library_folder_path: 'ghost-folder' }], [], new Set(), true);
        expect(tree.nodes).toEqual([]);
        expect(tree.totalFiles).toBe(0);
    });

    it('keeps skipped variant folders visible with lazyChildren without inflating file counts', () => {
        const files = [{ objectKey: 'photos/originals/a.jpg', fileSize: 10, etag: null, lastModified: null }];
        const tree = buildFolderTreeNodes(files, ['photos'], [], [], new Set(), true, ['photos/variants']);
        const byPath = new Map(tree.nodes.map((n) => [n.path, n]));

        expect(byPath.get('photos')).toMatchObject({ childFolderCount: 2, totalFileCount: 1 });
        expect(byPath.get('photos/variants')).toMatchObject({ name: 'variants', parent: 'photos', lazyChildren: true, totalFileCount: 0 });
        expect(tree.totalFiles).toBe(1);
    });
});

describe('matchesMediaQuery (fuzzy keyword matching)', () => {
    it('matches multi-word queries across name and path', () => {
        expect(matchesMediaQuery('lecture-notes.pdf documents/nift-bbsr/2026', 'nift pdf')).toBe(true);
        expect(matchesMediaQuery('lecture-notes.pdf documents/nift-bbsr/2026', 'nift video')).toBe(false);
    });

    it('matches light typos / partial subsequences without noisy false positives', () => {
        expect(matchesMediaQuery('studio-portrait-2026.webp', 'prtrt')).toBe(true);
        expect(matchesMediaQuery('Cloud installation.jpg', 'instl')).toBe(true);
        expect(matchesMediaQuery('es-devlin-stage.jpg', 'devvlin')).toBe(true);
        expect(matchesMediaQuery('es-devlin-stage.jpg', 'devvli')).toBe(true);
        expect(matchesMediaQuery('es-devlin-stage.jpg', 'dvelin')).toBe(true);
        expect(matchesMediaQuery('cambridge-lecture-2026.pdf', 'caambrd')).toBe(true);
        expect(matchesMediaQuery('cambridge-lecture-2026.pdf', 'cammbrge')).toBe(true);
        expect(matchesMediaQuery('studio-portrait-2026.webp', 'portriat')).toBe(true);
        expect(matchesMediaQuery('studio-portrait-2026.webp', 'caambrd')).toBe(false);
        expect(matchesMediaQuery('studio-portrait-2026.webp', 'devvlin')).toBe(false);
        expect(matchesMediaQuery('image.jpg', '.pdf')).toBe(false);
    });

    it('integrates with filterLibraryFiles', () => {
        const rows = [
            { objectKey: 'photos/studio-portrait.webp', name: 'studio-portrait.webp', mimeType: 'image/webp', fileSize: 10 },
            { objectKey: 'documents/budget.pdf', name: 'budget.pdf', mimeType: 'application/pdf', fileSize: 10 },
        ];
        expect(filterLibraryFiles(rows, { query: 'prtrt' }).map((r) => r.name)).toEqual(['studio-portrait.webp']);
    });
});
