const ALLOWED_ORIGIN = "https://codedzero3-lab.github.io";
const EVENTS = {
  site_opened: "Website opened",
  city_scan: "City scan started",
  state_scan: "State scan started",
  sms_sent: "SMS sent",
  sms_failed: "SMS failed"
};
const RATE_LIMITS = {
  notify: 30,
  text: 10,
  status: 60,
  overpass: 120
};
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
];

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Vary": "Origin"
  };
}

function jsonResponse(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

async function fetchWithTimeout(url, options, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function applyRateLimit(request, env, route, origin) {
  if (!env.RATE_LIMIT) {
    return jsonResponse({ ok: false, error: "Rate limit storage is not configured" }, 503, origin);
  }
  const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `api:${route}:${clientIp}`;
  const count = Number(await env.RATE_LIMIT.get(key) || 0);
  if (count >= RATE_LIMITS[route]) {
    return jsonResponse({ ok: false, error: "Rate limit exceeded" }, 429, origin);
  }
  await env.RATE_LIMIT.put(key, String(count + 1), { expirationTtl: 60 });
  return null;
}

async function readJson(request, origin) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return { response: jsonResponse({ ok: false, error: "JSON required" }, 415, origin) };
  }
  try {
    return { payload: await request.json() };
  } catch {
    return { response: jsonResponse({ ok: false, error: "Invalid JSON" }, 400, origin) };
  }
}

async function sendTelegram(payload, env, origin) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return jsonResponse({ ok: false, error: "Telegram is not configured" }, 503, origin);
  }
  const title = EVENTS[payload?.event];
  if (!title) {
    return jsonResponse({ ok: false, error: "Unsupported event" }, 400, origin);
  }
  const details = String(payload.details || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .slice(0, 250);
  const text = details ? `USA Contact Extractor: ${title}\n${details}` : `USA Contact Extractor: ${title}`;

  try {
    const response = await fetchWithTimeout(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text })
    });
    const result = await response.json();
    if (!response.ok || result.ok !== true) {
      return jsonResponse({ ok: false, error: "Telegram rejected the notification" }, 502, origin);
    }
    return jsonResponse({ ok: true }, 200, origin);
  } catch {
    return jsonResponse({ ok: false, error: "Telegram notification failed" }, 502, origin);
  }
}

async function sendTextbelt(payload, env, origin) {
  const phone = String(payload?.phone || "").trim();
  const message = String(payload?.message || "").trim();
  const key = String(payload?.key || "").trim();
  if (!phone || !message || !key) {
    return jsonResponse({ success: false, error: "Phone, message, and Textbelt API key are required" }, 400, origin);
  }
  if (phone.length > 40 || message.length > 1600 || key.length > 200) {
    return jsonResponse({ success: false, error: "Textbelt request exceeds allowed length" }, 400, origin);
  }

  try {
    const response = await fetchWithTimeout("https://textbelt.com/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, message, key })
    });
    const data = await response.json();
    return jsonResponse(data, response.ok ? 200 : 502, origin);
  } catch {
    return jsonResponse({ success: false, error: "Textbelt request failed" }, 502, origin);
  }
}

async function getTextbeltStatus(textId, origin) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(textId)) {
    return jsonResponse({ error: "Invalid Textbelt ID" }, 400, origin);
  }
  try {
    const response = await fetchWithTimeout(`https://textbelt.com/status/${encodeURIComponent(textId)}`, {});
    const data = await response.json();
    return jsonResponse(data, response.ok ? 200 : 502, origin);
  } catch {
    return jsonResponse({ error: "Textbelt status request failed" }, 502, origin);
  }
}

async function queryOverpass(payload, origin) {
  const query = String(payload?.query || "").trim();
  if (!query || query.length > 50000) {
    return jsonResponse({ error: "A valid Overpass query is required" }, 400, origin);
  }

  let lastError = "Overpass endpoints are unavailable";
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetchWithTimeout(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query)
      });
      if (!response.ok) {
        lastError = `Overpass returned HTTP ${response.status}`;
        continue;
      }
      const data = await response.json();
      return jsonResponse(data, 200, origin);
    } catch {
      lastError = "Overpass network request failed";
    }
  }
  return jsonResponse({ error: lastError }, 502, origin);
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
          ...corsHeaders(ALLOWED_ORIGIN),
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ ok: true }, 200, ALLOWED_ORIGIN);
    }
    if (!env.API_WORKER_TOKEN) {
      return jsonResponse({ ok: false, error: "Worker access is not configured" }, 503, ALLOWED_ORIGIN);
    }
    if (request.headers.get("Authorization") !== `Bearer ${env.API_WORKER_TOKEN}`) {
      return jsonResponse({ ok: false, error: "Unauthorized" }, 401, ALLOWED_ORIGIN);
    }

    let route;
    if (request.method === "POST" && url.pathname === "/notify") route = "notify";
    else if (request.method === "POST" && url.pathname === "/text") route = "text";
    else if (request.method === "POST" && url.pathname === "/overpass") route = "overpass";
    else if (request.method === "GET" && url.pathname.startsWith("/status/")) route = "status";
    else return jsonResponse({ ok: false, error: "Not found" }, 404, ALLOWED_ORIGIN);

    const limited = await applyRateLimit(request, env, route, ALLOWED_ORIGIN);
    if (limited) return limited;

    if (route === "status") {
      return getTextbeltStatus(url.pathname.slice("/status/".length), ALLOWED_ORIGIN);
    }

    const parsed = await readJson(request, ALLOWED_ORIGIN);
    if (parsed.response) return parsed.response;
    if (route === "notify") return sendTelegram(parsed.payload, env, ALLOWED_ORIGIN);
    if (route === "text") return sendTextbelt(parsed.payload, env, ALLOWED_ORIGIN);
    return queryOverpass(parsed.payload, ALLOWED_ORIGIN);
  }
};
