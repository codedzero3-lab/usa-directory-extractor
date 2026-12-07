const ALLOWED_ORIGIN = "https://codedzero3-lab.github.io";
const EVENTS = {
  site_opened: "Website opened",
  city_scan: "City scan started",
  state_scan: "State scan started",
  sms_sent: "SMS sent",
  sms_failed: "SMS failed"
};
const RATE_LIMIT_PREFIX = "telegram-notify";
const RATE_LIMIT_PER_MINUTE = 30;

function jsonResponse(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ ok: true }, 200, ALLOWED_ORIGIN);
    }
    if (request.method !== "POST" || url.pathname !== "/notify") {
      return jsonResponse({ ok: false, error: "Not found" }, 404, ALLOWED_ORIGIN);
    }
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.RATE_LIMIT) {
      return jsonResponse({ ok: false, error: "Notification service is not configured" }, 503, ALLOWED_ORIGIN);
    }
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return jsonResponse({ ok: false, error: "JSON required" }, 415, ALLOWED_ORIGIN);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse({ ok: false, error: "Invalid JSON" }, 400, ALLOWED_ORIGIN);
    }

    const title = EVENTS[payload?.event];
    if (!title) {
      return jsonResponse({ ok: false, error: "Unsupported event" }, 400, ALLOWED_ORIGIN);
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const rateLimitKey = `${RATE_LIMIT_PREFIX}:${clientIp}`;
    const requestCount = Number(await env.RATE_LIMIT.get(rateLimitKey) || 0);
    if (requestCount >= RATE_LIMIT_PER_MINUTE) {
      return jsonResponse({ ok: false, error: "Notification rate limit exceeded" }, 429, ALLOWED_ORIGIN);
    }
    await env.RATE_LIMIT.put(rateLimitKey, String(requestCount + 1), { expirationTtl: 60 });
    const details = String(payload.details || "")
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .slice(0, 120);
    const text = details ? `USA Contact Extractor: ${title}\n${details}` : `USA Contact Extractor: ${title}`;

    let telegramResponse;
    try {
      telegramResponse = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text })
      });
    } catch {
      return jsonResponse({ ok: false, error: "Telegram is unreachable" }, 502, ALLOWED_ORIGIN);
    }

    let telegramResult;
    try {
      telegramResult = await telegramResponse.json();
    } catch {
      return jsonResponse({ ok: false, error: "Telegram returned an invalid response" }, 502, ALLOWED_ORIGIN);
    }
    if (!telegramResponse.ok || telegramResult.ok !== true) {
      return jsonResponse({ ok: false, error: "Telegram rejected the notification" }, 502, ALLOWED_ORIGIN);
    }
    return jsonResponse({ ok: true }, 200, ALLOWED_ORIGIN);
  }
};
