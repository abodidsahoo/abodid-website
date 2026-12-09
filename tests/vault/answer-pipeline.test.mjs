import test from 'node:test';
import assert from 'node:assert/strict';
import { answerFromVault } from '../../supabase/functions/_shared/vault-answer.js';
const question = 'What do the notes say about nostalgia and memory?';
const source = { id: 1, note_id: 'memory', note_title: 'Memory', file_path: 'Memory.md', chunk_text: 'Photographs evoke memory.', tags: ['memory'], similarity: 0.7 };
const body = { question, sessionId: '01234567-89ab-4cde-8012-3456789abcde' };
function client(prepared = {}, saved = true) {
  const calls = [];
  return { calls, async rpc(name, args) {
    calls.push({ name, args });
    if (name === 'prepare_vault_answer') return { data: { allowed: true, revision: 1, ...prepared } };
    if (name === 'retrieve_vault_context') return { data: { vectorRows: [source], keywordRows: [], revision: 1 } };
    if (name === 'cache_vault_text') return { data: saved };
    throw Error(name);
  } };
}
function mockModel(t) {
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    const payload = JSON.parse(request.body);
    assert.equal(payload.stream, true, 'clear first-turn question skips rewriting');
    return new Response('data: {"choices":[{"delta":{"content":"Memory [1]."}}]}\n\ndata: [DONE]\n\n');
  });
  const old = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test';
  t.after(() => { if (old === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = old; });
}
test('cached vectors avoid embedding work, publish notes before text, and preserve evidence', async t => {
  mockModel(t);
  const db = client(); const events = [];
  await answerFromVault({ body, client: db, apiKey: 'test', clientIp: 'test', emit: (event, payload) => events.push({ event, payload }) });
  assert.deepEqual(events.map(e => e.event), ['notes', 'status', 'text', 'done']);
  assert.equal(events.at(-1).payload.answer, 'Memory [1].');
  assert.equal(events.at(-1).payload.sources[0].is_cited, true);
  assert.ok(db.calls.filter(c => c.name === 'retrieve_vault_context').every(c => !c.args.p_embedding));
});
test('completed cache is scoped to session, full history and filters', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw Error('A cached answer must not call AI'); });
  const keys = [];
  for (const input of [body, { ...body, sessionId: '01234567-89ab-4cde-8012-3456789abcdf' }, { ...body, history: [{ role: 'user', content: 'Earlier topic' }] }, { ...body, filters: { tag: 'memory' } }]) {
    const db = client({ answer: { answer: 'Cached.', sources: [] } }); const events = [];
    await answerFromVault({ body: input, client: db, apiKey: 'test', clientIp: 'test', emit: (event, payload) => events.push({ event, payload }) });
    keys.push(db.calls[0].args.p_answer_key);
    assert.equal(db.calls.length, 1);
    assert.equal(events[0].event, 'done'); assert.equal(events[0].payload.cached, true);
  }
  assert.equal(new Set(keys).size, 4);
});
test('a changed corpus rejects completion even when session caching is unavailable', async t => {
  mockModel(t);
  const db = client({}, false); const events = [];
  await assert.rejects(answerFromVault({ body: { question }, client: db, apiKey: 'test', clientIp: 'test', emit: event => events.push(event) }), /notes changed/i);
  assert.ok(!events.includes('done'));
  assert.equal(db.calls.at(-1).args.p_key_hash, null);
});
