import { createSupabaseServiceClient } from '../supabaseServer';
import { searchMoodboardRequest } from '../../../supabase/functions/_shared/moodboard-search';
export { normalizeMoodboardQuestion } from '../../../supabase/functions/_shared/moodboard-search';

const runtimeEnv = (name: string) => (import.meta.env?.[name] || process.env[name] || '').trim();

// Same-origin fallback for local tools. The public moodboard uses the small
// Supabase function directly, avoiding the full site's SSR bundle cold start.
export async function searchMoodboard(request: Request) {
    const client = createSupabaseServiceClient();
    if (!client) throw new Error('Search configuration unavailable.');
    const threshold = Number(runtimeEnv('MOODBOARD_SEARCH_THRESHOLD') || '0.28');
    return searchMoodboardRequest(request, {
        client,
        apiKey: runtimeEnv('OPENROUTER_API_KEY'),
        threshold: Number.isFinite(threshold) ? threshold : 0.28,
        clientIp: request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
            || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local',
    });
}
