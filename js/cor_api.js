// Frontend API client for Crown of Realms (Cloudflare Worker + Local Preview fallback outside Telegram)
import { getMarketExchangeCost } from '../shared/core/resources.js';
import { runAiBattleTurn } from '../shared/engine/ai_engine.js';
import { buildInCity, recruitCreature, upgradeArmyStack } from '../shared/engine/city_economy.js';
import { executeBattleAction } from '../shared/engine/hex_battle.js';
import {
  createMatchState,
  endPlayerTurn,
  moveHeroOnMap,
  projectStateForSeat,
  resolveFinishedBattle,
} from '../shared/engine/match_engine.js';
import { SCENARIOS } from '../shared/engine/scenarios.js';

export const API_BASE_URL = 'https://small-block-af75.sevadaivanian.workers.dev';
const LOCAL_GAMES_KEY = 'cor_local_matches_v1';

function getInitData() {
  return window.Telegram?.WebApp?.initData || '';
}

function makeReqId() {
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// Local engine used ONLY when opened in a regular browser outside Telegram
class LocalMatchManager {
  constructor() {
    this.matches = {};
    try {
      const raw = localStorage.getItem(LOCAL_GAMES_KEY);
      if (raw) this.matches = JSON.parse(raw);
    } catch {
      this.matches = {};
    }
  }
  save() {
    try {
      localStorage.setItem(LOCAL_GAMES_KEY, JSON.stringify(this.matches));
    } catch {
      // ignore storage quota errors
    }
  }
  listGames() {
    return Object.values(this.matches).map((m) => ({
      id: m.gameId,
      mode: m.mode,
      scenario_id: m.scenarioId,
      status: m.status,
      current_day: m.day,
      faction_id: m.players[0].factionId,
    }));
  }
  createGame({ mode = 'single', scenarioId = 'border_skirmish', factionId = 'asterion', difficulty = 'normal' }) {
    const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
    const gameId = `local_${Date.now().toString(36)}`;
    const state = createMatchState({
      gameId,
      mode,
      scenarioId: scenario.id,
      mapSize: scenario.size,
      hasUnderground: scenario.hasUnderground,
      difficulty,
      seed: Date.now() % 1000000,
      players: [
        { seat: 0, userId: 'local', factionId, isAi: false },
        { seat: 1, userId: null, factionId: factionId === 'mortis' ? 'asterion' : 'mortis', isAi: true },
      ],
    });
    this.matches[gameId] = state;
    this.save();
    return { ok: true, gameId, state: projectStateForSeat(state, 0) };
  }
  getState(gameId) {
    const m = this.matches[gameId];
    if (!m) return { ok: false, error: 'Партия не найдена' };
    return { ok: true, state: projectStateForSeat(m, 0) };
  }
  action(gameId, subPath, body) {
    const state = this.matches[gameId];
    if (!state) return { ok: false, error: 'Партия не найдена' };
    if (subPath === 'heroes/move') {
      const res = moveHeroOnMap(state, 0, body.heroId, body.path);
      if (!res.ok) return res;
    } else if (subPath === 'cities/build') {
      const city = state.cities.find((c) => c.id === body.cityId && c.ownerSeat === 0);
      const res = buildInCity(city, body.buildingId, state.resources[0]);
      if (!res.ok) return res;
    } else if (subPath === 'cities/recruit') {
      const city = state.cities.find((c) => c.id === body.cityId && c.ownerSeat === 0);
      const hero = state.heroes.find((h) => h.id === body.heroId && h.ownerSeat === 0);
      const res = recruitCreature(city, hero ? hero.army : city.garrison, body.creatureId, body.count, state.resources[0]);
      if (!res.ok) return res;
    } else if (subPath === 'cities/upgrade-stack') {
      const city = state.cities.find((c) => c.id === body.cityId && c.ownerSeat === 0);
      const hero = state.heroes.find((h) => h.id === body.heroId && h.ownerSeat === 0);
      const res = upgradeArmyStack(city, hero ? hero.army : city.garrison, body.slotIdx, state.resources[0]);
      if (!res.ok) return res;
    } else if (subPath === 'market/trade') {
      const rate = getMarketExchangeCost(body.fromRes, body.toRes, 1);
      if (!rate || state.resources[0][body.fromRes] < rate.giveAmount) return { ok: false, error: 'Недостаточно ресурсов' };
      state.resources[0][body.fromRes] -= rate.giveAmount;
      state.resources[0][body.toRes] += rate.receiveAmount;
    } else if (subPath === 'battles/action') {
      const res = executeBattleAction(state.activeBattle, 'attacker', body.action);
      if (!res.ok) return res;
      if (!state.activeBattle.winner) runAiBattleTurn(state.activeBattle, 'defender');
      if (state.activeBattle.winner) resolveFinishedBattle(state);
    } else if (subPath === 'turn/end') {
      const res = endPlayerTurn(state, 0);
      if (!res.ok) return res;
    }
    this.save();
    return { ok: true, state: projectStateForSeat(state, 0) };
  }
}

const localMgr = new LocalMatchManager();
let cachedSessionToken = '';

async function request(method, path, body = null) {
  const initData = getInitData();
  if (!initData) {
    if (path === '/api/games' && method === 'GET') return { ok: true, games: localMgr.listGames() };
    if (path === '/api/games/create' && method === 'POST') return localMgr.createGame(body || {});
    const m = path.match(/^\/api\/games\/([^/]+)\/(.+)$/);
    if (m) {
      if (m[2] === 'state' && method === 'GET') return localMgr.getState(m[1]);
      return localMgr.action(m[1], m[2], body || {});
    }
  }

  const headers = { 'X-Telegram-Init-Data': initData };
  if (cachedSessionToken) headers['Authorization'] = `Bearer ${cachedSessionToken}`;
  if (method === 'POST') headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify({ requestId: makeReqId(), ...(body || {}) }) : undefined,
  });
  return res.json();
}

export const corApi = {
  async authenticate() {
    if (!getInitData()) return { ok: true, localPreview: true };
    const res = await request('POST', '/api/auth/telegram', {});
    if (res.ok && res.sessionToken) cachedSessionToken = res.sessionToken;
    return res;
  },
  listGames: () => request('GET', '/api/games'),
  createGame: (opts) => request('POST', '/api/games/create', opts),
  joinGame: (gameId, factionId) => request('POST', `/api/games/${gameId}/join`, { factionId }),
  startGame: (gameId) => request('POST', `/api/games/${gameId}/start`, {}),
  getState: (gameId) => request('GET', `/api/games/${gameId}/state`),
  moveHero: (gameId, heroId, path) => request('POST', `/api/games/${gameId}/heroes/move`, { heroId, path }),
  buildCity: (gameId, cityId, buildingId) => request('POST', `/api/games/${gameId}/cities/build`, { cityId, buildingId }),
  recruitCity: (gameId, cityId, heroId, creatureId, count) =>
    request('POST', `/api/games/${gameId}/cities/recruit`, { cityId, heroId, creatureId, count }),
  upgradeStack: (gameId, cityId, heroId, slotIdx) =>
    request('POST', `/api/games/${gameId}/cities/upgrade-stack`, { cityId, heroId, slotIdx }),
  tradeMarket: (gameId, fromRes, toRes) => request('POST', `/api/games/${gameId}/market/trade`, { fromRes, toRes }),
  battleAction: (gameId, action) => request('POST', `/api/games/${gameId}/battles/action`, { action }),
  endTurn: (gameId) => request('POST', `/api/games/${gameId}/turn/end`, {}),
};
