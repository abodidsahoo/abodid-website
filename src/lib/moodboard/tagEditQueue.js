// Serialize edits per image while keeping later optimistic edits visible. Each
// write uses the last confirmed row, including its conflict-detection timestamp.
export function createTagEditQueue({ persist, onChange, onSavingChange, onError }) {
    const queues = new Map();

    function publish(queue) {
        const tags = queue.pending.reduce(
            (current, edit) => edit.transform(current),
            queue.latest.tags || [],
        );
        onChange({ ...queue.latest, tags });
    }

    async function drain(queue) {
        while (queue.pending.length) {
            const edit = queue.pending[0];
            let failure;
            try {
                queue.latest = await persist(queue.latest, edit.transform);
            } catch (error) {
                failure = error;
            }

            queue.pending.shift();
            publish(queue);
            if (failure) onError(failure, edit.retryDraft, queue.latest.id);
            edit.resolve({ error: failure });
        }
        queues.delete(queue.latest.id);
        onSavingChange(queue.latest.id, false);
    }

    return {
        enqueue(item, transform, retryDraft = '') {
            let queue = queues.get(item.id);
            const isNew = !queue;
            if (isNew) {
                queue = { latest: item, pending: [] };
                queues.set(item.id, queue);
            }

            const completion = new Promise((resolve) => {
                queue.pending.push({ transform, retryDraft, resolve });
            });
            publish(queue);
            if (isNew) {
                onSavingChange(item.id, true);
                void drain(queue);
            }
            return completion;
        },
        hasPending() {
            return queues.size > 0;
        },
        applyServerItem(serverItem) {
            if (!serverItem?.id) return false;
            const queue = queues.get(serverItem.id);
            if (!queue) return false;
            queue.latest = { ...queue.latest, ...serverItem };
            publish(queue);
            return true;
        },
    };
}
