// Durable Object MatchRoom: single-writer authoritative match state, Fog of War & persistence
import { getMarketExchangeCost } from '../../../shared/core/resources.js';
import { runAiBattleTurn } from '../../../shared/engine/ai_engine.js';
import { buildInCity, recruitCreature, upgradeArmyStack } from '../../../shared/engine/city_economy.js';
import { executeBattleAction } from '../../../shared/engine/hex_battle.js';
import {
  checkMatchVictory,
  createMatchState,
  endPlayerTurn,
  moveHeroOnMap,
  projectStateForSeat,
  resolveFinishedBattle,
} from '../../../shared/engine/match_engine.js';

export interface Env {
  DB: D1Database;
  BOT_TOKEN?: string;
  MATCH_ROOM: DurableObjectNamespace;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export class MatchRoom {
  private ctx: DurableObjectState;
  private env: Env;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  private async loadState(): Promise<any | null> {
    return (await this.ctx.storage.get('match_state')) ?? null;
  }

  private async persistState(state: any, actorSeat: number, eventType: string, payload: unknown, requestId?: string): Promise<void> {
    await this.ctx.storage.put('match_state', state);
    if (requestId) {
      const seen = ((await this.ctx.storage.get('seen_requests')) as string[] | undefined) || [];
      seen.push(requestId);
      if (seen.length > 200) seen.shift();
      await this.ctx.storage.put('seen_requests', seen);
    }

    const now = Date.now();
    const stateJson = JSON.stringify(state);
    await this.env.DB.batch([
      this.env.DB.prepare(
        `UPDATE games SET status = ?, current_day = ?, current_turn_seat = ?, version = ?, winner_seat = ?, updated_at = ? WHERE id = ?`
      ).bind(state.status, state.day, state.currentTurnSeat, state.version, state.winnerSeat ?? null, now, state.gameId),
      this.env.DB.prepare(
        `INSERT INTO game_state (game_id, version, state_json, checksum, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(game_id) DO UPDATE SET version = excluded.version, state_json = excluded.state_json, updated_at = excluded.updated_at`
      ).bind(state.gameId, state.version, stateJson, String(stateJson.length), now),
      this.env.DB.prepare(
        `INSERT INTO game_events (game_id, version, actor_seat, event_type, payload_json, request_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(state.gameId, state.version, actorSeat, eventType, JSON.stringify(payload), requestId || null, now),
    ]).catch(() => {});
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? ((await request.json().catch(() => ({}))) as any) : {};
    const seat = Number(body.seat ?? url.searchParams.get('seat') ?? 0);
    const requestId = body.requestId ? String(body.requestId) : undefined;

    if (url.pathname === '/init' && request.method === 'POST') {
      const state = createMatchState(body);
      await this.persistState(state, 0, 'match_init', { scenarioId: state.scenarioId }, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    const state = await this.loadState();
    if (!state) return json({ ok: false, error: 'Партия не инициализирована' }, 404);

    if (url.pathname === '/state' && request.method === 'GET') {
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (requestId) {
      const seen = ((await this.ctx.storage.get('seen_requests')) as string[] | undefined) || [];
      if (seen.includes(requestId)) {
        return json({ ok: true, deduplicated: true, state: projectStateForSeat(state, seat) });
      }
    }

    if (url.pathname === '/heroes/move' && request.method === 'POST') {
      const res = moveHeroOnMap(state, seat, body.heroId, body.path);
      if (!res.ok) return json(res, 400);
      await this.persistState(state, seat, 'hero_move', res.events, requestId);
      return json({ ok: true, events: res.events, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/cities/build' && request.method === 'POST') {
      if (state.currentTurnSeat !== seat) return json({ ok: false, error: 'Сейчас не ваш ход' }, 400);
      const city = state.cities.find((c: any) => c.id === body.cityId && c.ownerSeat === seat);
      if (!city) return json({ ok: false, error: 'Город не найден' }, 404);
      const res = buildInCity(city, body.buildingId, state.resources[seat]);
      if (!res.ok) return json(res, 400);
      state.version += 1;
      await this.persistState(state, seat, 'city_build', { cityId: city.id, buildingId: body.buildingId }, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/cities/recruit' && request.method === 'POST') {
      if (state.currentTurnSeat !== seat) return json({ ok: false, error: 'Сейчас не ваш ход' }, 400);
      const city = state.cities.find((c: any) => c.id === body.cityId && c.ownerSeat === seat);
      if (!city) return json({ ok: false, error: 'Город не найден' }, 404);
      const hero = state.heroes.find((h: any) => h.id === body.heroId && h.ownerSeat === seat);
      const targetArmy = hero ? hero.army : city.garrison;
      const res = recruitCreature(city, targetArmy, body.creatureId, body.count, state.resources[seat]);
      if (!res.ok) return json(res, 400);
      state.version += 1;
      await this.persistState(state, seat, 'city_recruit', res, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/cities/upgrade-stack' && request.method === 'POST') {
      if (state.currentTurnSeat !== seat) return json({ ok: false, error: 'Сейчас не ваш ход' }, 400);
      const city = state.cities.find((c: any) => c.id === body.cityId && c.ownerSeat === seat);
      if (!city) return json({ ok: false, error: 'Город не найден' }, 404);
      const hero = state.heroes.find((h: any) => h.id === body.heroId && h.ownerSeat === seat);
      const targetArmy = hero ? hero.army : city.garrison;
      const res = upgradeArmyStack(city, targetArmy, Number(body.slotIdx), state.resources[seat]);
      if (!res.ok) return json(res, 400);
      state.version += 1;
      await this.persistState(state, seat, 'city_upgrade_stack', { slotIdx: body.slotIdx }, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/market/trade' && request.method === 'POST') {
      if (state.currentTurnSeat !== seat) return json({ ok: false, error: 'Сейчас не ваш ход' }, 400);
      const marketCount = state.cities.filter((c: any) => c.ownerSeat === seat && c.buildings.includes('market')).length;
      if (marketCount === 0) return json({ ok: false, error: 'Постройте Рынок хотя бы в одном городе' }, 400);
      const rate = getMarketExchangeCost(body.fromRes, body.toRes, marketCount);
      const times = Math.max(1, Math.floor(Number(body.times || 1)));
      if (!rate) return json({ ok: false, error: 'Некорректный обмен' }, 400);
      const wallet = state.resources[seat];
      if ((wallet[body.fromRes] || 0) < rate.giveAmount * times) {
        return json({ ok: false, error: 'Недостаточно ресурсов' }, 400);
      }
      wallet[body.fromRes] -= rate.giveAmount * times;
      wallet[body.toRes] = (wallet[body.toRes] || 0) + rate.receiveAmount * times;
      state.version += 1;
      await this.persistState(state, seat, 'market_trade', { from: body.fromRes, to: body.toRes, times }, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/battles/action' && request.method === 'POST') {
      const battle = state.activeBattle;
      if (!battle) return json({ ok: false, error: 'Нет активного сражения' }, 400);
      const side = battle.context?.attackerSeat === seat ? 'attacker' : 'defender';
      const res = executeBattleAction(battle, side, body.action || {});
      if (!res.ok) return json(res, 400);

      // Run AI defender if neutral or AI player
      const defSeat = battle.context?.defenderSeat;
      const defIsAi = defSeat === undefined || state.players.find((p: any) => p.seat === defSeat)?.isAi;
      if (!battle.winner && defIsAi) {
        const actor = battle.stacks.find((s: any) => s.uid === battle.activeUid);
        if (actor && actor.side === 'defender') {
          runAiBattleTurn(battle, 'defender');
        }
      }
      if (battle.winner) {
        resolveFinishedBattle(state);
      }
      state.version += 1;
      await this.persistState(state, seat, 'battle_action', body.action, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/turn/end' && request.method === 'POST') {
      const res = endPlayerTurn(state, seat);
      if (!res.ok) return json(res, 400);
      await this.persistState(state, seat, 'turn_end', { day: state.day, nextSeat: state.currentTurnSeat }, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    if (url.pathname === '/surrender' && request.method === 'POST') {
      const p = state.players.find((pl: any) => pl.seat === seat);
      if (p) p.status = 'eliminated';
      checkMatchVictory(state);
      state.version += 1;
      await this.persistState(state, seat, 'surrender', {}, requestId);
      return json({ ok: true, state: projectStateForSeat(state, seat) });
    }

    return json({ ok: false, error: 'Неизвестный маршрут комнаты' }, 404);
  }
}
