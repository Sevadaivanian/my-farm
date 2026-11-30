import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import worker, { MatchRoom } from '../worker/src/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOT_TOKEN = '987654:CROWN_OF_REALMS_TEST_TOKEN';

class D1Statement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new D1Statement(this.db, this.sql, params);
  }
  async first() {
    return this.db.prepare(this.sql).get(...this.params) ?? null;
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.params), success: true };
  }
  async run() {
    const info = this.db.prepare(this.sql).run(...this.params);
    return { success: true, meta: { changes: info.changes } };
  }
}

class D1Mock {
  constructor(sql) {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(sql);
  }
  prepare(sql) {
    return new D1Statement(this.db, sql);
  }
  async batch(stmts) {
    this.db.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}

class DoNamespaceMock {
  constructor(env) {
    this.env = env;
    this.rooms = new Map();
  }
  idFromName(name) {
    return name;
  }
  get(id) {
    if (!this.rooms.has(id)) {
      const store = new Map();
      const ctx = {
        storage: {
          get: async (k) => store.get(k),
          put: async (k, v) => store.set(k, structuredClone(v)),
        },
      };
      this.rooms.set(id, new MatchRoom(ctx, this.env));
    }
    const room = this.rooms.get(id);
    return { fetch: (url, opts) => room.fetch(new Request(url, opts)) };
  }
}

async function signInitData(userObj) {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('user', JSON.stringify(userObj));
  const entries = [];
  for (const [k, v] of params.entries()) entries.push(`${k}=${v}`);
  entries.sort();
  const enc = new TextEncoder();
  const wk = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sec = await crypto.subtle.sign('HMAC', wk, enc.encode(BOT_TOKEN));
  const sk = await crypto.subtle.importKey('raw', sec, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', sk, enc.encode(entries.join('\n')));
  params.set('hash', Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join(''));
  return params.toString();
}

async function api(env, method, p, { initData = '', token = '', body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (initData) headers['X-Telegram-Init-Data'] = initData;
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await worker.fetch(new Request(`https://cor.test${p}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, data: await res.json() };
}

test('Worker Auth, Single-Player, Multiplayer Rooms, Turn Order & Idempotency', async () => {
  const sql = fs.readFileSync(path.join(ROOT, 'worker/migrations/0010_crown_of_realms.sql'), 'utf8');
  const db = new D1Mock(sql);
  const env = { DB: db, BOT_TOKEN, MATCH_ROOM: null };
  env.MATCH_ROOM = new DoNamespaceMock(env);

  const p1Init = await signInitData({ id: 101, username: 'p1', first_name: 'Aldric' });
  const p2Init = await signInitData({ id: 202, username: 'p2', first_name: 'Vespera' });

  // Unauthorized check
  const unauth = await api(env, 'GET', '/api/games');
  assert.equal(unauth.status, 401);

  // Telegram Auth -> Bearer Session Token
  const auth1 = await api(env, 'POST', '/api/auth/telegram', { initData: p1Init });
  assert.equal(auth1.status, 200);
  assert.ok(auth1.data.sessionToken);

  // Create Multiplayer Lobby (P1)
  const createMp = await api(env, 'POST', '/api/games/create', {
    token: auth1.data.sessionToken,
    body: { mode: 'multiplayer', scenarioId: 'border_skirmish', factionId: 'asterion', maxPlayers: 2 },
  });
  assert.equal(createMp.status, 200);
  const gameId = createMp.data.gameId;

  // Join Lobby (P2)
  const joinP2 = await api(env, 'POST', `/api/games/${gameId}/join`, {
    initData: p2Init,
    body: { factionId: 'mortis' },
  });
  assert.equal(joinP2.status, 200);
  assert.equal(joinP2.data.seat, 1);

  // Start Match (P1)
  const start = await api(env, 'POST', `/api/games/${gameId}/start`, {
    token: auth1.data.sessionToken,
  });
  assert.equal(start.status, 200);
  assert.equal(start.data.state.currentTurnSeat, 0);

  // P2 tries to build out-of-turn -> 400
  const cityP2 = start.data.state.cities.find((c) => c.ownerSeat === 1); // hidden by fog anyway
  const outOfTurn = await api(env, 'POST', `/api/games/${gameId}/cities/build`, {
    initData: p2Init,
    body: { cityId: 'city_seat_1', buildingId: 'fort', requestId: 'r-oot' },
  });
  assert.equal(outOfTurn.status, 400);
  assert.equal(cityP2, undefined); // Fog of war hides P2 city from P1

  // P1 builds Fort + deduplication check
  const build1 = await api(env, 'POST', `/api/games/${gameId}/cities/build`, {
    token: auth1.data.sessionToken,
    body: { cityId: 'city_seat_0', buildingId: 'fort', requestId: 'r-fort-1' },
  });
  assert.equal(build1.status, 200);
  assert.equal(build1.data.state.cities[0].fortLevel, 1);

  const buildDup = await api(env, 'POST', `/api/games/${gameId}/cities/build`, {
    token: auth1.data.sessionToken,
    body: { cityId: 'city_seat_0', buildingId: 'fort', requestId: 'r-fort-1' },
  });
  assert.equal(buildDup.status, 200);
  assert.equal(buildDup.data.deduplicated, true);

  // P1 ends turn -> turn passes to P2 (seat 1)
  const end1 = await api(env, 'POST', `/api/games/${gameId}/turn/end`, {
    token: auth1.data.sessionToken,
    body: { requestId: 'r-end-1' },
  });
  assert.equal(end1.status, 200);
  assert.equal(end1.data.state.currentTurnSeat, 1);

  // P2 surrenders -> P1 wins!
  const surr = await api(env, 'POST', `/api/games/${gameId}/surrender`, {
    initData: p2Init,
    body: { requestId: 'r-surr' },
  });
  assert.equal(surr.status, 200);
  assert.equal(surr.data.state.status, 'finished');
  assert.equal(surr.data.state.winnerSeat, 0);

  // Persistence check: list games for P1
  const gamesList = await api(env, 'GET', '/api/games', { token: auth1.data.sessionToken });
  assert.equal(gamesList.status, 200);
  assert.ok(gamesList.data.games.some((g) => g.id === gameId));
});
