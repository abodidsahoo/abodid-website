import { describe, expect, it, vi } from 'vitest';
import { createTagEditQueue } from '../../src/lib/moodboard/tagEditQueue';

const item = { id: 'image-a', tags: ['Manual Spelling'], updated_at: 'revision-0' };
const append = (tag: string) => (tags: string[]) => [...tags, tag];

function harness() {
    const requests: Array<{
        base: typeof item;
        transform: (tags: string[]) => string[];
        resolve: (row: typeof item) => void;
        reject: (error: Error) => void;
    }> = [];
    const onChange = vi.fn();
    const onSavingChange = vi.fn();
    const onError = vi.fn();
    const persist = vi.fn((base, transform) => new Promise((resolve, reject) => {
        requests.push({ base, transform, resolve, reject });
    }));
    const queue = createTagEditQueue({ persist, onChange, onSavingChange, onError });
    const confirm = (index: number, extraTags: string[] = []) => {
        const request = requests[index];
        request.resolve({
            ...request.base,
            tags: [...request.transform(request.base.tags), ...extraTags],
            updated_at: `revision-${index + 1}`,
        });
    };
    return { queue, requests, persist, onChange, onSavingChange, onError, confirm };
}

describe('background manual tag edits', () => {
    it('serializes rapid Enter submissions and keeps later optimistic tags visible', async () => {
        const h = harness();
        const first = h.queue.enqueue(item, append('red'), 'red');
        const second = h.queue.enqueue(item, append('blue'), 'blue');
        const third = h.queue.enqueue(item, append('grain'), 'grain');

        expect(h.persist).toHaveBeenCalledTimes(1);
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'red', 'blue', 'grain']);
        expect(h.queue.hasPending()).toBe(true);

        // A conflict retry can return additional tags from another curator.
        h.confirm(0, ['external tag']);
        await first;
        expect(h.requests[1].base.updated_at).toBe('revision-1');
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'red', 'external tag', 'blue', 'grain']);
        h.confirm(1);
        await second;
        h.confirm(2);
        await third;

        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'red', 'external tag', 'blue', 'grain']);
        expect(h.queue.hasPending()).toBe(false);
        expect(h.onSavingChange.mock.calls).toEqual([['image-a', true], ['image-a', false]]);
    });

    it('rolls back only the failed edit, preserves later edits, and returns retry text', async () => {
        const h = harness();
        const first = h.queue.enqueue(item, append('red'), ' RED ');
        const second = h.queue.enqueue(item, append('blue'), 'blue');
        const error = new Error('Save failed');
        h.requests[0].reject(error);
        await first;

        expect(h.onError).toHaveBeenCalledWith(error, ' RED ', item.id);
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'blue']);
        expect(h.requests[1].base).toEqual(item);
        h.confirm(1);
        await second;
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'blue']);
        expect(h.queue.hasPending()).toBe(false);
    });

    it('allows different images to save independently', async () => {
        const h = harness();
        const first = h.queue.enqueue(item, append('red'));
        const second = h.queue.enqueue({ ...item, id: 'image-b' }, append('blue'));
        expect(h.persist).toHaveBeenCalledTimes(2);

        h.confirm(1);
        await second;
        expect(h.queue.hasPending()).toBe(true);
        expect(h.onSavingChange).toHaveBeenCalledWith('image-b', false);
        h.confirm(0);
        await first;
        expect(h.queue.hasPending()).toBe(false);
    });

    it('preserves add/remove order without resurrecting a removed tag', async () => {
        const h = harness();
        const addition = h.queue.enqueue(item, append('red'));
        const removal = h.queue.enqueue(item, (tags: string[]) => tags.filter((tag) => tag !== 'red'));
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling']);
        h.confirm(0);
        await addition;
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling']);
        h.confirm(1);
        await removal;
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling']);
    });

    it('starts a new queue from the current row after earlier saves finish', async () => {
        const h = harness();
        const first = h.queue.enqueue(item, append('red'));
        h.confirm(0);
        await first;
        const refreshed = { ...item, tags: ['Manual Spelling', 'red', 'AI suggestion'], updated_at: 'newer-revision' };
        const second = h.queue.enqueue(refreshed, append('blue'));
        expect(h.requests[1].base).toEqual(refreshed);
        h.confirm(1);
        await second;
        expect(h.onChange.mock.lastCall?.[0].tags).toEqual(['Manual Spelling', 'red', 'AI suggestion', 'blue']);
    });

    it('merges server AI tags without dropping pending manual edits', async () => {
        const h = harness();
        const manual = h.queue.enqueue(item, append('manual-in-flight'), 'manual-in-flight');
        const applied = h.queue.applyServerItem({
            id: item.id,
            tags: ['Manual Spelling', 'ai-tag'],
            updated_at: 'ai-revision',
        });

        expect(applied).toBe(true);
        expect(h.onChange.mock.lastCall?.[0]).toMatchObject({
            id: item.id,
            tags: ['Manual Spelling', 'ai-tag', 'manual-in-flight'],
            updated_at: 'ai-revision',
        });
        expect(h.queue.applyServerItem({ id: 'missing', tags: [] })).toBe(false);

        h.confirm(0);
        await manual;
        expect(h.queue.hasPending()).toBe(false);
    });
});
