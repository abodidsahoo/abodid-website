// Incremental SSE framing shared by the browser and model transport. Network
// chunks can split UTF-8 characters, JSON, citations and CRLF delimiters.
export async function readSSE(body, onEvent, signal) {
  if (!body) throw new Error('The response stream is unavailable.');
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const dispatch = async (block) => {
    let event = 'message';
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (data.length) await onEvent({ event, data: data.join('\n') });
  };
  const abort = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('Search cancelled.', 'AbortError');
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let match;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        await dispatch(block);
      }
      if (buffer.length > 262144) throw new Error('The response stream is invalid.');
      if (done) { if (buffer.trim()) await dispatch(buffer); break; }
    }
    if (signal?.aborted) throw new DOMException('Search cancelled.', 'AbortError');
  } finally {
    signal?.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
