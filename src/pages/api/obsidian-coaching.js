export const prerender = false;
import { getCoachingDirectory, getCoachingNote, searchCoachingNotes } from '../../lib/obsidian-coaching-server.js';

const buckets = new Map();
function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extraHeaders },
  });
}

export async function GET({ url }) {
  try {
    const slug = url.searchParams.get('note');
    if (slug !== null) {
      if (!slug.trim() || slug.length > 300 || /[/\\\x00-\x1f]/.test(slug)) return json({ error: 'Invalid note.' }, 400);
      const note = await getCoachingNote(slug);
      return note ? json({ note }) : json({ error: 'This note is not available in the public archive.' }, 404);
    }
    return json({ notes: await getCoachingDirectory() });
  } catch (error) {
    console.error('[obsidian-coaching] Public archive unavailable:', error?.message);
    return json({ error: 'The public archive is taking a break. Please try again shortly.' }, 503);
  }
}

export async function POST({ request }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Invalid request origin.' }, 403);
  const now = Date.now();
  for (const [key, value] of buckets) if (now - value.start > 60_000) buckets.delete(key);
  const key = request.headers.get('x-forwarded-for')?.split(',')[0] || request.headers.get('x-real-ip') || 'anonymous';
  const bucket = buckets.get(key) || { start: now, count: 0 };
  if (bucket.count >= 12) return json({ error: 'A few too many searches. Please try again in a minute.' }, 429, { 'Retry-After': '60' });
  bucket.count++;
  buckets.set(key, bucket);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (question.length < 2 || question.length > 800 || !['search', 'answer'].includes(body?.intent)) {
    return json({ error: 'Enter a question or search between 2 and 800 characters.' }, 400);
  }
  try {
    return json(await searchCoachingNotes(question, body.intent));
  } catch (error) {
    console.error('[obsidian-coaching] Search unavailable:', error?.message);
    return json({ error: 'Search is unavailable for a moment. You can still browse the public notes.' }, 503);
  }
}
