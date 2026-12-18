# Opportunity Tracker Telegram integration

Telegram is a thin, private-chat-only client for the existing Opportunity capture queue. It does not have a separate extractor or opportunity database.

## User-facing connection flow

Settings always presents one Telegram action: **Connect**, **Open Telegram** (with
“Tap Start in Telegram to finish”), or **Disconnect**. Keep Connect visible while
checking availability. If setup is missing, disable it with “Telegram isn’t set up
on this site yet.” A failed status check leaves Connect available to retry. The
dashboard shortcut uses the same state and copy. Configuration keys and raw server
errors stay out of this UI; connection failures use a short retry message.

“Your Telegram” refers to the signed-in Tracker account, even while viewing
someone else's public collection. Connected state shows the linked Telegram
handle, when available, and “For @<tracker-username>”. Global bot availability
does not mean a user is connected: each user must open their own single-use link
and press Start in Telegram. The API looks up only the authenticated user's row.
A saved active connection records a previous link; it does not prove current
Telegram usage. Changing accounts clears the previous handle before loading.

The connection opens Telegram’s `t.me/<bot>?start=<single-use-token>` link. Telegram
handles opening the app or web login; the user presses Start to link their account.
The account-link token expires after ten minutes. The bot token and webhook secret
do not have scheduled expiry; replacing either requires updating the server setup.

## Local development

The bot credentials are Production-only Vercel Secrets, so pulled environment files
do not contain them. When `import.meta.env.DEV` is true and local bot setup is
missing, the connection endpoint relays GET/POST/PATCH/DELETE to `PUBLIC_SITE_URL`
over HTTPS. The live site validates the user's bearer session and owns the bot and
webhook; the relay forwards no cookies, follows no redirects and stores no bot
credentials locally. The developer must sign in to an account accepted by the live
site. Local requests can update that account’s live Telegram connection.

Production builds never relay. Preview deployments need their own bot setup if
Telegram testing is required; do not copy a production bot's webhook to a preview.

## Data model

- `messaging_connections` holds one Telegram connection per Supabase user. A pending connection row also holds the SHA-256 hash and expiry of the current single-use link token.
- `messaging_events` deduplicates inbound Telegram updates and provides a durable outbox for replies.
- `opportunity_capture_jobs` remains the only background capture queue. Telegram jobs reference their inbound messaging event.
- `saved_opportunities` remains the final opportunity store.

All messaging tables are service-role-only. The browser reaches them through authenticated API endpoints; it cannot select or mutate them directly.

## Capture lifecycle

1. The dashboard creates a 32-byte, base64url account-link token, stores only its SHA-256 hash for ten minutes, and opens `https://t.me/<bot>?start=<token>`.
2. The webhook validates `X-Telegram-Bot-Api-Secret-Token`, inserts the inbound `update_id` under a unique constraint, and accepts private chats only.
3. Text, exact URLs, forwarded text, PDFs, images, and voice notes enqueue through `enqueueOpportunityCaptureJob`.
4. Telegram files are downloaded only while processing and copied to the existing private `opportunity-capture-files` bucket. Voice notes are transcribed through the replaceable `transcribeAudio()` service. It prefers OpenAI when configured and otherwise uses the existing Google AI key; Google-hosted temporary audio is deleted immediately after transcription.
5. Existing success cleanup removes temporary source files immediately. Final failures use the existing 24-hour recovery window.
6. Outbound acknowledgements and final results are durable events; the existing one-minute capture cron retries pending jobs and failed Telegram deliveries.

## Production activation

1. Create the bot through Telegram's official `@BotFather` and retain its token outside the repository.
2. Apply only `supabase/migrations/20261021120000_create_telegram_integration.sql` to the linked project.
3. Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_BOT_ENABLED=true` to Vercel Production. Voice transcription also requires either the already configured `GOOGLE_API_KEY`/`GEMINI_API_KEY` or `OPENAI_API_KEY`.
4. Deploy the application.
5. The first authenticated **Connect Telegram** request verifies the bot username, sets commands and descriptions, configures the HTTPS webhook, and verifies it. `scripts/configure-telegram-bot.mjs` remains available as a manual recovery tool from a secure environment containing the production values.
6. In Opportunity Tracker settings, choose **Connect**, press Telegram's **Start** button, and submit one URL and one voice note.

Never commit the bot token, webhook secret, raw account-link token, or AI provider key. A duplicate webhook must receive HTTP 200 after its existing event is found so Telegram does not retry it indefinitely.
