# Moodboard semantic search

Typing filters the downloaded public catalogue locally using the existing
keyword/typo matcher. Pressing Enter or the return-arrow button explicitly
searches by meaning. The short hint is “Type to match. Enter for meaning.”
Editing or clearing the question cancels an in-flight request and immediately
returns to keyword matching. Colour filters intersect either result set.
Semantic search is enabled only on `/moodboard`; other pages sharing the gallery
keep keyword search within their own collections.

## Data and automatic indexing

`moodboard_private.image_embeddings` has one row per searchable published image,
linked to `moodboard_items.id` with `ON DELETE CASCADE`. Its input combines the
complete tag set, meaningful title and artist name. Tags are sorted and
deduplicated only in the embedding input; stored/manual tags remain unchanged.
Generic Untitled titles are omitted. Empty records have no vector until they
receive searchable text. Input is bounded to 12,000 characters.

The database trigger covers inserts and updates of tags, title, artist and
publication state. It covers admin edits, single/group tag additions, removals,
imports and direct database writes. Changed text clears the old vector and
queues the image; unchanged content, tag reordering and case-only tag changes
reuse it. Unpublishing deletes the vector; republishing queues it again.
Deletion cascades immediately. Rendering-only changes do not require paid
embedding work and still refresh the public catalogue.

Cron checks a private state row every 10 seconds and sends HTTP only when jobs
are ready. `moodboard-embed` authenticates a single-use dispatch token and claims
up to 64 images. It uses OpenRouter's `openai/text-embedding-3-small` model at
1,536 dimensions. A content hash and processing token prevent old responses
from overwriting concurrent edits or resurrecting deleted images. Leases
recover abandoned batches; failures retry with exponential backoff up to one
hour. Successful batches immediately dispatch more available work.

Normal indexing freshness is the next 10-second check plus provider processing.
This is eventual consistency, not a promise that new tags are searchable before
the embedding finishes. Keyword metadata publication runs independently, usually
within 1–3 minutes, with visible tabs checking the public file once a minute
and on returning to the tab. Neither indexing nor searching retags an
image or invokes a vision/chat model.

## Query path and speed

The browser calls the lightweight `moodboard-search` Supabase function directly,
pinned to `ap-south-1` beside the database using `forceFunctionRegion`. It avoids
loading the full website's SSR bundle and its cold starts. Supabase's gateway
validates the website's existing public anon JWT (`verify_jwt=true`). The
function checks browser origins and accepts questions of 2–500 characters.
Cross-origin preflight is cached for a day. A durable 30/minute
per-client rate limit runs before paid work, using an HMAC of the client IP;
raw IPs and questions are not stored in the search tables or logged by this
feature. Query text is sent to OpenRouter for uncached embeddings.

`POST /api/moodboard-search` remains a same-origin fallback for local tools.
It shares the exact handler, model, cache and retrieval code in
`supabase/functions/_shared/moodboard-search.ts`; the published gallery uses the
Supabase function directly. OpenRouter and service credentials never leave the
server. The browser receives only the existing public URL and anon key.

`lookup_moodboard_semantic_search` checks the 30-day query-vector cache and
searches current records in one round trip on a hit. Misses make one embedding
call, then `finish_moodboard_semantic_search` saves the vector and retrieves live
results together. Concurrent identical misses share the provider request within
a server instance. Results are never cached, so repeated queries see edits,
index completions, deletions and publication changes. Responses use `no-store`.

Cosine similarity is filtered at a default absolute floor of 0.28 and within
0.10 of the strongest match, then exact keyword matches receive a small ranking
boost. `MOODBOARD_SEARCH_THRESHOLD` in Supabase secrets can raise the floor.
The API returns at most
120 images with current public media URLs and palettes; the gallery can render
new arrivals absent from the static HTML. Scores are ranking signals, not
probability percentages. Negation and strict multi-object constraints are not
guaranteed by embeddings; the result is exploratory thematic retrieval.

For this small corpus, Postgres performs an exact vector scan rather than an
approximate index. Measure SQL latency before switching to HNSW as it grows.
The ~2 MB CDN catalogue serves keyword search; sending all vectors to every
visitor would add unnecessary download/parsing cost and still would not remove
the first query's embedding latency. First-time semantic searches include a
provider round trip; cached queries avoid it. Keyword filtering stays local.

## Deployment and operations

1. Apply the `moodboard_semantic_search` and
   `moodboard_semantic_search_fast_cache` migrations.
2. Deploy `supabase functions deploy moodboard-embed --project-ref <ref> --use-api`.
   `verify_jwt=false` is intentional: the body is authenticated through a
   single-use database token before any paid request. Existing Supabase
   `OPENROUTER_API_KEY` is used; service credentials never reach the browser.
3. Set `enabled=true` and `worker_url` on
   `moodboard_private.embedding_dispatch`, then call
   `moodboard_private.dispatch_embeddings()` to begin the initial backfill.
4. Deploy `supabase functions deploy moodboard-search --project-ref <ref> --use-api`.
   Keep `verify_jwt=true`; requests send the site's public anon JWT as both
   `apikey` and `Authorization: Bearer …`. Allowlisted browser origins include
   production, this project's preview deployments and the local workspace URL.
5. Deploy the site with its existing public Supabase URL/anon key and server-side
   Supabase/OpenRouter credentials for the local-tools fallback.
6. Inspect ready/pending counts, `last_error`, `next_attempt_at`, and the dispatch
   lease. `enabled=false` pauses indexing without affecting existing vectors.

The migrations seed embeddings from existing metadata, with no image reanalysis.
Private tables have RLS and no browser grants/policies. All worker, cache and
search RPCs are service-role-only and use security-invoker privileges. The
maintenance job expires query vectors after 30 days and keeps seven days of
this feature's Cron history. Query hashes contain no recoverable raw question
text, though common questions may be guessable from their hashes.

## Verification

- `node --test tests/moodboard/search-snapshot.test.mjs tests/moodboard/discovery.test.mjs`
- `npx vitest run tests/moodboard/embeddings.test.ts tests/moodboard/semantic-server.test.ts`
- `npx playwright test tests/moodboard/gallery.spec.ts --reporter=line --workers=1`
- Run `tests/moodboard/semantic-search.sql` and `search-publication.sql` against
  the target database: probes, state changes and HTTP dispatches roll back.
- `npm run check:typography` and `npm run build`
- Exercise a fresh question and a repeated question against the real API; check
  current results and timings, rather than promising instantaneous model calls.
