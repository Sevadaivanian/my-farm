// Cloudflare Worker backend for "Моя Ферма" Telegram Mini App

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
  const dataCheckString = entries.join('\n');

  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const computed = toHex(await hmacSha256(secretKey, dataCheckString));
  if (computed !== hash) return null;

  const userRaw = params.get('user');
  if (!userRaw) return null;
  return {
    user: JSON.parse(userRaw),
    startParam: params.get('start_param') || '',
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'my-farm-api' });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'D1 database binding "DB" is not configured' }, 500);
    }

    // GET /api/leaderboard
    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT telegram_id, name, username, level, coins FROM players ORDER BY level DESC, coins DESC LIMIT 20'
      ).all();
      return jsonResponse({ ok: true, players: results || [] });
    }

    // GET /api/referrals
    if (url.pathname === '/api/referrals' && request.method === 'GET') {
      const initData = request.headers.get('X-Telegram-Init-Data') || '';
      const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      if (!verified) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);

      const tgId = String(verified.user.id);
      const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM players WHERE referrer_id = ?')
        .bind(tgId)
        .first();
      return jsonResponse({ ok: true, telegramId: tgId, referralCount: Number(countRow?.cnt || 0) });
    }

    // POST /api/sync
    if (url.pathname === '/api/sync' && request.method === 'POST') {
      const initData = request.headers.get('X-Telegram-Init-Data') || '';
      const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);

      if (!verified) {
        return jsonResponse({ ok: false, error: 'Invalid Telegram initData' }, 401);
      }

      const body = await request.json().catch(() => ({}));
      const tgId = String(verified.user.id);
      const name = verified.user.first_name || verified.user.username || 'Фермер';
      const username = verified.user.username || '';
      const now = Date.now();

      const existing = await env.DB.prepare('SELECT * FROM players WHERE telegram_id = ?')
        .bind(tgId)
        .first();

      // If client sends action='load' and server has a save, return server save
      if (body.mode === 'load') {
        if (existing) {
          return jsonResponse({
            ok: true,
            state: JSON.parse(existing.state_json),
          });
        }
        return jsonResponse({ ok: true, state: null });
      }

      const state = body.state;
      if (!state || typeof state !== 'object') {
        return jsonResponse({ ok: false, error: 'Missing state' }, 400);
      }

      const level = Math.max(1, Number(state.level) || 1);
      const xp = Math.max(0, Number(state.xp) || 0);
      const coins = Math.max(0, Number(state.coins) || 0);
      const rawRef = (verified.startParam || '').replace(/^ref_/, '');
      const referrerId = existing?.referrer_id || (rawRef && rawRef !== tgId ? rawRef : '');

      // Reward referrer once when a brand-new player joins via startapp=ref_<id>
      let referralBonus = 0;
      if (!existing && referrerId) {
        const refPlayer = await env.DB.prepare('SELECT coins, state_json FROM players WHERE telegram_id = ?')
          .bind(referrerId)
          .first();
        if (refPlayer) {
          const refState = JSON.parse(refPlayer.state_json);
          refState.coins = (Number(refState.coins) || 0) + 150;
          await env.DB.prepare('UPDATE players SET coins = ?, state_json = ?, updated_at = ? WHERE telegram_id = ?')
            .bind(refState.coins, JSON.stringify(refState), now, referrerId)
            .run();
        }
        referralBonus = 100;
        state.coins = (Number(state.coins) || 0) + referralBonus;
      }

      const stateJson = JSON.stringify(state);

      await env.DB.prepare(
        `INSERT INTO players (telegram_id, name, username, level, xp, coins, state_json, referrer_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(telegram_id) DO UPDATE SET
           name = excluded.name,
           username = excluded.username,
           level = excluded.level,
           xp = excluded.xp,
           coins = excluded.coins,
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      )
        .bind(tgId, name, username, level, xp, coins, stateJson, referrerId, now)
        .run();

      return jsonResponse({ ok: true, referralBonus });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
