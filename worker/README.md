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
4. Add the replacement Telegram credentials as Worker secrets and deploy:

   ```powershell
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   npx wrangler deploy
   ```

   Enter each value only at Wrangler's secure prompt. `TEXTBELT_API_KEY` is
   optional; to store it privately, run `npx wrangler secret put TEXTBELT_API_KEY`
   and enter the key at Wrangler's prompt. If omitted, the app's Textbelt key
   field is forwarded over HTTPS to this Worker and then directly to Textbelt.
   The Worker does not log request bodies. The Worker also requires the
   `RATE_LIMIT` KV binding defined in `wrangler.toml`.
5. Copy the deployed Worker origin, for example
   `https://usa-directory-telegram.<account>.workers.dev`, into Box 2's
   **Private API Worker URL** field and click **Save URL**. This setting is stored
   only in that browser's local storage.

The Worker accepts requests only from the app's origin. Its `/text` and
`/status/{textId}` routes relay Textbelt calls; `/overpass` retries the map query
through Overpass servers if direct browser requests fail; and `/notify` sends
fixed event summaries through Telegram. SMS summaries include the destination
phone, send result, Textbelt ID, and failure reason when present, but not the
message body or API key. Per-client-IP limits are 30 Telegram notifications,
10 SMS sends, 60 status checks, and 120 Overpass requests per minute.
