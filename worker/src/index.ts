// Cloudflare Worker API Gateway for Crown of Realms (TypeScript + D1 + Durable Objects)
import { ARTIFACTS, ARTIFACT_SETS } from '../../shared/core/artifacts.js';
import { CREATURE_LIST } from '../../shared/core/creatures.js';
import { FACTIONS, HERO_TEMPLATES } from '../../shared/core/factions.js';
import { RESOURCES } from '../../shared/core/resources.js';
import { SKILLS } from '../../shared/core/skills.js';
import { SPELLS } from '../../shared/core/spells.js';
import { CAMPAIGNS, SCENARIOS } from '../../shared/engine/scenarios.js';
import { type Env, MatchRoom } from './durable_objects/MatchRoom.ts';

export { MatchRoom };

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Telegram-Init-Data',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

async function hmacSha256(keyBytes: BufferSource, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

export async function verifyTelegramInitData(initData: string, botToken: string): Promise<{ user: any } | null> {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  const entries: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k !== 'hash') entries.push(`${k}=${v}`);
  }
  entries.sort();
  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const computed = toHex(await hmacSha256(secretKey, entries.join('\n')));
  if (computed !== hash) return null;
  const userRaw = params.get('user');
  if (!userRaw) return null;
  return { user: JSON.parse(userRaw) };
}

async function authenticateRequest(request: Request, env: Env): Promise<{ id: number; telegram_id: string; username: string; display_name: string } | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare(
      `SELECT u.id, u.telegram_id, u.username, u.display_name
       FROM user_sessions s JOIN users u ON s.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    ).bind(tokenHash, Date.now()).first<any>();
    if (row) return row;
  }

  const initData = request.headers.get('X-Telegram-Init-Data') || '';
  const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN || '');
  if (!verified) return null;

  const tgId = String(verified.user.id);
  const username = String(verified.user.username || '');
  const displayName = String(verified.user.first_name || username || 'Commander').slice(0, 32);
  const now = Date.now();

  let user = await env.DB.prepare('SELECT id, telegram_id, username, display_name FROM users WHERE telegram_id = ?')
    .bind(tgId).first<any>();
  if (!user) {
    await env.DB.prepare(
      'INSERT INTO users (telegram_id, username, display_name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(tgId, username, displayName, now, now).run();
    user = await env.DB.prepare('SELECT id, telegram_id, username, display_name FROM users WHERE telegram_id = ?')
      .bind(tgId).first<any>();
  } else {
    await env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(now, user.id).run();
  }
  return user;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'crown-of-realms-api', serverTime: Date.now() });
    }

    if (url.pathname === '/api/catalog') {
      return jsonResponse({
        ok: true,
        factions: FACTIONS,
        creaturesCount: CREATURE_LIST.length,
        heroTemplates: HERO_TEMPLATES,
        resources: RESOURCES,
        skills: SKILLS,
        spells: SPELLS,
        artifacts: ARTIFACTS,
        artifactSets: ARTIFACT_SETS,
        scenarios: SCENARIOS,
        campaigns: CAMPAIGNS,
      });
    }

    if (url.pathname === '/api/auth/telegram' && request.method === 'POST') {
      const user = await authenticateRequest(request, env);
      if (!user) return jsonResponse({ ok: false, error: 'Неверная подпись Telegram initData' }, 401);
      const rawToken = crypto.randomUUID() + '_' + toHex(crypto.getRandomValues(new Uint8Array(16)));
      const tokenHash = await sha256Hex(rawToken);
      const now = Date.now();
      await env.DB.prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
        .bind(tokenHash, user.id, now + 7 * 24 * 3600 * 1000, now).run();
      return jsonResponse({ ok: true, sessionToken: rawToken, user });
    }

    const user = await authenticateRequest(request, env);
    if (!user) {
      return jsonResponse({ ok: false, error: 'Unauthorized: требуется Telegram initData или сессия' }, 401);
    }

    if (url.pathname === '/api/players/me') {
      const { results: games } = await env.DB.prepare(
        `SELECT g.id, g.mode, g.scenario_id, g.status, g.current_day, gp.seat, gp.faction_id
         FROM game_players gp JOIN games g ON gp.game_id = g.id
         WHERE gp.user_id = ? ORDER BY g.updated_at DESC LIMIT 20`
      ).bind(user.id).all();
      return jsonResponse({ ok: true, user, games: games || [] });
    }

    if (url.pathname === '/api/games' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT g.id, g.mode, g.scenario_id, g.status, g.current_day, g.current_turn_seat, g.updated_at, gp.seat, gp.faction_id
         FROM game_players gp JOIN games g ON gp.game_id = g.id
         WHERE gp.user_id = ? ORDER BY g.updated_at DESC LIMIT 20`
      ).bind(user.id).all();
      return jsonResponse({ ok: true, games: results || [] });
    }

    if (url.pathname === '/api/games/create' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as any;
      const mode = body.mode === 'multiplayer' ? 'multiplayer' : 'single';
      const scenarioId = body.scenarioId || 'border_skirmish';
      const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
      const factionId = FACTIONS[body.factionId] ? body.factionId : 'asterion';
      const maxPlayers = Math.max(2, Math.min(8, Number(body.maxPlayers || scenario.maxPlayers || 2)));
      const gameId = `cor_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const mapId = `map_${gameId}`;
      const now = Date.now();

      const players = [{ seat: 0, userId: user.id, factionId, isAi: false }];
      if (mode === 'single') {
        const aiFactions = Object.keys(FACTIONS).filter((f) => f !== factionId);
        for (let s = 1; s < maxPlayers; s++) {
          players.push({ seat: s, userId: null as any, factionId: aiFactions[(s - 1) % aiFactions.length], isAi: true });
        }
      }

      const status = mode === 'single' ? 'active' : 'lobby';
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO games (id, mode, scenario_id, map_id, status, current_day, current_turn_seat, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, 0, 1, ?, ?)`
        ).bind(gameId, mode, scenario.id, mapId, status, now, now),
        ...players.map((p) =>
          env.DB.prepare(
            `INSERT INTO game_players (game_id, seat, user_id, is_ai, ai_difficulty, faction_id, status)
             VALUES (?, ?, ?, ?, ?, ?, 'active')`
          ).bind(gameId, p.seat, p.userId ?? null, p.isAi ? 1 : 0, body.difficulty || 'normal', p.factionId)
        ),
      ]);

      if (mode === 'single') {
        const stub = env.MATCH_ROOM.get(env.MATCH_ROOM.idFromName(gameId));
        const initRes = await stub.fetch('https://match-room/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gameId,
            mode,
            scenarioId: scenario.id,
            mapSize: scenario.size,
            hasUnderground: scenario.hasUnderground,
            difficulty: body.difficulty || 'normal',
            seed: Math.floor(now % 1000000),
            players,
            seat: 0,
          }),
        });
        const initData = (await initRes.json()) as any;
        return jsonResponse({ ok: true, gameId, status, state: initData.state });
      }

      return jsonResponse({ ok: true, gameId, status, seat: 0 });
    }

    // Match-scoped routes: /api/games/:gameId/...
    const match = url.pathname.match(/^\/api\/games\/([a-zA-Z0-9_-]+)\/(.+)$/);
    if (match) {
      const [, gameId, subPath] = match;

      if (subPath === 'join' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as any;
        const game = await env.DB.prepare('SELECT * FROM games WHERE id = ?').bind(gameId).first<any>();
        if (!game || game.status !== 'lobby') return jsonResponse({ ok: false, error: 'Комната недоступна' }, 400);
        const existing = await env.DB.prepare('SELECT seat FROM game_players WHERE game_id = ? AND user_id = ?')
          .bind(gameId, user.id).first<any>();
        if (existing) return jsonResponse({ ok: true, gameId, seat: existing.seat });

        const { results: taken } = await env.DB.prepare('SELECT seat FROM game_players WHERE game_id = ?').bind(gameId).all<any>();
        const nextSeat = (taken || []).length;
        if (nextSeat >= 8) return jsonResponse({ ok: false, error: 'Комната заполнена (макс. 8 игроков)' }, 400);
        const factionId = FACTIONS[body.factionId] ? body.factionId : 'mortis';
        await env.DB.prepare(
          `INSERT INTO game_players (game_id, seat, user_id, is_ai, faction_id, status) VALUES (?, ?, ?, 0, ?, 'active')`
        ).bind(gameId, nextSeat, user.id, factionId).run();
        return jsonResponse({ ok: true, gameId, seat: nextSeat });
      }

      const member = await env.DB.prepare('SELECT seat FROM game_players WHERE game_id = ? AND user_id = ?')
        .bind(gameId, user.id).first<any>();
      if (!member) return jsonResponse({ ok: false, error: 'Вы не являетесь участником этой партии' }, 403);

      const stub = env.MATCH_ROOM.get(env.MATCH_ROOM.idFromName(gameId));

      if (subPath === 'start' && request.method === 'POST') {
        const game = await env.DB.prepare('SELECT * FROM games WHERE id = ?').bind(gameId).first<any>();
        if (!game) return jsonResponse({ ok: false, error: 'Партия не найдена' }, 404);
        const scenario = SCENARIOS.find((s) => s.id === game.scenario_id) || SCENARIOS[0];
        const { results: gpRows } = await env.DB.prepare('SELECT * FROM game_players WHERE game_id = ? ORDER BY seat ASC')
          .bind(gameId).all<any>();
        const players = (gpRows || []).map((r) => ({
          seat: r.seat,
          userId: r.user_id,
          factionId: r.faction_id,
          isAi: Boolean(r.is_ai),
        }));
        const initRes = await stub.fetch('https://match-room/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gameId,
            mode: game.mode,
            scenarioId: scenario.id,
            mapSize: scenario.size,
            hasUnderground: scenario.hasUnderground,
            seed: Date.now() % 1000000,
            players,
            seat: member.seat,
          }),
        });
        const data = await initRes.json();
        return jsonResponse(data, initRes.status);
      }

      const forwardUrl = new URL(`https://match-room/${subPath}`);
      forwardUrl.searchParams.set('seat', String(member.seat));

      let forwardBody: string | undefined;
      if (request.method === 'POST') {
        const rawBody = (await request.json().catch(() => ({}))) as any;
        forwardBody = JSON.stringify({ ...rawBody, seat: member.seat });
      }
      const doRes = await stub.fetch(forwardUrl.toString(), {
        method: request.method,
        headers: { 'Content-Type': 'application/json' },
        body: forwardBody,
      });
      const out = await doRes.json();
      return jsonResponse(out, doRes.status);
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404);
  },
};
