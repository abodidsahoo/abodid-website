import { describe, expect, it, vi } from 'vitest';
import { createMasterTagQueue } from '../../src/lib/moodboard/masterTagQueue';

function createDeferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('background Master Tag queue', () => {
    it('processes clicks sequentially in FIFO order with a gap and exact statuses', async () => {
        const requests = new Map<string, ReturnType<typeof createDeferred<{ ok: true }>>>();
        const statusEvents: Array<[string, string]> = [];
        const completed: string[] = [];
        const waitCalls: Array<{ ms: number; deferred: ReturnType<typeof createDeferred<void>> }> = [];

        const queue = createMasterTagQueue({
            gapMs: 700,
            run: (id: string) => {
                const deferred = createDeferred<{ ok: true }>();
                requests.set(id, deferred);
                return deferred.promise;
            },
            onStatusChange: (id: string, status: string) => statusEvents.push([id, status]),
            onSuccess: (id: string) => completed.push(id),
            onError: vi.fn(),
            wait: (ms: number) => {
                const deferred = createDeferred<void>();
                waitCalls.push({ ms, deferred });
                return deferred.promise;
            },
        });

        expect(queue.enqueue('img-1')).toBe(true);
        expect(queue.enqueue('img-2')).toBe(true);
        expect(queue.enqueue('img-2')).toBe(false); // duplicate ignored

        expect(requests.has('img-1')).toBe(true);
        expect(requests.has('img-2')).toBe(false);
        expect(statusEvents).toEqual([
            ['img-1', 'building'],
            ['img-2', 'queued'],
        ]);

        // Finish img-1: it transitions to done and waits 700ms before img-2 starts.
        requests.get('img-1')!.resolve({ ok: true });
        await flush();

        expect(completed).toEqual(['img-1']);
        expect(waitCalls).toHaveLength(1);
        expect(waitCalls[0].ms).toBe(700);
        expect(requests.has('img-2')).toBe(false);

        // Clicking img-3 during the cooldown gap queues it behind img-2.
        expect(queue.enqueue('img-3')).toBe(true);
        expect(statusEvents.at(-1)).toEqual(['img-3', 'queued']);

        waitCalls[0].deferred.resolve();
        await flush();
        expect(requests.has('img-2')).toBe(true);
        expect(statusEvents.at(-1)).toEqual(['img-2', 'building']);

        requests.get('img-2')!.resolve({ ok: true });
        await flush();
        expect(waitCalls).toHaveLength(2);

        // Cancel img-3 while queued: it should never call run().
        expect(queue.cancel('img-3')).toBe(true);
        waitCalls[1].deferred.resolve();
        await flush();

        expect(requests.has('img-3')).toBe(false);
        expect(queue.hasPending()).toBe(false);
        expect(statusEvents.at(-1)).toEqual(['img-3', 'idle']);
    });

    it('retries once on transient 429/5xx errors and continues after failures', async () => {
        const attempts = new Map<string, number>();
        const errors: Array<[string, Error]> = [];
        const successes: string[] = [];
        const statuses: Array<[string, string]> = [];
        const waits: number[] = [];

        const queue = createMasterTagQueue({
            gapMs: 700,
            retryDelayMs: 2500,
            run: async (id: string) => {
                const count = (attempts.get(id) || 0) + 1;
                attempts.set(id, count);
                if (id === 'img-1' && count === 1) {
                    const error = Object.assign(new Error('Rate limited'), { status: 429 });
                    throw error;
                }
                if (id === 'img-2') {
                    const error = Object.assign(new Error('Bad request'), { status: 400 });
                    throw error;
                }
                return { id };
            },
            onStatusChange: (id: string, status: string) => statuses.push([id, status]),
            onSuccess: (id: string) => successes.push(id),
            onError: (id: string, error: Error) => errors.push([id, error]),
            wait: async (ms: number) => { waits.push(ms); },
        });

        queue.enqueue('img-1');
        queue.enqueue('img-2');
        queue.enqueue('img-3');
        await new Promise((resolve) => setTimeout(resolve, 20));

        expect(attempts.get('img-1')).toBe(2);
        expect(attempts.get('img-2')).toBe(1);
        expect(attempts.get('img-3')).toBe(1);
        expect(waits).toEqual([2500, 700, 700]);
        expect(successes).toEqual(['img-1', 'img-3']);
        expect(errors.map(([id]) => id)).toEqual(['img-2']);
        expect(statuses).toContainEqual(['img-1', 'done']);
        expect(statuses).toContainEqual(['img-2', 'idle']);
        expect(statuses).toContainEqual(['img-3', 'done']);
        expect(queue.hasPending()).toBe(false);
    });
});
