// Cloudflare Worker backend for "Покоритель мира" (World Conqueror Strategy)

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  const entries = [];
  for (const [k, v] of params.entries()) {
    if (k !== 'hash') entries.push(`${k}=${v}`);
  }
  entries.sort();
  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const computed = toHex(await hmacSha256(secretKey, entries.join('\n')));
  if (computed !== hash) return null;
  const userRaw = params.get('user');
  return userRaw ? { user: JSON.parse(userRaw) } : null;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const now = Date.now();

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'world-conqueror-api', serverTime: now });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'D1 database binding "DB" is not configured' }, 500);
    }

    // GET /api/empire/leaderboard
    if (url.pathname === '/api/empire/leaderboard' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT telegram_id, name, username, country_id, provinces_count, army_power, coins
         FROM empire_players
         ORDER BY provinces_count DESC, army_power DESC, coins DESC LIMIT 25`
      ).all().catch(() => ({ results: [] }));
      return jsonResponse({ ok: true, players: results || [] });
    }

    const initData = request.headers.get('X-Telegram-Init-Data') || '';
    const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
    if (!verified) {
      return jsonResponse({ ok: false, error: 'Invalid Telegram initData' }, 401);
    }

    const tgId = String(verified.user.id);
    const name = verified.user.first_name || verified.user.username || 'Правитель';
    const username = verified.user.username || '';

    // GET /api/empire/state
    if (url.pathname === '/api/empire/state' && request.method === 'GET') {
      const row = await env.DB.prepare('SELECT state_json FROM empire_players WHERE telegram_id = ?')
        .bind(tgId).first().catch(() => null);
      return jsonResponse({ ok: true, state: row ? JSON.parse(row.state_json) : null });
    }

    // POST /api/empire/save
    if (url.pathname === '/api/empire/save' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const st = body.state;
      if (!st || !st.countryId) return jsonResponse({ ok: false, error: 'Invalid state' }, 400);

      const provincesCount = Object.keys(st.owned || {}).length;
      const armyPower = Math.max(0, Number(body.armyPower) || 0);
      const coins = Math.max(0, Math.floor(Number(st.coins) || 0));

      await env.DB.prepare(
        `INSERT INTO empire_players (telegram_id, name, username, country_id, provinces_count, army_power, coins, state_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(telegram_id) DO UPDATE SET
           name = excluded.name,
           username = excluded.username,
           country_id = excluded.country_id,
           provinces_count = excluded.provinces_count,
           army_power = excluded.army_power,
           coins = excluded.coins,
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      ).bind(tgId, name, username, String(st.countryId), provincesCount, armyPower, coins, JSON.stringify(st), now).run();

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
