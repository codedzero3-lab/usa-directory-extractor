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
4. Add the replacement credentials as Worker secrets and deploy:

   ```powershell
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   npx wrangler deploy
   ```

   Enter each value only at Wrangler's secure prompt. The Worker also requires the
   `RATE_LIMIT` KV binding defined in `wrangler.toml`.
5. Copy the deployed Worker URL and set `TELEGRAM_NOTIFY_ENDPOINT` in `index.html`
   to that URL followed by `/notify`, for example
   `https://usa-directory-telegram.<account>.workers.dev/notify`. Commit and push
   that change to publish the notification integration.

The Worker accepts only the app's origin and a fixed set of event types. SMS
summaries include the destination phone, send result, Textbelt ID, and failure
reason when present; they never include the message body or API key. The Worker
does not send visitor IP or device ID and limits notifications to 30 per client
IP per minute.
