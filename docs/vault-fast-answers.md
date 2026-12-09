# Faster vault answers

The public vault uses the small `vault-answer` Supabase Edge Function in Mumbai, beside the existing database. The original `/api/vault-chat` JSON endpoint remains available as a connection/gateway fallback before any stream is received. The browser uses only the existing public anon JWT; OpenRouter and service credentials stay server-side.

## Retrieval and generation

A clear first question searches directly. Follow-ups, acronyms, short or ambiguous questions retain the existing query rewrite and conversation history. A direct search whose best cosine score is below 0.40 also rewrites and searches again. Set `VAULT_CHAT_ADAPTIVE_REWRITE=false` in Supabase secrets to restore rewriting for every question.

The existing embeddings, 12 vector candidates, 8 keyword candidates, rank fusion, 12-excerpt answer context, context budget, temperature and 900-token answer limit are preserved. The system, answer and rewrite prompt fixtures are verified byte for byte. `openai/gpt-4.1-mini` remains the effective working model; retired Gemini 2.5 defaults are skipped rather than failing on every request. Configured working model preferences remain supported.

SSE events are `status`, `notes`, `text`, `done`, and `error`. The `notes` event supplies internal citation candidates; it is not displayed as a matching-note shortlist or carousel. Answer text begins immediately when received, without a waiting animation or an “Answer ready” label. Citation numbering is consistently remapped by first appearance. Only cited sources appear in the end-of-answer Sources list. Citation buttons become interactive when generation completes. Completion, cancellation, provider interruption and source changes are handled separately: partial answers are never saved as completed answers or replaced by another model halfway through.

## Automatic freshness and caches

`vault_private` is not browser-accessible. Its tables and RPCs are service-only:

- Query vectors: SHA-256 key of normalized query, model and dimensions, 30-day lifetime.
- Rewrites: exact question, full normalized history, model configuration and rewrite policy version, one-day lifetime.
- Answers: exact question, session UUID, history, filters, prompts and model policy, one-hour lifetime and the current corpus revision. Different questions never reuse a merely similar answer.

Statement triggers on both `obsidian_notes` and `obsidian_chunks` increment the corpus revision on inserts, updates, deletions and truncation. This covers metadata/tag changes, privacy changes and ingestion. Pending notes, private notes and chunks whose parent note was removed are excluded before candidate limits. Generation validates the evidence revision again before completion, even without a session UUID. An interrupted ingest remains hidden until its existing final `source_sha` publication step. No new ingestion mechanism or full-vault embedding rebuild is needed.

A daily cron job removes expired caches. Query embeddings can be reused after a note edit because they describe the question; retrieval always searches the current eligible chunks. Completed-answer caches are session-scoped and revision-bound. Browser back/return state remains session-local. Plain Vault links also restore the latest successful answer. Session storage and an in-memory SPA fallback retain the question, answer and history; page-hide and navigation saves retain expanded reading and Sources state. Explicit saved-search URLs keep their own answers.

## Measured results, 7 December 2026

Three representative uncached questions previously completed in 9.38, 25.78 and 7.52 seconds. The new deployed endpoint completed them in 7.42, 5.97 and 4.90 seconds in one small sequential sample. Matching notes arrived in 2.72 seconds on the first/cold request, then 0.96 and 2.39 seconds; first answer text arrived in 5.24, 2.71 and 3.31 seconds. The first request included about two seconds of function startup/network overhead. Repeating the exact first request in the same session completed in 0.24 seconds.

These are observations, not a 10× latency guarantee. New questions benefit from the shorter request path, avoided failed model calls, adaptive rewriting, combined database retrieval and streaming. Exact answer caching is secondary. Upstream generation, provider routing, network and cold starts still vary. Prompt parity and citation/source checks preserve the integration contract; no general claim of identical answer quality follows from this small timing sample.

## Verification and rollout

- `node --env-file=.env --test tests/vault/*.test.mjs`
- `npx playwright test tests/vault/streaming.spec.ts --reporter=line`
- Run `tests/vault/fast-answers.sql` transactionally: verifies vector reuse, filters, revision invalidation, pending/private/deleted evidence and service-only access, then rolls back every fixture.
- `npm run check:typography` and `npm run build`.
- Apply both vault migrations before deploying `supabase functions deploy vault-answer --project-ref jwipqbjxpmgyevfzpjjx --use-api` with `verify_jwt=true`.
- Publish the website after the function is ready, then check a live question, citations, follow-ups and the moodboard.

To roll back only the interface, restore `VaultAskSection.astro` to use `/api/vault-chat`. The additive database objects do not replace the original vector RPC or alter note content. The shared AI module is the single prompt source for both transports. If its rewrite prompt changes later, increment the rewrite cache policy version as well.

## Publication verification

Published to `https://abodid.com/obsidian-vault` on 7 December 2026, deployment `dpl_F97VNWTgTYJf3A4fJkUNTPo6n43R`. All 28 Node tests, both browser streaming tests, the transactional SQL integration check, typography validation and the production build passed. Authenticated staged checks confirmed the new page and the original JSON fallback. Public-browser checks confirmed real source previews, streamed answers, citation inspection, a follow-up carrying two history messages, and note → back restoration without another AI request. The moodboard's existing semantic endpoint still returned matching images. No JavaScript errors were observed in these browser flows. The three unrelated Chrome extension changes were excluded from publication.


## Source presentation update

Source previews open on explicit citation activation. The answer uses one reading column until a source is opened. At a result-container width of 60rem or more, the source and answer share equal flexible columns; smaller containers place the source below its cited paragraph. The panel has a separate header, scrollable excerpt region and persistent full-note footer. CSS grid and sticky positioning replace fixed-position JavaScript measurements, keeping long titles/excerpts within the answer boundary. Escape and the close button return focus to the citation.

The updated verification passes 31 Node checks and five browser checks, including removal of candidate/ready UI, streamed citations, desktop source containment, mobile keyboard focus, interrupted streams, and restoring an expanded answer after unrelated navigation, a plain Vault link, and reload. History changes cancel unfinished follow-ups so late responses cannot overwrite restored answers. Existing AI prompts and backend search logic are unchanged by this presentation update.

The source presentation update was published on 7 December 2026 in deployment `dpl_4LhfTHmxQpbFRssYPjAvxBe5aKNb`. A public-browser smoke test measured the source at 48.5% of the wide answer layout, confirmed panel containment and inline mobile placement, and retained the same answer after note → Back, unrelated navigation → plain Vault link, and reload. Those checks made only one AI request and produced no JavaScript errors. Matching-note previews and the visible completion label were absent.
