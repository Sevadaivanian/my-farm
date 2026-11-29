import { CROPS, CROP_ORDER, PLOT_UNLOCK_COSTS, xpForLevel } from './crops.js';
import { telegram } from './telegram.js';

export function createInitialState(now = Date.now()) {
  const inventory = {};
  const seeds = {};
  for (const id of CROP_ORDER) {
    inventory[id] = CROPS[id].initialHarvest;
    seeds[id] = CROPS[id].initialSeeds;
  }

  return {
    level: 1,
    xp: 0,
    coins: 1000,
    inventory,
    seeds,
    lastBonusAt: 0,
    plots: [
      {
        unlocked: true,
        cropId: 'carrot',
        plantedAt: now,
        durationMs: CROPS.carrot.growSeconds * 1000,
        watered: false,
      },
      {
        unlocked: true,
        cropId: null,
        plantedAt: 0,
        durationMs: 0,
        watered: false,
      },
    ],
  };
}

export class FarmGame {
  constructor() {
    this.state = createInitialState();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event = { type: 'update' }) {
    telegram.saveState(this.state);
    for (const fn of this.listeners) {
      fn(this.state, event);
    }
  }

  async init() {
    telegram.init();
    const saved = await telegram.loadState();
    if (saved && Array.isArray(saved.plots)) {
      this.state = {
        ...createInitialState(),
        ...saved,
        inventory: { ...createInitialState().inventory, ...(saved.inventory || {}) },
        seeds: { ...createInitialState().seeds, ...(saved.seeds || {}) },
      };
    }
    this.emit({ type: 'init' });
  }

  getPlotStatus(plot, now = Date.now()) {
    if (!plot.unlocked) return { status: 'locked', remainingMs: 0, progress: 0 };
    if (!plot.cropId) return { status: 'empty', remainingMs: 0, progress: 0 };

    const elapsed = Math.max(0, now - plot.plantedAt);
    const remainingMs = Math.max(0, plot.durationMs - elapsed);
    const progress = plot.durationMs > 0 ? Math.min(1, elapsed / plot.durationMs) : 1;

    return {
      status: remainingMs === 0 ? 'ready' : 'growing',
      remainingMs,
      progress,
    };
  }

  hasReadyPlots(now = Date.now()) {
    return this.state.plots.some((p) => this.getPlotStatus(p, now).status === 'ready');
  }

  getEmptyPlotIndex() {
    return this.state.plots.findIndex((p) => p.unlocked && !p.cropId);
  }

  addXp(amount) {
    this.state.xp += amount;
    let leveledUp = false;
    while (this.state.xp >= xpForLevel(this.state.level)) {
      this.state.xp -= xpForLevel(this.state.level);
      this.state.level += 1;
      this.state.coins += 100 * this.state.level;
      leveledUp = true;
    }
    return leveledUp;
  }

  buySeed(cropId, amount = 1) {
    const crop = CROPS[cropId];
    if (!crop) return { ok: false, reason: 'Неизвестная культура' };
    if (this.state.level < crop.unlockLevel) {
      return { ok: false, reason: `Нужен ${crop.unlockLevel} уровень` };
    }
    const cost = crop.seedPrice * amount;
    if (this.state.coins < cost) {
      return { ok: false, reason: 'Недостаточно монет' };
    }
    this.state.coins -= cost;
    this.state.seeds[cropId] = (this.state.seeds[cropId] || 0) + amount;
    telegram.haptic('light');
    this.emit({ type: 'buySeed', cropId, amount, cost });
    return { ok: true };
  }

  plant(plotIndex, cropId, buyIfMissing = false) {
    const plot = this.state.plots[plotIndex];
    const crop = CROPS[cropId];
    if (!plot || !plot.unlocked) return { ok: false, reason: 'Грядка закрыта' };
    if (plot.cropId) return { ok: false, reason: 'Грядка уже занята' };
    if (!crop) return { ok: false, reason: 'Неизвестная культура' };
    if (this.state.level < crop.unlockLevel) {
      return { ok: false, reason: `Нужен ${crop.unlockLevel} уровень` };
    }

    if ((this.state.seeds[cropId] || 0) <= 0) {
      if (!buyIfMissing) {
        return { ok: false, reason: 'Нет семян! Купите в магазине' };
      }
      if (this.state.coins < crop.seedPrice) {
        return { ok: false, reason: 'Недостаточно монет' };
      }
      this.state.coins -= crop.seedPrice;
    } else {
      this.state.seeds[cropId] -= 1;
    }

    plot.cropId = cropId;
    plot.plantedAt = Date.now();
    plot.durationMs = crop.growSeconds * 1000;
    plot.watered = false;

    telegram.haptic('medium');
    this.emit({ type: 'plant', plotIndex, cropId });
    return { ok: true };
  }

  waterPlot(plotIndex) {
    const plot = this.state.plots[plotIndex];
    const now = Date.now();
    const info = plot ? this.getPlotStatus(plot, now) : null;
    if (!plot || !info || info.status !== 'growing') {
      return { ok: false, reason: 'Нечего поливать' };
    }
    if (plot.watered) {
      return { ok: false, reason: 'Грядка уже полита' };
    }

    const elapsed = now - plot.plantedAt;
    const remaining = Math.max(0, plot.durationMs - elapsed);
    plot.durationMs = elapsed + Math.ceil(remaining * 0.5);
    plot.watered = true;

    telegram.haptic('light');
    this.emit({ type: 'water', plotIndex });
    return { ok: true };
  }

  harvestPlot(plotIndex) {
    const plot = this.state.plots[plotIndex];
    if (!plot) return { ok: false, reason: 'Грядка не найдена' };
    const info = this.getPlotStatus(plot);
    if (info.status !== 'ready') {
      return { ok: false, reason: 'Урожай ещё не созрел' };
    }

    const crop = CROPS[plot.cropId];
    const yieldAmount = 3;
    this.state.inventory[crop.id] = (this.state.inventory[crop.id] || 0) + yieldAmount;
    const leveledUp = this.addXp(crop.xp);

    plot.cropId = null;
    plot.plantedAt = 0;
    plot.durationMs = 0;
    plot.watered = false;

    telegram.haptic('success');
    this.emit({
      type: 'harvest',
      items: [{ cropId: crop.id, amount: yieldAmount }],
      xp: crop.xp,
      leveledUp,
      plotIndex,
    });
    return { ok: true, yieldAmount, xp: crop.xp, leveledUp };
  }

  harvestAll() {
    const now = Date.now();
    const items = [];
    let totalXp = 0;
    let leveledUp = false;

    this.state.plots.forEach((plot) => {
      if (this.getPlotStatus(plot, now).status === 'ready') {
        const crop = CROPS[plot.cropId];
        const yieldAmount = 3;
        this.state.inventory[crop.id] = (this.state.inventory[crop.id] || 0) + yieldAmount;
        items.push({ cropId: crop.id, amount: yieldAmount });
        totalXp += crop.xp;
        if (this.addXp(crop.xp)) leveledUp = true;

        plot.cropId = null;
        plot.plantedAt = 0;
        plot.durationMs = 0;
        plot.watered = false;
      }
    });

    if (items.length === 0) {
      return { ok: false, reason: 'Нет готового урожая' };
    }

    telegram.haptic('success');
    this.emit({ type: 'harvestAll', items, xp: totalXp, leveledUp });
    return { ok: true, items, xp: totalXp, leveledUp };
  }

  sellCrop(cropId, amount = 1) {
    const crop = CROPS[cropId];
    if (!crop) return { ok: false, reason: 'Неизвестная культура' };
    const owned = this.state.inventory[cropId] || 0;
    if (owned <= 0) return { ok: false, reason: 'Нет на складе' };

    const sellCount = Math.min(owned, amount);
    const earned = sellCount * crop.sellPrice;
    this.state.inventory[cropId] -= sellCount;
    this.state.coins += earned;

    telegram.haptic('light');
    this.emit({ type: 'sell', cropId, amount: sellCount, earned });
    return { ok: true, amount: sellCount, earned };
  }

  sellAll() {
    let totalEarned = 0;
    let totalSold = 0;

    for (const cropId of CROP_ORDER) {
      const count = this.state.inventory[cropId] || 0;
      if (count > 0) {
        totalEarned += count * CROPS[cropId].sellPrice;
        totalSold += count;
        this.state.inventory[cropId] = 0;
      }
    }

    if (totalSold === 0) {
      return { ok: false, reason: 'Склад пуст' };
    }

    this.state.coins += totalEarned;
    telegram.haptic('success');
    this.emit({ type: 'sellAll', totalSold, totalEarned });
    return { ok: true, totalSold, totalEarned };
  }

  getNextPlotCost() {
    const count = this.state.plots.length;
    if (count >= PLOT_UNLOCK_COSTS.length) return null;
    return PLOT_UNLOCK_COSTS[count];
  }

  unlockNextPlot() {
    const cost = this.getNextPlotCost();
    if (cost === null) return { ok: false, reason: 'Открыты все грядки' };
    if (this.state.coins < cost) return { ok: false, reason: 'Недостаточно монет' };

    this.state.coins -= cost;
    this.state.plots.push({
      unlocked: true,
      cropId: null,
      plantedAt: 0,
      durationMs: 0,
      watered: false,
    });

    telegram.haptic('success');
    this.emit({ type: 'unlockPlot', plotCount: this.state.plots.length });
    return { ok: true };
  }

  canClaimBonus(now = Date.now()) {
    const cooldown = 4 * 60 * 60 * 1000; // 4 hours
    return now - (this.state.lastBonusAt || 0) >= cooldown;
  }

  getBonusRemainingMs(now = Date.now()) {
    const cooldown = 4 * 60 * 60 * 1000;
    return Math.max(0, cooldown - (now - (this.state.lastBonusAt || 0)));
  }

  claimBonus() {
    const now = Date.now();
    if (!this.canClaimBonus(now)) {
      return { ok: false, reason: 'Бонус ещё перезаряжается' };
    }
    const reward = 150 + (this.state.level - 1) * 50;
    this.state.coins += reward;
    this.state.lastBonusAt = now;
    telegram.haptic('success');
    this.emit({ type: 'bonus', reward });
    return { ok: true, reward };
  }

  reset() {
    this.state = createInitialState();
    this.emit({ type: 'reset' });
  }
}
