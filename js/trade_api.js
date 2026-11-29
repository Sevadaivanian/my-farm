// TRADE EMPIRE Frontend API client (Cloudflare Worker + Local Preview Engine fallback)
import {
  CONTRACT_TIERS,
  ENTERPRISES,
  INITIAL_SETTLEMENT,
  RECIPES,
  REGIONAL_PROJECT_CONFIG,
  RESOURCES,
  RESOURCE_ORDER,
  TASKS_CONFIG,
  TERRITORIES,
  TRADE_ROUTES,
  getMarketDemand,
  getWarehouseUpgradeCost,
  getXpForLevel,
} from '../shared/trade_economy.js?v=te1';

export const API_BASE_URL = 'https://small-block-af75.sevadaivanian.workers.dev';
const LOCAL_KEY = 'trade_empire_local_preview_v1';

function getInitData() {
  return window.Telegram?.WebApp?.initData || '';
}

function makeReqId() {
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// Local preview engine (used ONLY when opened in a regular browser outside Telegram)
class LocalPreviewEngine {
  constructor() {
    this.state = null;
  }

  load() {
    if (this.state) return this.state;
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) this.state = JSON.parse(raw);
    } catch {
      // Ignore
    }
    if (!this.state) {
      const now = Date.now();
      this.state = {
        player: {
          id: 'local',
          name: 'Предприниматель',
          level: 1,
          xp: 0,
          coins: INITIAL_SETTLEMENT.coins,
          gems: INITIAL_SETTLEMENT.gems,
          warehouseCapacity: INITIAL_SETTLEMENT.warehouseCapacity,
          transportSlots: INITIAL_SETTLEMENT.transportSlots,
          totalTurnover: 0,
          contractsDone: 0,
          title: 'Основатель поселения',
        },
        inventory: { wood: 6, grain: 2 },
        enterprises: [{ enterprise_id: 'sawmill', level: 1, unlocked: 1 }],
        productionQueue: [],
        territories: ['core'],
        contracts: [
          { id: 1, tier: 'small', client_name: 'Северный торговец', requirements: { wood: 4 }, reward_coins: 54, reward_xp: 20, reward_gems: 0 },
          { id: 2, tier: 'small', client_name: 'Гильдия строителей', requirements: { planks: 2 }, reward_coins: 86, reward_xp: 20, reward_gems: 0 },
          { id: 3, tier: 'small', client_name: 'Городской порт', requirements: { bread: 1 }, reward_coins: 128, reward_xp: 20, reward_gems: 0 },
        ],
        tradeRoutes: [],
        stats: { planks_produced: 0, goods_sold: 0, contracts_done: 0, routes_done: 0, buildings_count: 1, regional_contributed: 0 },
        claimedTasks: {},
        regionalCurrent: 0,
        myRegional: 0,
        alliance: null,
        alliances: [],
        nextId: 10,
      };
      this.save();
    }
    return this.snapshot();
  }

  save() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore
    }
  }

  usedWeight() {
    let w = 0;
    for (const [id, q] of Object.entries(this.state.inventory)) w += (RESOURCES[id]?.weight || 1) * q;
    return w;
  }

  addXp(g) {
    const p = this.state.player;
    p.xp += g;
    while (p.xp >= getXpForLevel(p.level)) {
      p.xp -= getXpForLevel(p.level);
      p.level += 1;
      p.coins += 150 * p.level;
      p.gems += 2;
    }
  }

  snapshot() {
    const now = Date.now();
    this.load();
    const s = this.state;
    s.player.warehouseUsed = this.usedWeight();
    return {
      ok: true,
      serverTime: now,
      market: getMarketDemand(now),
      player: { ...s.player },
      inventory: { ...s.inventory },
      enterprises: [...s.enterprises],
      productionQueue: s.productionQueue.map((j) => ({ ...j, ready: now >= j.completes_at })),
      territories: [...s.territories],
      contracts: [...s.contracts],
      tradeRoutes: s.tradeRoutes.map((r) => ({ ...r, ready: now >= r.completes_at })),
      tasks: TASKS_CONFIG.map((t) => {
        const prog = Math.min(t.target, s.stats[t.stat] || 0);
        const claimed = Boolean(s.claimedTasks[t.id]);
        return { ...t, progress: prog, status: claimed ? 'claimed' : prog >= t.target ? 'completed' : 'in_progress' };
      }),
      regionalProject: { ...REGIONAL_PROJECT_CONFIG, currentAmount: s.regionalCurrent, myContribution: s.myRegional },
      alliance: s.alliance,
    };
  }

  handle(path, body = {}) {
    this.load();
    const now = Date.now();
    const s = this.state;
    const p = s.player;

    if (path === '/api/enterprise/build') {
      const cfg = ENTERPRISES[body.enterpriseId];
      if (!cfg) return { ok: false, error: 'Неизвестное предприятие' };
      if (p.level < cfg.minLevel) return { ok: false, error: `Нужен ${cfg.minLevel} уровень` };
      if (!s.territories.includes(cfg.zone)) return { ok: false, error: 'Сначала откройте территорию' };
      if (s.enterprises.some((e) => e.enterprise_id === cfg.id)) return { ok: false, error: 'Уже построено' };
      if (p.coins < cfg.buildCost) return { ok: false, error: 'Недостаточно монет' };
      for (const [m, q] of Object.entries(cfg.buildMaterials || {})) {
        if ((s.inventory[m] || 0) < q) return { ok: false, error: `Не хватает: ${RESOURCES[m]?.name}` };
      }
      for (const [m, q] of Object.entries(cfg.buildMaterials || {})) s.inventory[m] -= q;
      p.coins -= cfg.buildCost;
      s.enterprises.push({ enterprise_id: cfg.id, level: 1, unlocked: 1 });
      s.stats.buildings_count += 1;
      this.addXp(25);
    } else if (path === '/api/enterprise/upgrade') {
      const cfg = ENTERPRISES[body.enterpriseId];
      const ent = s.enterprises.find((e) => e.enterprise_id === body.enterpriseId);
      if (!ent || !cfg) return { ok: false, error: 'Не найдено' };
      if (ent.level >= cfg.maxLevel) return { ok: false, error: 'Макс. уровень' };
      const cost = cfg.upgradeBaseCoins * ent.level;
      if (p.coins < cost) return { ok: false, error: 'Недостаточно монет' };
      p.coins -= cost;
      ent.level += 1;
    } else if (path === '/api/production/start') {
      const r = RECIPES.find((x) => x.id === body.recipeId);
      const ent = r && s.enterprises.find((e) => e.enterprise_id === r.enterpriseId);
      if (!r || !ent) return { ok: false, error: 'Предприятие не построено' };
      if (p.level < r.minLevel) return { ok: false, error: `Нужен ${r.minLevel} уровень` };
      if (s.productionQueue.filter((j) => j.enterprise_id === ent.enterprise_id).length >= ent.level) {
        return { ok: false, error: 'Очередь заполнена' };
      }
      let inW = 0;
      for (const [k, q] of Object.entries(r.inputs)) {
        if ((s.inventory[k] || 0) < q) return { ok: false, error: `Не хватает: ${RESOURCES[k]?.name}` };
        inW += (RESOURCES[k]?.weight || 1) * q;
      }
      const outW = (RESOURCES[r.outputId]?.weight || 1) * r.outputAmount;
      if (this.usedWeight() - inW + outW > p.warehouseCapacity) return { ok: false, error: 'Склад переполнен!' };
      for (const [k, q] of Object.entries(r.inputs)) s.inventory[k] -= q;
      const spd = Math.max(0.55, 1 - (ent.level - 1) * 0.1);
      s.productionQueue.push({
        id: s.nextId++,
        enterprise_id: r.enterpriseId,
        recipe_id: r.id,
        output_id: r.outputId,
        output_amount: r.outputAmount,
        started_at: now,
        completes_at: now + Math.round(r.durationSec * 1000 * spd),
      });
    } else if (path === '/api/production/collect') {
      const idx = s.productionQueue.findIndex((j) => j.id === body.jobId);
      if (idx === -1 || now < s.productionQueue[idx].completes_at) return { ok: false, error: 'Ещё не готово' };
      const j = s.productionQueue[idx];
      if (this.usedWeight() + (RESOURCES[j.output_id]?.weight || 1) * j.output_amount > p.warehouseCapacity) {
        return { ok: false, error: 'Склад переполнен!' };
      }
      s.productionQueue.splice(idx, 1);
      s.inventory[j.output_id] = (s.inventory[j.output_id] || 0) + j.output_amount;
      if (j.output_id === 'planks') s.stats.planks_produced += j.output_amount;
      this.addXp(RECIPES.find((r) => r.id === j.recipe_id)?.xp || 5);
    } else if (path === '/api/warehouse/upgrade') {
      const c = getWarehouseUpgradeCost(p.warehouseCapacity);
      if (p.coins < c.coins || (s.inventory.planks || 0) < c.planks || (s.inventory.stone || 0) < c.stone) {
        return { ok: false, error: `Нужно ${c.coins}💰, ${c.planks} досок, ${c.stone} камня` };
      }
      p.coins -= c.coins;
      s.inventory.planks -= c.planks;
      s.inventory.stone -= c.stone;
      p.warehouseCapacity += 25;
    } else if (path === '/api/market/sell') {
      const resCfg = RESOURCES[body.itemId];
      const owned = s.inventory[body.itemId] || 0;
      const qty = Math.min(owned, Math.max(1, body.amount || 1));
      if (!resCfg || owned <= 0) return { ok: false, error: 'Нет на складе' };
      const { demand } = getMarketDemand(now);
      const earned = Math.round(resCfg.basePrice * (demand[body.itemId]?.mult || 1)) * qty;
      s.inventory[body.itemId] -= qty;
      p.coins += earned;
      p.totalTurnover += earned;
      s.stats.goods_sold += qty;
      this.addXp(Math.max(1, Math.floor(qty / 2)));
    } else if (path === '/api/contracts/complete') {
      const idx = s.contracts.findIndex((c) => c.id === body.contractId);
      if (idx === -1) return { ok: false, error: 'Контракт не найден' };
      const c = s.contracts[idx];
      for (const [k, q] of Object.entries(c.requirements)) {
        if ((s.inventory[k] || 0) < q) return { ok: false, error: `Не хватает: ${RESOURCES[k]?.name}` };
      }
      for (const [k, q] of Object.entries(c.requirements)) s.inventory[k] -= q;
      p.coins += c.reward_coins;
      p.gems += c.reward_gems || 0;
      p.totalTurnover += c.reward_coins;
      p.contractsDone += 1;
      s.stats.contracts_done += 1;
      this.addXp(c.reward_xp);
      s.contracts[idx] = {
        id: s.nextId++,
        tier: 'small',
        client_name: 'Торговый дом',
        requirements: { wood: 3, planks: 1 },
        reward_coins: 84,
        reward_xp: 20,
        reward_gems: 0,
      };
    } else if (path === '/api/trade/launch') {
      const rt = TRADE_ROUTES.find((r) => r.id === body.routeId);
      const item = RESOURCES[body.itemId];
      const amt = Math.max(1, body.amount || 1);
      if (!rt || !item) return { ok: false, error: 'Ошибка маршрута' };
      if (p.level < rt.minLevel) return { ok: false, error: `Нужен ${rt.minLevel} уровень` };
      if (s.tradeRoutes.length >= p.transportSlots) return { ok: false, error: 'Все маршруты заняты' };
      if ((s.inventory[item.id] || 0) < amt) return { ok: false, error: 'Недостаточно товара' };
      s.inventory[item.id] -= amt;
      s.tradeRoutes.push({
        id: s.nextId++,
        route_id: rt.id,
        item_id: item.id,
        amount: amt,
        expected_coins: Math.round(item.basePrice * amt * rt.profitMult),
        xp_reward: rt.xp,
        started_at: now,
        completes_at: now + rt.durationSec * 1000,
      });
    } else if (path === '/api/trade/collect') {
      const idx = s.tradeRoutes.findIndex((r) => r.id === body.tradeId);
      if (idx === -1 || now < s.tradeRoutes[idx].completes_at) return { ok: false, error: 'Караван в пути' };
      const tr = s.tradeRoutes[idx];
      s.tradeRoutes.splice(idx, 1);
      p.coins += tr.expected_coins;
      p.totalTurnover += tr.expected_coins;
      s.stats.routes_done += 1;
      this.addXp(tr.xp_reward);
    } else if (path === '/api/territory/expand') {
      const z = TERRITORIES.find((t) => t.id === body.zoneId);
      if (!z || s.territories.includes(z.id)) return { ok: false, error: 'Недоступно' };
      if (p.level < z.minLevel) return { ok: false, error: `Нужен ${z.minLevel} уровень` };
      if (p.coins < z.costCoins) return { ok: false, error: 'Недостаточно монет' };
      p.coins -= z.costCoins;
      s.territories.push(z.id);
      if (z.id === 'deep_harbor') p.transportSlots += 1;
    } else if (path === '/api/tasks/claim') {
      const t = TASKS_CONFIG.find((x) => x.id === body.taskId);
      if (!t || s.claimedTasks[t.id] || (s.stats[t.stat] || 0) < t.target) return { ok: false, error: 'Недоступно' };
      s.claimedTasks[t.id] = true;
      p.coins += t.rewardCoins;
      this.addXp(t.rewardXp);
    } else if (path === '/api/regional/contribute') {
      const item = RESOURCES[body.itemId];
      const amt = Math.min(s.inventory[body.itemId] || 0, Math.max(1, body.amount || 1));
      if (!item || amt <= 0) return { ok: false, error: 'Нет товара' };
      s.inventory[item.id] -= amt;
      const reward = Math.round(item.basePrice * amt * 1.25);
      p.coins += reward;
      p.totalTurnover += reward;
      s.regionalCurrent += amt;
      s.myRegional += amt;
      s.stats.regional_contributed += amt;
      this.addXp(amt * 2);
    } else if (path === '/api/alliance/create') {
      const name = String(body.name || '').trim();
      if (name.length < 3) return { ok: false, error: 'Минимум 3 символа' };
      s.alliance = { id: 1, name, level: 1, total_contrib: s.myRegional, contribution: s.myRegional };
      s.alliances = [s.alliance];
    }

    this.save();
    return this.snapshot();
  }
}

const localPreview = new LocalPreviewEngine();

async function requestApi(method, path, body = null) {
  const initData = getInitData();
  if (!initData) {
    if (method === 'GET' && path === '/api/state') return localPreview.snapshot();
    if (method === 'POST') return localPreview.handle(path, body);
    if (path === '/api/alliance/list') return { ok: true, alliances: localPreview.state?.alliances || [] };
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const opts = {
        method,
        headers: { 'X-Telegram-Init-Data': initData },
      };
      if (method === 'POST') {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify({ requestId: makeReqId(), ...(body || {}) });
      }
      const res = await fetch(`${API_BASE_URL}${path}`, opts);
      return await res.json();
    } catch {
      if (attempt === 1) return { ok: false, error: 'Ошибка сети, попробуйте снова' };
    }
  }
  return { ok: false, error: 'Сервер недоступен' };
}

export const teApi = {
  getState: () => requestApi('GET', '/api/state'),
  buildEnterprise: (enterpriseId) => requestApi('POST', '/api/enterprise/build', { enterpriseId }),
  upgradeEnterprise: (enterpriseId) => requestApi('POST', '/api/enterprise/upgrade', { enterpriseId }),
  startProduction: (recipeId) => requestApi('POST', '/api/production/start', { recipeId }),
  collectProduction: (jobId) => requestApi('POST', '/api/production/collect', { jobId }),
  upgradeWarehouse: () => requestApi('POST', '/api/warehouse/upgrade', {}),
  sellGoods: (itemId, amount) => requestApi('POST', '/api/market/sell', { itemId, amount }),
  completeContract: (contractId) => requestApi('POST', '/api/contracts/complete', { contractId }),
  launchTrade: (routeId, itemId, amount) => requestApi('POST', '/api/trade/launch', { routeId, itemId, amount }),
  collectTrade: (tradeId) => requestApi('POST', '/api/trade/collect', { tradeId }),
  expandTerritory: (zoneId) => requestApi('POST', '/api/territory/expand', { zoneId }),
  claimTask: (taskId) => requestApi('POST', '/api/tasks/claim', { taskId }),
  contributeRegional: (itemId, amount) => requestApi('POST', '/api/regional/contribute', { itemId, amount }),
  createAlliance: (name) => requestApi('POST', '/api/alliance/create', { name }),
  joinAlliance: (allianceId) => requestApi('POST', '/api/alliance/join', { allianceId }),
  listAlliances: () => requestApi('GET', '/api/alliance/list'),
  getLeaderboards: async (type = 'capital') => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/leaderboards?type=${encodeURIComponent(type)}`);
      return await res.json();
    } catch {
      return { ok: false, players: [] };
    }
  },
};
