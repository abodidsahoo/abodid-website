import { createClient } from 'npm:@supabase/supabase-js@2.112.0';
import { embedMoodboardText } from '../_shared/moodboard-embeddings.ts';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

Deno.serve(async (request: Request) => {
    if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);
    let token: string;
    try {
        token = (await request.json()).token;
        if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/i.test(token)) throw new Error();
    } catch {
        return json({ error: 'Invalid indexing request.' }, 401);
    }
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: claim, error } = await client.rpc('claim_moodboard_embeddings', { p_token: token });
    if (error) return json({ error: 'Indexing unavailable.' }, 503);
    if (!claim) return json({ error: 'Expired indexing request.' }, 401);
    try {
        const jobs = claim.jobs as Array<{ id: string; input: string; hash: string }>;
        const vectors = jobs.length ? await embedMoodboardText(jobs.map((job) => job.input), Deno.env.get('OPENROUTER_API_KEY') || '') : [];
        const { data: completed, error: completionError } = await client.rpc('complete_moodboard_embeddings', {
            p_lease: claim.lease,
            p_results: jobs.map((job, index) => ({ id: job.id, hash: job.hash, embedding: vectors[index] })),
        });
        if (completionError || !completed) throw new Error('Indexing lease expired or completion failed.');
        return json({ indexed: jobs.length });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Embedding batch failed.';
        console.error('Moodboard indexing:', message);
        await client.rpc('complete_moodboard_embeddings', { p_lease: claim.lease, p_error: message });
        return json({ error: 'Indexing will retry automatically.' }, 503);
    }
});
