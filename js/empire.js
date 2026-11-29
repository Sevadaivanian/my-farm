import { BUILDINGS, COUNTRIES, PROVINCES, UNITS } from '../shared/world.js?v=wc1';

const STORAGE_KEY = 'world_conqueror_save_v1';
const API_BASE = 'https://small-block-af75.sevadaivanian.workers.dev';

export class EmpireGame {
  constructor() {
    this.state = null;
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    if (this.state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore
      }
      this.syncSaveServer();
    }
    for (const fn of this.listeners) fn(this.state);
  }

  getInitData() {
    return window.Telegram?.WebApp?.initData || '';
  }

  async syncSaveServer() {
    const initData = this.getInitData();
    if (!initData || !this.state) return;
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      fetch(`${API_BASE}/api/empire/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
        body: JSON.stringify({ state: this.state, armyPower: this.getArmyPower() }),
      }).catch(() => {});
    }, 600);
  }

  async init() {
    try {
      window.Telegram?.WebApp?.ready();
      window.Telegram?.WebApp?.expand();
    } catch {
      // Ignore
    }

    const initData = this.getInitData();
    if (initData) {
      try {
        const res = await fetch(`${API_BASE}/api/empire/state`, {
          headers: { 'X-Telegram-Init-Data': initData },
        });
        const data = await res.json();
        if (data?.ok && data.state?.countryId) {
          this.state = data.state;
          this.emit();
          return;
        }
      } catch {
        // Fallback to localStorage
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.countryId) this.state = parsed;
      }
    } catch {
      // Ignore
    }
    this.emit();
  }

  chooseCountry(countryId) {
    const c = COUNTRIES[countryId];
    if (!c) return { ok: false };
    const now = Date.now();
    this.state = {
      countryId: c.id,
      coins: 500,
      res: 150,
      lastCollectAt: now,
      selectedProvince: c.startProvince,
      owned: {
        [c.startProvince]: { factory: 1, mine: 1, fort: 0 },
      },
      army: { infantry: 5, tank: 0, air: 0 },
      tradeCooldowns: {},
    };
    this.emit();
    return { ok: true };
  }

  getCountry() {
    return this.state ? COUNTRIES[this.state.countryId] : null;
  }

  getIncomeRates() {
    const c = this.getCountry();
    if (!c || !this.state) return { coinsPerMin: 0, resPerMin: 0 };
    let coinsPerMin = 0;
    let resPerMin = 0;
    for (const [provId, b] of Object.entries(this.state.owned)) {
      const p = PROVINCES.find((x) => x.id === provId);
      if (!p) continue;
      coinsPerMin += p.coinBonus + (b.factory || 0) * BUILDINGS.factory.coinIncome;
      resPerMin += p.resBonus + (b.mine || 0) * BUILDINGS.mine.resIncome;
    }
    return {
      coinsPerMin: Math.round(coinsPerMin * c.bonuses.coinMult),
      resPerMin: Math.round(resPerMin * c.bonuses.resourceMult),
    };
  }

  getPendingIncome(now = Date.now()) {
    if (!this.state) return { coins: 0, res: 0 };
    const mins = Math.min(240, Math.max(0, (now - (this.state.lastCollectAt || now)) / 60000));
    const { coinsPerMin, resPerMin } = this.getIncomeRates();
    return {
      coins: Math.floor(coinsPerMin * mins),
      res: Math.floor(resPerMin * mins),
    };
  }

  collectIncome() {
    const now = Date.now();
    const pending = this.getPendingIncome(now);
    if (pending.coins <= 0 && pending.res <= 0) {
      return { ok: false, reason: 'Пока нечего собирать — подождите немного!' };
    }
    this.state.coins += pending.coins;
    this.state.res += pending.res;
    this.state.lastCollectAt = now;
    this.emit();
    return { ok: true, ...pending };
  }

  getArmyPower() {
    const c = this.getCountry();
    if (!c || !this.state) return 0;
    const a = this.state.army;
    return Math.round(
      (a.infantry || 0) * UNITS.infantry.power * c.bonuses.infantryMult +
      (a.tank || 0) * UNITS.tank.power * c.bonuses.tankMult +
      (a.air || 0) * UNITS.air.power * c.bonuses.airMult
    );
  }

  getBuildCost(provId, buildingId) {
    const c = this.getCountry();
    const bCfg = BUILDINGS[buildingId];
    const cur = this.state.owned[provId]?.[buildingId] || 0;
    const mult = (1 + cur * 0.6) * (c?.bonuses.buildCostMult || 1);
    return {
      coins: Math.round(bCfg.baseCoins * mult),
      res: Math.round(bCfg.baseRes * mult),
    };
  }

  buildInProvince(provId, buildingId) {
    if (!this.state?.owned[provId]) return { ok: false, reason: 'Провинция не ваша' };
    const cost = this.getBuildCost(provId, buildingId);
    if (this.state.coins < cost.coins || this.state.res < cost.res) {
      return { ok: false, reason: `Нужно ${cost.coins} 💰 и ${cost.res} 🛢️` };
    }
    this.state.coins -= cost.coins;
    this.state.res -= cost.res;
    this.state.owned[provId][buildingId] = (this.state.owned[provId][buildingId] || 0) + 1;
    this.emit();
    return { ok: true };
  }

  recruitUnit(unitId, amount = 1) {
    const u = UNITS[unitId];
    if (!u || !this.state) return { ok: false };
    const costCoins = u.costCoins * amount;
    const costRes = u.costRes * amount;
    if (this.state.coins < costCoins || this.state.res < costRes) {
      return { ok: false, reason: `Нужно ${costCoins} 💰 и ${costRes} 🛢️` };
    }
    this.state.coins -= costCoins;
    this.state.res -= costRes;
    this.state.army[unitId] = (this.state.army[unitId] || 0) + amount;
    this.emit();
    return { ok: true };
  }

  isAdjacentToOwned(provId) {
    if (!this.state || this.state.owned[provId]) return false;
    const prov = PROVINCES.find((p) => p.id === provId);
    if (!prov) return false;
    return prov.neighbors.some((n) => Boolean(this.state.owned[n]));
  }

  attackProvince(provId) {
    if (!this.isAdjacentToOwned(provId)) {
      return { ok: false, reason: 'Можно атаковать только соседние провинции!' };
    }
    const prov = PROVINCES.find((p) => p.id === provId);
    const myPower = this.getArmyPower();
    if (myPower < prov.defense) {
      // Partial loss on defeat
      this.state.army.infantry = Math.max(1, Math.floor((this.state.army.infantry || 0) * 0.75));
      this.emit();
      return { ok: false, reason: `Поражение! Нужна мощь ≥ ${prov.defense} (у вас ${myPower})` };
    }

    // Victory! Small troop losses proportional to enemy defense
    const lossRatio = Math.min(0.35, (prov.defense / Math.max(1, myPower)) * 0.3);
    this.state.army.infantry = Math.max(1, Math.floor((this.state.army.infantry || 0) * (1 - lossRatio)));
    this.state.army.tank = Math.floor((this.state.army.tank || 0) * (1 - lossRatio * 0.5));
    this.state.owned[provId] = { factory: 1, mine: 0, fort: 0 };
    const lootCoins = prov.defense * 2;
    this.state.coins += lootCoins;
    this.emit();
    return { ok: true, lootCoins, totalOwned: Object.keys(this.state.owned).length };
  }

  tradeWithProvince(provId) {
    if (!this.isAdjacentToOwned(provId)) {
      return { ok: false, reason: 'Торговать можно только с соседями!' };
    }
    const now = Date.now();
    const until = this.state.tradeCooldowns?.[provId] || 0;
    if (now < until) {
      return { ok: false, reason: `Торговля через ${Math.ceil((until - now) / 1000)}с` };
    }
    this.state.coins += 80;
    this.state.res += 25;
    this.state.tradeCooldowns = { ...(this.state.tradeCooldowns || {}), [provId]: now + 60 * 1000 };
    this.emit();
    return { ok: true };
  }

  async fetchLeaderboard() {
    try {
      const res = await fetch(`${API_BASE}/api/empire/leaderboard`);
      const data = await res.json();
      return data?.ok ? data.players : [];
    } catch {
      return [];
    }
  }
}
