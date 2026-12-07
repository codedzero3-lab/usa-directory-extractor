# Telegram notification Worker

The GitHub Pages app is static, so its Telegram bot token must stay in this
Worker's secrets rather than in `index.html`.

1. Revoke the previously exposed bot token with [@BotFather](https://t.me/BotFather)
   and create a replacement. Do not put the replacement token in this repository
   or send it in chat.
2. Install Node.js and Wrangler, then sign in to the Cloudflare account that will
   host the Worker:

   ```powershell
   npx wrangler login
   npx wrangler kv namespace create RATE_LIMIT
   ```

3. Copy the KV namespace ID from the command output into `wrangler.toml`, replacing
   `REPLACE_WITH_RATE_LIMIT_NAMESPACE_ID`.
4. Add the replacement Telegram credentials and a separate random access token
   as Worker secrets, then deploy:

   ```powershell
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   npx wrangler secret put API_WORKER_TOKEN
   npx wrangler deploy
   ```

   Enter each value only at Wrangler's secure prompt. Use a unique random value
   for `API_WORKER_TOKEN` (not the Telegram bot token), then enter that same
   value in Box 2's **Private Worker Access Token** field. The app stores it
   only in that browser's local storage and sends it in an HTTPS authorization
   header. Textbelt keys are supplied by the app and are not stored in Worker
   secrets. The Worker also requires the `RATE_LIMIT` KV binding defined in
   `wrangler.toml`.
5. Copy the deployed Worker origin, for example
   `https://usa-directory-telegram.<account>.workers.dev`, into Box 2's
   **Private API Worker URL** field, enter the access token, and click
   **Save URL**. Both settings are stored only in that browser's local storage.

The Worker accepts requests only from the app's origin and requires the private
access token on every API route except `/health`; CORS is not used as
authentication. Its `/text` and
`/status/{textId}` routes relay Textbelt calls; `/overpass` retries the map query
through Overpass servers if direct browser requests fail; and `/notify` sends
fixed event summaries through Telegram. SMS summaries include the destination
phone, send result, Textbelt ID, and failure reason when present, but not the
message body or API key. Per-client-IP limits are 30 Telegram notifications,
10 SMS sends, 60 status checks, and 120 Overpass requests per minute.
