const DEFAULT_GAP_MS = 700;
const DEFAULT_RETRY_DELAY_MS = 2500;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Process Master Tag Builder requests one at a time in FIFO order with a short
// pause between images so rapid clicks stay orderly without flooding the APIs.
export function createMasterTagQueue({
    run,
    onStatusChange,
    onSuccess,
    onError,
    gapMs = DEFAULT_GAP_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    wait = sleep,
}) {
    const pending = [];
    const queuedIds = new Set();
    let activeId = null;
    let draining = false;

    async function runWithRetry(itemId) {
        try {
            return await run(itemId);
        } catch (error) {
            if (!RETRYABLE_STATUSES.has(error?.status)) throw error;
            await wait(retryDelayMs);
            if (activeId !== itemId) throw error;
            return run(itemId);
        }
    }

    async function drain() {
        draining = true;
        try {
            while (pending.length > 0) {
                const itemId = pending.shift();
                queuedIds.delete(itemId);
                activeId = itemId;
                onStatusChange(itemId, 'building');

                try {
                    const result = await runWithRetry(itemId);
                    onSuccess(itemId, result);
                    onStatusChange(itemId, 'done');
                } catch (error) {
                    onStatusChange(itemId, 'idle');
                    onError(itemId, error);
                } finally {
                    activeId = null;
                }

                if (pending.length > 0 && gapMs > 0) {
                    await wait(gapMs);
                }
            }
        } finally {
            draining = false;
        }
    }

    return {
        enqueue(itemId) {
            if (!itemId || activeId === itemId || queuedIds.has(itemId)) return false;
            const shouldQueue = draining || pending.length > 0;
            pending.push(itemId);
            queuedIds.add(itemId);
            if (shouldQueue) {
                onStatusChange(itemId, 'queued');
            } else {
                void drain();
            }
            return true;
        },
        cancel(itemId) {
            if (!queuedIds.has(itemId)) return false;
            queuedIds.delete(itemId);
            const index = pending.indexOf(itemId);
            if (index >= 0) pending.splice(index, 1);
            onStatusChange(itemId, 'idle');
            return true;
        },
        hasPending() {
            return activeId !== null || pending.length > 0;
        },
    };
}
