import {
  apiActivatePrestige,
  apiBuildBuilding,
  apiBuyAnimal,
  apiBuyDecor,
  apiBuySeed,
  apiClaimGrandProject,
  apiClaimProjectTask,
  apiCollectAnimal,
  apiCollectProduction,
  apiContributeGlobal,
  apiExpandTerritory,
  apiFeedAnimal,
  apiGetFarmState,
  apiHarvestCrop,
  apiPlantCrop,
  apiSellInventory,
  apiStartProduction,
  apiUnlockPlot,
  apiUpgradeAnimalHouse,
  apiUpgradeBarn,
  apiWaterCrop,
} from './api.js?v=20261129d';
import {
  ACHIEVEMENTS,
  ALL_SELLABLE_ORDER,
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  APPLE_COOLDOWN_MS,
  BUILDINGS_CONFIG,
  CAT_UPGRADE_COSTS,
  CHICKEN_COOLDOWN_MS,
  COLLECTIONS,
  COW_COOLDOWN_MS,
  CROPS,
  CROP_ORDER,
  DECORATIONS_CONFIG,
  FERTILIZER_PRICE,
  GLOBAL_WORLD_PROJECT,
  GRAND_PROJECTS_CONFIG,
  PLOT_UNLOCK_COSTS,
  PRODUCTION_RECIPES_CONFIG,
  QUEST_TEMPLATES,
  RECIPES,
  SHEEP_COOLDOWN_MS,
  STORY_QUESTS,
  TERRITORIES_CONFIG,
  WATERING_CAN_PRICE,
  XP_REWARDS,
  getBarnUpgradeCost,
  getItemSellPrice,
  xpForLevel,
} from './crops.js?v=20261129d';
import { sound } from './sound.js?v=20261129b';
import { telegram } from './telegram.js?v=20261129b';

const ORDER_CUSTOMERS = ['Бабушка Аня', 'Пекарь Макс', 'Шеф Оливия', 'Сосед Иван', 'Фермер Лео'];

function getTodayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function generateOrder(level, index = 0) {
  const unlockedCrops = CROP_ORDER.filter((id) => CROPS[id].unlockLevel <= level);
  const pool = [...unlockedCrops, 'apple'];
  if (level >= 1) pool.push('egg');

  const first = pool[Math.floor(Math.random() * pool.length)];
  const second = pool.length > 1 ? pool[(pool.indexOf(first) + 1) % pool.length] : null;

  const requirements = {};
  requirements[first] = 2 + Math.floor(Math.random() * 3);
  if (second && Math.random() > 0.35) {
    requirements[second] = 1 + Math.floor(Math.random() * 2);
  }

  let baseValue = 0;
  for (const [id, qty] of Object.entries(requirements)) {
    baseValue += getItemSellPrice(id) * qty;
  }

  return {
    id: `ord_${Date.now()}_${index}_${Math.floor(Math.random() * 1000)}`,
    customer: ORDER_CUSTOMERS[(index + Math.floor(Math.random() * ORDER_CUSTOMERS.length)) % ORDER_CUSTOMERS.length],
    requirements,
    rewardCoins: Math.round(baseValue * 1.45),
    rewardXp: 25 + Object.values(requirements).reduce((a, b) => a + b * 6, 0),
  };
}

function createDailyQuestsState(todayKey) {
  return {
    date: todayKey,
    progress: { plant: 0, water: 0, trade: 0 },
    claimed: { plant: false, water: false, trade: false },
  };
}

export function createInitialState(now = Date.now()) {
  const inventory = {};
  const seeds = {};
  for (const id of ALL_SELLABLE_ORDER) {
    inventory[id] = CROPS[id]?.initialHarvest ?? 0;
  }
  for (const id of CROP_ORDER) {
    seeds[id] = CROPS[id].initialSeeds;
  }

  return {
    level: 1,
    xp: 0,
    coins: 1000,
    gems: 10,
    barnCapacity: 60,
    fertilizers: 2,
    superWateringCan: false,
    catLevel: 0,
    weather: { type: 'sunny', endsAt: 0, nextAt: now + 40 * 1000 },
    stats: { harvested: 0, ordersDone: 0, coinsEarned: 0, plotsUnlocked: 2, eggsCollected: 0, crafted: 0 },
    claimedAchievements: {},
    collections: {},
    storyIndex: 0,
    helpedNeighbors: { date: '', ids: [] },
    soundEnabled: true,
    onboardingStep: 0,
    inventory,
    seeds,
    lastBonusAt: 0,
    lastAppleAt: now - APPLE_COOLDOWN_MS, // Ready on first launch!
    chickenFedAt: 0,
    chickenReady: false,
    cowFedAt: 0,
    sheepFedAt: 0,
    animalHouses: [{ house_id: 'coop', level: 1, capacity: 2 }],
    animals: [{ id: 1, houseId: 'coop', animalType: 'chicken', startTime: 0, readyTime: 0, status: 'hungry' }],
    buildings: [
      { building_id: 'mill', level: 1, unlocked: 1 },
      { building_id: 'bakery', level: 1, unlocked: 1 },
    ],
    productionQueue: [],
    expansions: [],
    decorations: [],
    prestigeLevel: 0,
    claimedProjects: {},
    claimedProjectTasks: {},
    globalContribution: 0,
    grandProjects: null,
    globalProject: null,
    streak: { count: 0, lastClaimDate: '' },
    dailyQuests: createDailyQuestsState(getTodayKey(now)),
    friendInviteClaimed: false,
    orders: [generateOrder(1, 0), generateOrder(1, 1), generateOrder(1, 2)],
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
    const base = createInitialState();
    if (saved && Array.isArray(saved.plots)) {
      this.state = {
        ...base,
        ...saved,
        gems: saved.gems ?? base.gems,
        barnCapacity: saved.barnCapacity ?? base.barnCapacity,
        inventory: { ...base.inventory, ...(saved.inventory || {}) },
        seeds: { ...base.seeds, ...(saved.seeds || {}) },
        streak: { ...base.streak, ...(saved.streak || {}) },
        stats: { ...base.stats, ...(saved.stats || {}), plotsUnlocked: (saved.plots || base.plots).length },
        claimedAchievements: saved.claimedAchievements || {},
        collections: saved.collections || {},
        storyIndex: saved.storyIndex || 0,
        helpedNeighbors: saved.helpedNeighbors || { date: '', ids: [] },
        weather: saved.weather || base.weather,
        dailyQuests: saved.dailyQuests || base.dailyQuests,
        orders: Array.isArray(saved.orders) && saved.orders.length > 0 ? saved.orders : base.orders,
      };
    }
    this.ensureDailyQuests();
    sound.setEnabled(this.state.soundEnabled !== false);
    this.emit({ type: 'init' });

    // Reconcile core state with authoritative Cloudflare Worker D1 if inside Telegram
    const serverSnapshot = await apiGetFarmState();
    if (serverSnapshot) {
      this.applyServerSnapshot(serverSnapshot);
      this.emit({ type: 'serverSync' });
    }
  }

  applyServerSnapshot(snap) {
    if (!snap || !snap.ok || !snap.player) return;
    const offset = snap.serverTime ? Date.now() - snap.serverTime : 0;
    this.state.level = snap.player.level;
    this.state.xp = snap.player.xp;
    this.state.coins = snap.player.coins;
    this.state.gems = snap.player.gems;
    this.state.barnCapacity = snap.player.barnCapacity;

    if (Array.isArray(snap.plots) && snap.plots.length > 0) {
      this.state.plots = snap.plots.map((p) => ({
        unlocked: p.unlocked,
        cropId: p.cropId,
        plantedAt: p.startTime ? p.startTime + offset : 0,
        durationMs: p.cropId && p.readyTime ? Math.max(0, p.readyTime - p.startTime) : 0,
        watered: p.watered,
      }));
    }
    if (snap.seeds) {
      this.state.seeds = { ...this.state.seeds, ...snap.seeds };
    }
    if (snap.inventory) {
      for (const id of ALL_SELLABLE_ORDER) {
        if (snap.inventory[id] !== undefined) {
          this.state.inventory[id] = snap.inventory[id];
        }
      }
    }
    if (Array.isArray(snap.animalHouses)) {
      this.state.animalHouses = snap.animalHouses;
    }
    if (Array.isArray(snap.animals)) {
      this.state.animals = snap.animals.map((a) => ({
        ...a,
        startTime: a.startTime ? a.startTime + offset : 0,
        readyTime: a.readyTime ? a.readyTime + offset : 0,
      }));
    }
    if (Array.isArray(snap.buildings)) {
      this.state.buildings = snap.buildings;
    }
    if (Array.isArray(snap.productionQueue)) {
      this.state.productionQueue = snap.productionQueue.map((j) => ({
        ...j,
        startTime: j.startTime ? j.startTime + offset : 0,
        readyTime: j.readyTime ? j.readyTime + offset : 0,
      }));
    }
    if (Array.isArray(snap.expansions)) {
      this.state.expansions = snap.expansions;
    }
    if (Array.isArray(snap.decorations)) {
      this.state.decorations = snap.decorations;
    }
    if (snap.player.prestigeLevel !== undefined) {
      this.state.prestigeLevel = snap.player.prestigeLevel;
    }
    if (snap.grandProjects) {
      this.state.grandProjects = snap.grandProjects;
    }
    if (snap.globalProject) {
      this.state.globalProject = snap.globalProject;
    }
  }

  ensureDailyQuests(now = Date.now()) {
    const today = getTodayKey(now);
    if (!this.state.dailyQuests || this.state.dailyQuests.date !== today) {
      this.state.dailyQuests = createDailyQuestsState(today);
    }
  }

  incrementQuest(questId, amount = 1) {
    this.ensureDailyQuests();
    const tpl = QUEST_TEMPLATES.find((q) => q.id === questId);
    if (!tpl) return;
    const cur = this.state.dailyQuests.progress[questId] || 0;
    this.state.dailyQuests.progress[questId] = Math.min(tpl.target, cur + amount);
  }

  toggleSound() {
    this.state.soundEnabled = !this.state.soundEnabled;
    sound.setEnabled(this.state.soundEnabled);
    if (this.state.soundEnabled) sound.playClick();
    this.emit({ type: 'sound' });
    return this.state.soundEnabled;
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

  getEmptyPlotIndex() {
    return this.state.plots.findIndex((p) => p.unlocked && !p.cropId);
  }

  getEmptyPlotIndices() {
    return this.state.plots
      .map((p, idx) => (p.unlocked && !p.cropId ? idx : -1))
      .filter((idx) => idx !== -1);
  }

  plantAllEmpty(cropId) {
    const emptyIndices = this.getEmptyPlotIndices();
    if (emptyIndices.length === 0) return { ok: false, reason: 'Нет свободных грядок' };
    let planted = 0;
    for (const idx of emptyIndices) {
      const res = this.plant(idx, cropId, true);
      if (!res.ok) break;
      planted += 1;
    }
    if (planted === 0) return { ok: false, reason: 'Недостаточно монет или семян' };
    return { ok: true, planted };
  }

  advanceOnboarding(toStep) {
    if ((this.state.onboardingStep || 0) < toStep) {
      this.state.onboardingStep = toStep;
      this.emit({ type: 'onboarding' });
    }
  }

  addXp(amount) {
    const mult = this.getWeatherType() === 'rainbow' ? 2 : 1;
    this.state.xp += amount * mult;
    let leveledUp = false;
    while (this.state.xp >= xpForLevel(this.state.level)) {
      this.state.xp -= xpForLevel(this.state.level);
      this.state.level += 1;
      this.state.coins += 100 * this.state.level;
      this.state.gems = (this.state.gems || 0) + 3;
      leveledUp = true;
    }
    if (leveledUp) {
      sound.playLevelUp();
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
    sound.playCoin();
    telegram.haptic('light');
    this.emit({ type: 'buySeed', cropId, amount, cost });
    apiBuySeed(cropId, amount).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  buyFertilizer(amount = 1) {
    const cost = FERTILIZER_PRICE * amount;
    if (this.state.coins < cost) return { ok: false, reason: 'Недостаточно монет' };
    this.state.coins -= cost;
    this.state.fertilizers = (this.state.fertilizers || 0) + amount;
    sound.playCoin();
    telegram.haptic('light');
    this.emit({ type: 'buyFertilizer', amount });
    return { ok: true };
  }

  buySuperWateringCan() {
    if (this.state.superWateringCan) return { ok: false, reason: 'Уже куплено' };
    if (this.state.coins < WATERING_CAN_PRICE) return { ok: false, reason: 'Недостаточно монет' };
    this.state.coins -= WATERING_CAN_PRICE;
    this.state.superWateringCan = true;
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'buyUpgrade' });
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
      if (!buyIfMissing) return { ok: false, reason: 'Нет семян! Купите в магазине' };
      if (this.state.coins < crop.seedPrice) return { ok: false, reason: 'Недостаточно монет' };
      this.state.coins -= crop.seedPrice;
    } else {
      this.state.seeds[cropId] -= 1;
    }

    plot.cropId = cropId;
    plot.plantedAt = Date.now();
    plot.durationMs = crop.growSeconds * 1000;
    plot.watered = false;

    this.addXp(XP_REWARDS.plant);
    this.incrementQuest('plant', 1);
    if ((this.state.onboardingStep || 0) < 1) this.state.onboardingStep = 1;
    sound.playPlant();
    telegram.haptic('medium');
    this.emit({ type: 'plant', plotIndex, cropId });
    apiPlantCrop(plotIndex, cropId, buyIfMissing).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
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

    this.incrementQuest('water', 1);
    if ((this.state.onboardingStep || 0) < 2) this.state.onboardingStep = 2;
    sound.playWater();
    telegram.haptic('light');
    this.emit({ type: 'water', plotIndex });
    apiWaterCrop(plotIndex).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  applyFertilizer(plotIndex) {
    const plot = this.state.plots[plotIndex];
    const info = plot ? this.getPlotStatus(plot) : null;
    if (!plot || !info || info.status !== 'growing') {
      return { ok: false, reason: 'Удобрение работает только на растущей грядке' };
    }
    if ((this.state.fertilizers || 0) <= 0) {
      return { ok: false, reason: 'Нет удобрений! Купите в магазине' };
    }
    this.state.fertilizers -= 1;
    plot.durationMs = 0;

    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'fertilize', plotIndex });
    return { ok: true };
  }

  getYieldAmount() {
    return this.state.superWateringCan ? 4 : 3;
  }

  harvestPlot(plotIndex) {
    const plot = this.state.plots[plotIndex];
    if (!plot) return { ok: false, reason: 'Грядка не найдена' };
    const info = this.getPlotStatus(plot);
    if (info.status !== 'ready') return { ok: false, reason: 'Урожай ещё не созрел' };

    const crop = CROPS[plot.cropId];
    const yieldAmount = this.getYieldAmount();
    if (this.getBarnUsed() + yieldAmount > (this.state.barnCapacity || 60)) {
      return { ok: false, reason: 'Амбар переполнен! Продайте урожай или расширьте амбар.' };
    }
    this.state.inventory[crop.id] = (this.state.inventory[crop.id] || 0) + yieldAmount;
    this.state.stats.harvested = (this.state.stats.harvested || 0) + yieldAmount;
    if (crop.category === 'vegetables') {
      this.state.stats.vegetables_collected = (this.state.stats.vegetables_collected || 0) + yieldAmount;
    }
    if (crop.id === 'strawberry') {
      this.state.stats.strawberry_collected = (this.state.stats.strawberry_collected || 0) + yieldAmount;
    }
    const leveledUp = this.addXp(XP_REWARDS.harvest);
    const dropped = this.tryDropCollectionItem(0.35);
    if ((this.state.onboardingStep || 0) < 3) this.state.onboardingStep = 3;

    plot.cropId = null;
    plot.plantedAt = 0;
    plot.durationMs = 0;
    plot.watered = false;

    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'harvest', items: [{ cropId: crop.id, amount: yieldAmount }], xp: XP_REWARDS.harvest, leveledUp, plotIndex, dropped });
    apiHarvestCrop(plotIndex, false).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, yieldAmount, xp: XP_REWARDS.harvest, leveledUp, dropped };
  }

  harvestAll() {
    const now = Date.now();
    const items = [];
    let totalXp = 0;
    let leveledUp = false;

    this.state.plots.forEach((plot) => {
      if (this.getPlotStatus(plot, now).status === 'ready') {
        const crop = CROPS[plot.cropId];
        const yieldAmount = this.getYieldAmount();
        this.state.inventory[crop.id] = (this.state.inventory[crop.id] || 0) + yieldAmount;
        this.state.stats.harvested = (this.state.stats.harvested || 0) + yieldAmount;
        items.push({ cropId: crop.id, amount: yieldAmount });
        totalXp += crop.xp;
        if (this.addXp(crop.xp)) leveledUp = true;

        plot.cropId = null;
        plot.plantedAt = 0;
        plot.durationMs = 0;
        plot.watered = false;
      }
    });

    if (items.length === 0) return { ok: false, reason: 'Нет готового урожая' };

    if ((this.state.onboardingStep || 0) < 3) this.state.onboardingStep = 3;
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'harvestAll', items, xp: totalXp, leveledUp });
    apiHarvestCrop(0, true).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, items, xp: totalXp, leveledUp };
  }

  sellCrop(itemId, amount = 1) {
    const price = getItemSellPrice(itemId);
    if (!price) return { ok: false, reason: 'Неизвестный товар' };
    const owned = this.state.inventory[itemId] || 0;
    if (owned <= 0) return { ok: false, reason: 'Нет на складе' };

    const sellCount = Math.min(owned, amount);
    const earned = Math.round(sellCount * price * this.getCatBonusMultiplier());
    this.state.inventory[itemId] -= sellCount;
    this.state.coins += earned;
    this.state.stats.coinsEarned = (this.state.stats.coinsEarned || 0) + earned;

    this.incrementQuest('trade', 1);
    sound.playCoin();
    telegram.haptic('light');
    this.emit({ type: 'sell', itemId, amount: sellCount, earned });
    apiSellInventory(itemId, sellCount, false).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, amount: sellCount, earned };
  }

  sellAll() {
    let totalEarned = 0;
    let totalSold = 0;

    for (const id of ALL_SELLABLE_ORDER) {
      const count = this.state.inventory[id] || 0;
      if (count > 0) {
        totalEarned += count * getItemSellPrice(id);
        totalSold += count;
        this.state.inventory[id] = 0;
      }
    }

    if (totalSold === 0) return { ok: false, reason: 'Склад пуст' };

    const finalEarned = Math.round(totalEarned * this.getCatBonusMultiplier());
    this.state.coins += finalEarned;
    this.state.stats.coinsEarned = (this.state.stats.coinsEarned || 0) + finalEarned;
    this.incrementQuest('trade', 1);
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'sellAll', totalSold, totalEarned: finalEarned });
    apiSellInventory(null, 0, true).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, totalSold, totalEarned: finalEarned };
  }

  // Orders board
  canFulfillOrder(order) {
    return Object.entries(order.requirements).every(([id, qty]) => (this.state.inventory[id] || 0) >= qty);
  }

  hasReadyOrder() {
    return this.state.orders.some((o) => this.canFulfillOrder(o));
  }

  fulfillOrder(orderId) {
    const idx = this.state.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return { ok: false, reason: 'Заказ не найден' };
    const order = this.state.orders[idx];
    if (!this.canFulfillOrder(order)) return { ok: false, reason: 'Не хватает товаров на складе' };

    for (const [id, qty] of Object.entries(order.requirements)) {
      this.state.inventory[id] -= qty;
    }

    const rewardCoins = Math.round(order.rewardCoins * this.getCatBonusMultiplier());
    this.state.coins += rewardCoins;
    this.state.stats.coinsEarned = (this.state.stats.coinsEarned || 0) + rewardCoins;
    this.state.stats.ordersDone = (this.state.stats.ordersDone || 0) + 1;
    const leveledUp = this.addXp(order.rewardXp);
    this.state.orders[idx] = generateOrder(this.state.level, idx);
    this.incrementQuest('trade', 1);
    if ((this.state.onboardingStep || 0) < 4) this.state.onboardingStep = 4;

    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'order', rewardCoins, rewardXp: order.rewardXp, leveledUp });
    return { ok: true, rewardCoins, rewardXp: order.rewardXp, leveledUp };
  }

  // Apple tree
  canHarvestApples(now = Date.now()) {
    return now - (this.state.lastAppleAt || 0) >= APPLE_COOLDOWN_MS;
  }

  getAppleRemainingMs(now = Date.now()) {
    return Math.max(0, APPLE_COOLDOWN_MS - (now - (this.state.lastAppleAt || 0)));
  }

  harvestApples() {
    const now = Date.now();
    if (!this.canHarvestApples(now)) {
      return { ok: false, reason: 'Яблоки ещё зреют' };
    }
    this.state.lastAppleAt = now;
    this.state.inventory.apple = (this.state.inventory.apple || 0) + 2;
    const leveledUp = this.addXp(10);
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'apples', amount: 2, leveledUp });
    return { ok: true, amount: 2, leveledUp };
  }

  // Chicken
  getChickenStatus(now = Date.now()) {
    if (!this.state.chickenFedAt) return { status: 'hungry', remainingMs: 0 };
    const elapsed = now - this.state.chickenFedAt;
    if (elapsed >= CHICKEN_COOLDOWN_MS) return { status: 'ready', remainingMs: 0 };
    return { status: 'laying', remainingMs: CHICKEN_COOLDOWN_MS - elapsed };
  }

  feedChicken() {
    const st = this.getChickenStatus();
    if (st.status !== 'hungry') return { ok: false, reason: 'Курочка уже сыта' };
    if ((this.state.inventory.carrot || 0) < 1) {
      return { ok: false, reason: 'Нужна 1 морковь со склада' };
    }
    this.state.inventory.carrot -= 1;
    this.state.chickenFedAt = Date.now();
    sound.playPlant();
    telegram.haptic('light');
    this.emit({ type: 'feedChicken' });
    return { ok: true };
  }

  collectEggs() {
    const st = this.getChickenStatus();
    if (st.status !== 'ready') return { ok: false, reason: 'Яйца ещё не готовы' };
    this.state.chickenFedAt = 0;
    this.state.inventory.egg = (this.state.inventory.egg || 0) + 2;
    this.state.stats.eggsCollected = (this.state.stats.eggsCollected || 0) + 2;
    const leveledUp = this.addXp(15);
    const dropped = this.tryDropCollectionItem(0.35);
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'collectEggs', amount: 2, leveledUp, dropped });
    return { ok: true, amount: 2, leveledUp, dropped };
  }

  // Cow (Barn, level 2+)
  getCowStatus(now = Date.now()) {
    if (this.state.level < 2) return { status: 'locked', remainingMs: 0 };
    if (!this.state.cowFedAt) return { status: 'hungry', remainingMs: 0 };
    const elapsed = now - this.state.cowFedAt;
    if (elapsed >= COW_COOLDOWN_MS) return { status: 'ready', remainingMs: 0 };
    return { status: 'milking', remainingMs: COW_COOLDOWN_MS - elapsed };
  }

  feedCow() {
    const st = this.getCowStatus();
    if (st.status === 'locked') return { ok: false, reason: 'Коровка откроется на 2 уровне' };
    if (st.status !== 'hungry') return { ok: false, reason: 'Коровка уже покормлена' };
    if ((this.state.inventory.wheat || 0) < 2) {
      return { ok: false, reason: 'Нужно 2 пшеницы со склада' };
    }
    this.state.inventory.wheat -= 2;
    this.state.cowFedAt = Date.now();
    sound.playPlant();
    telegram.haptic('light');
    this.emit({ type: 'feedCow' });
    return { ok: true };
  }

  collectMilk() {
    const st = this.getCowStatus();
    if (st.status !== 'ready') return { ok: false, reason: 'Молоко ещё не готово' };
    this.state.cowFedAt = 0;
    this.state.inventory.milk = (this.state.inventory.milk || 0) + 2;
    const leveledUp = this.addXp(25);
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'collectMilk', amount: 2, leveledUp });
    return { ok: true, amount: 2, leveledUp };
  }

  // Sheep (Barn, level 3+)
  getSheepStatus(now = Date.now()) {
    if (this.state.level < 3) return { status: 'locked', remainingMs: 0 };
    if (!this.state.sheepFedAt) return { status: 'hungry', remainingMs: 0 };
    const elapsed = now - this.state.sheepFedAt;
    if (elapsed >= SHEEP_COOLDOWN_MS) return { status: 'ready', remainingMs: 0 };
    return { status: 'growing', remainingMs: SHEEP_COOLDOWN_MS - elapsed };
  }

  feedSheep() {
    const st = this.getSheepStatus();
    if (st.status === 'locked') return { ok: false, reason: 'Овечка откроется на 3 уровне' };
    if (st.status !== 'hungry') return { ok: false, reason: 'Овечка уже накормлена' };
    if ((this.state.inventory.potato || 0) < 2) {
      return { ok: false, reason: 'Нужно 2 картофеля со склада' };
    }
    this.state.inventory.potato -= 2;
    this.state.sheepFedAt = Date.now();
    sound.playPlant();
    telegram.haptic('light');
    this.emit({ type: 'feedSheep' });
    return { ok: true };
  }

  collectWool() {
    const st = this.getSheepStatus();
    if (st.status !== 'ready') return { ok: false, reason: 'Шерсть ещё не выросла' };
    this.state.sheepFedAt = 0;
    this.state.inventory.wool = (this.state.inventory.wool || 0) + 2;
    const leveledUp = this.addXp(30);
    const dropped = this.tryDropCollectionItem(0.35);
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'collectWool', amount: 2, leveledUp, dropped });
    return { ok: true, amount: 2, leveledUp, dropped };
  }

  // Barn capacity & upgrades
  getBarnUsed() {
    return ALL_SELLABLE_ORDER.reduce((sum, id) => sum + (this.state.inventory[id] || 0), 0);
  }

  getBarnUpgradeCost() {
    return getBarnUpgradeCost(this.state.barnCapacity || 60);
  }

  upgradeBarn() {
    const cost = this.getBarnUpgradeCost();
    if (this.state.coins < cost) return { ok: false, reason: 'Недостаточно монет' };
    this.state.coins -= cost;
    this.state.barnCapacity = (this.state.barnCapacity || 60) + 30;
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'upgradeBarn', capacity: this.state.barnCapacity });
    apiUpgradeBarn().then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, capacity: this.state.barnCapacity };
  }

  // Stage 3 & 6: Territories, Decorations & Prestige
  isTerritoryUnlocked(zoneId) {
    return (this.state.expansions || []).some((e) => e.zone_id === zoneId);
  }

  expandTerritory(zoneId) {
    const zone = TERRITORIES_CONFIG.find((z) => z.id === zoneId);
    if (!zone) return { ok: false, reason: 'Территория не найдена' };
    if (this.state.level < zone.minLevel) return { ok: false, reason: `Нужен ${zone.minLevel} уровень` };
    if (this.isTerritoryUnlocked(zoneId)) return { ok: false, reason: 'Уже открыто' };
    if (this.state.coins < zone.cost) return { ok: false, reason: 'Недостаточно монет' };

    this.state.coins -= zone.cost;
    this.state.expansions = [...(this.state.expansions || []), { zone_id: zoneId, purchased_at: Date.now() }];
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'expandTerritory', zoneId });
    apiExpandTerritory(zoneId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  buyDecor(decorId) {
    const cfg = DECORATIONS_CONFIG.find((d) => d.id === decorId);
    if (!cfg) return { ok: false, reason: 'Декорация не найдена' };
    if (this.state.coins < cfg.costCoins) return { ok: false, reason: 'Недостаточно монет' };
    if ((this.state.gems || 0) < cfg.costGems) return { ok: false, reason: 'Недостаточно кристаллов (💎)' };

    this.state.coins -= cfg.costCoins;
    this.state.gems = (this.state.gems || 0) - cfg.costGems;
    this.state.decorations = [...(this.state.decorations || []), { id: Date.now(), decor_id: decorId, x: 0, y: 0 }];
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'buyDecor', decorId });
    apiBuyDecor(decorId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  activatePrestige() {
    if (this.state.level < 50) return { ok: false, reason: 'Престиж доступен с 50 уровня' };
    this.state.prestigeLevel = (this.state.prestigeLevel || 0) + 1;
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'prestige', prestigeLevel: this.state.prestigeLevel });
    apiActivatePrestige().then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, prestigeLevel: this.state.prestigeLevel };
  }

  // Speed up animal with 1 gem
  speedUpAnimalWithGem(animal) {
    if ((this.state.gems || 0) < 1) return { ok: false, reason: 'Недостаточно кристаллов (💎)' };
    this.state.gems -= 1;
    const past = Date.now() - 120 * 1000;
    if (animal === 'chicken') this.state.chickenFedAt = past;
    if (animal === 'cow') this.state.cowFedAt = past;
    if (animal === 'sheep') this.state.sheepFedAt = past;
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'gemSpeedup', animal });
    return { ok: true };
  }

  // Stage 2: Normalized Animals & Production Buildings
  getAnimalHouse(houseId) {
    return (this.state.animalHouses || []).find((h) => h.house_id === houseId) || null;
  }

  getAnimalStatusById(animal, now = Date.now()) {
    if (!animal.startTime) return { status: 'hungry', remainingMs: 0 };
    const rem = Math.max(0, (animal.readyTime || 0) - now);
    return { status: rem === 0 ? 'ready' : 'producing', remainingMs: rem };
  }

  buyAnimal(animalType) {
    const cfg = ANIMALS_CONFIG[animalType];
    if (!cfg) return { ok: false, reason: 'Неизвестное животное' };
    if (this.state.level < cfg.minLevel) return { ok: false, reason: `Нужен ${cfg.minLevel} уровень` };
    if (this.state.coins < cfg.buyPrice) return { ok: false, reason: 'Недостаточно монет' };

    const houseCfg = ANIMAL_HOUSES_CONFIG[cfg.houseId];
    let house = this.getAnimalHouse(cfg.houseId);
    if (!house) {
      house = { house_id: cfg.houseId, level: 1, capacity: houseCfg.baseCapacity };
      this.state.animalHouses = [...(this.state.animalHouses || []), house];
    }
    const countInHouse = (this.state.animals || []).filter((a) => a.houseId === cfg.houseId).length;
    if (countInHouse >= house.capacity) {
      return { ok: false, reason: `Загон «${houseCfg.name}» полон! Улучшите помещение.` };
    }

    this.state.coins -= cfg.buyPrice;
    const nextId = Math.max(0, ...(this.state.animals || []).map((a) => a.id || 0)) + 1;
    this.state.animals = [
      ...(this.state.animals || []),
      { id: nextId, houseId: cfg.houseId, animalType: cfg.id, startTime: 0, readyTime: 0, status: 'hungry' },
    ];
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'buyAnimal', animalType });
    apiBuyAnimal(animalType).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  feedAnimalById(animalId) {
    const animal = (this.state.animals || []).find((a) => a.id === animalId);
    if (!animal) return { ok: false, reason: 'Животное не найдено' };
    if (animal.startTime > 0) return { ok: false, reason: 'Животное уже накормлено' };
    const cfg = ANIMALS_CONFIG[animal.animalType];
    if ((this.state.inventory[cfg.feedId] || 0) < cfg.feedAmount) {
      return { ok: false, reason: `Нужно ${cfg.feedAmount} ${CROPS[cfg.feedId]?.name || cfg.feedId}` };
    }

    const now = Date.now();
    this.state.inventory[cfg.feedId] -= cfg.feedAmount;
    animal.startTime = now;
    animal.readyTime = now + cfg.intervalSeconds * 1000;
    animal.status = 'producing';

    sound.playPlant();
    telegram.haptic('light');
    this.emit({ type: 'feedAnimal', animalId });
    apiFeedAnimal(animalId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  collectAnimalById(animalId) {
    const animal = (this.state.animals || []).find((a) => a.id === animalId);
    const now = Date.now();
    if (!animal || !animal.startTime || now < animal.readyTime) {
      return { ok: false, reason: 'Продукция ещё не готова' };
    }
    const cfg = ANIMALS_CONFIG[animal.animalType];
    if (this.getBarnUsed() + cfg.productAmount > (this.state.barnCapacity || 60)) {
      return { ok: false, reason: 'Амбар переполнен!' };
    }

    this.state.inventory[cfg.productId] = (this.state.inventory[cfg.productId] || 0) + cfg.productAmount;
    const prodStatKey =
      cfg.productId === 'egg' ? 'eggs_collected'
        : cfg.productId === 'milk' ? 'milk_collected'
          : cfg.productId === 'wool' ? 'wool_collected' : 'bacon_collected';
    this.state.stats[prodStatKey] = (this.state.stats[prodStatKey] || 0) + cfg.productAmount;
    animal.startTime = 0;
    animal.readyTime = 0;
    animal.status = 'hungry';
    const leveledUp = this.addXp(XP_REWARDS.animalProduce);
    const dropped = this.tryDropCollectionItem(0.3);

    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'collectAnimal', animalId, leveledUp, dropped });
    apiCollectAnimal(animalId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, leveledUp, dropped };
  }

  upgradeAnimalHouse(houseId) {
    const houseCfg = ANIMAL_HOUSES_CONFIG[houseId];
    if (!houseCfg) return { ok: false, reason: 'Неизвестное помещение' };
    if (this.state.level < houseCfg.minLevel) return { ok: false, reason: `Нужен ${houseCfg.minLevel} уровень` };

    let house = this.getAnimalHouse(houseId);
    const curLvl = house?.level || 0;
    if (curLvl >= houseCfg.maxLevel) return { ok: false, reason: 'Макс. уровень' };
    const cost = houseCfg.upgradeBaseCost * (curLvl + 1);
    if (this.state.coins < cost) return { ok: false, reason: 'Недостаточно монет' };

    this.state.coins -= cost;
    if (!house) {
      house = { house_id: houseId, level: 1, capacity: houseCfg.baseCapacity };
      this.state.animalHouses = [...(this.state.animalHouses || []), house];
    } else {
      house.level += 1;
      house.capacity += 2;
    }

    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'upgradeHouse', houseId });
    apiUpgradeAnimalHouse(houseId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  isBuildingUnlocked(buildingId) {
    return (this.state.buildings || []).some((b) => b.building_id === buildingId && b.unlocked);
  }

  buildBuilding(buildingId) {
    const cfg = BUILDINGS_CONFIG[buildingId];
    if (!cfg) return { ok: false, reason: 'Неизвестное здание' };
    if (this.state.level < cfg.minLevel) return { ok: false, reason: `Нужен ${cfg.minLevel} уровень` };
    if (this.isBuildingUnlocked(buildingId)) return { ok: false, reason: 'Уже построено' };
    if (this.state.coins < cfg.buildCost) return { ok: false, reason: 'Недостаточно монет' };

    this.state.coins -= cfg.buildCost;
    this.state.buildings = [...(this.state.buildings || []), { building_id: buildingId, level: 1, unlocked: 1 }];
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'buildBuilding', buildingId });
    apiBuildBuilding(buildingId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  startProduction(recipeId) {
    const recipe = PRODUCTION_RECIPES_CONFIG.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, reason: 'Рецепт не найден' };
    if (this.state.level < recipe.minLevel) return { ok: false, reason: `Нужен ${recipe.minLevel} уровень` };
    if (!this.isBuildingUnlocked(recipe.buildingId)) return { ok: false, reason: 'Сначала постройте здание!' };

    for (const [id, qty] of Object.entries(recipe.ingredients)) {
      if ((this.state.inventory[id] || 0) < qty) {
        return { ok: false, reason: 'Не хватает ресурсов на складе' };
      }
    }
    for (const [id, qty] of Object.entries(recipe.ingredients)) {
      this.state.inventory[id] -= qty;
    }

    const now = Date.now();
    const nextId = Math.max(0, ...(this.state.productionQueue || []).map((j) => j.id || 0)) + 1;
    this.state.productionQueue = [
      ...(this.state.productionQueue || []),
      {
        id: nextId,
        buildingId: recipe.buildingId,
        recipeId: recipe.id,
        outputId: recipe.outputId,
        outputAmount: recipe.outputAmount,
        startTime: now,
        readyTime: now + recipe.durationSeconds * 1000,
        status: 'producing',
      },
    ];

    sound.playPlant();
    telegram.haptic('light');
    this.emit({ type: 'startProduction', recipeId });
    apiStartProduction(recipeId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  collectProduction(jobId) {
    const now = Date.now();
    const idx = (this.state.productionQueue || []).findIndex((j) => j.id === jobId);
    if (idx === -1) return { ok: false, reason: 'Заказ производства не найден' };
    const job = this.state.productionQueue[idx];
    if (now < job.readyTime) return { ok: false, reason: 'Ещё готовится' };
    if (this.getBarnUsed() + job.outputAmount > (this.state.barnCapacity || 60)) {
      return { ok: false, reason: 'Амбар переполнен!' };
    }

    this.state.inventory[job.outputId] = (this.state.inventory[job.outputId] || 0) + job.outputAmount;
    this.state.stats.items_produced = (this.state.stats.items_produced || 0) + job.outputAmount;
    if (job.outputId === 'flour') this.state.stats.flour_produced = (this.state.stats.flour_produced || 0) + job.outputAmount;
    if (job.outputId === 'bread') this.state.stats.bread_produced = (this.state.stats.bread_produced || 0) + job.outputAmount;
    this.state.productionQueue.splice(idx, 1);
    const leveledUp = this.addXp(XP_REWARDS.production);

    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'collectProduction', jobId, leveledUp });
    apiCollectProduction(jobId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, leveledUp };
  }

  // Kitchen / Mill crafting
  canCraft(recipeId) {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    return Object.entries(recipe.ingredients).every(([id, qty]) => (this.state.inventory[id] || 0) >= qty);
  }

  craftRecipe(recipeId) {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, reason: 'Рецепт не найден' };
    if (!this.canCraft(recipeId)) return { ok: false, reason: 'Не хватает ингредиентов' };

    for (const [id, qty] of Object.entries(recipe.ingredients)) {
      this.state.inventory[id] -= qty;
    }
    this.state.inventory[recipe.id] = (this.state.inventory[recipe.id] || 0) + 1;
    this.state.stats.crafted = (this.state.stats.crafted || 0) + 1;
    const leveledUp = this.addXp(recipe.xp);
    sound.playHarvest();
    telegram.haptic('success');
    this.emit({ type: 'craft', recipeId, leveledUp });
    return { ok: true, recipe, leveledUp };
  }

  // Quests & Daily streak
  hasClaimableQuest() {
    this.ensureDailyQuests();
    return QUEST_TEMPLATES.some(
      (q) => !this.state.dailyQuests.claimed[q.id] && (this.state.dailyQuests.progress[q.id] || 0) >= q.target
    );
  }

  claimQuestReward(questId) {
    this.ensureDailyQuests();
    const tpl = QUEST_TEMPLATES.find((q) => q.id === questId);
    if (!tpl) return { ok: false, reason: 'Задание не найдено' };
    if (this.state.dailyQuests.claimed[questId]) return { ok: false, reason: 'Уже получено' };
    if ((this.state.dailyQuests.progress[questId] || 0) < tpl.target) {
      return { ok: false, reason: 'Задание ещё не выполнено' };
    }

    this.state.dailyQuests.claimed[questId] = true;
    this.state.coins += tpl.rewardCoins;
    if (tpl.rewardFertilizer) {
      this.state.fertilizers = (this.state.fertilizers || 0) + tpl.rewardFertilizer;
    }
    const leveledUp = this.addXp(tpl.rewardXp);
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'questClaim', questId, leveledUp });
    return { ok: true, tpl, leveledUp };
  }

  canClaimDailyStreak(now = Date.now()) {
    const today = getTodayKey(now);
    return this.state.streak.lastClaimDate !== today;
  }

  claimDailyStreak(now = Date.now()) {
    if (!this.canClaimDailyStreak(now)) return { ok: false, reason: 'Сегодня награда уже получена' };
    const today = getTodayKey(now);
    const yesterday = getTodayKey(now - 24 * 60 * 60 * 1000);
    const nextCount = this.state.streak.lastClaimDate === yesterday ? (this.state.streak.count % 7) + 1 : 1;

    this.state.streak = { count: nextCount, lastClaimDate: today };
    const rewardCoins = 80 + nextCount * 30;
    const rewardFertilizer = nextCount >= 3 ? 1 : 0;
    this.state.coins += rewardCoins;
    this.state.fertilizers = (this.state.fertilizers || 0) + rewardFertilizer;

    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'streakClaim', day: nextCount, rewardCoins, rewardFertilizer });
    return { ok: true, day: nextCount, rewardCoins, rewardFertilizer };
  }

  claimFriendInviteBonus() {
    if (this.state.friendInviteClaimed) return { ok: false, reason: 'Бонус за приглашение уже получен' };
    this.state.friendInviteClaimed = true;
    this.state.coins += 120;
    this.state.fertilizers = (this.state.fertilizers || 0) + 1;
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'inviteBonus' });
    return { ok: true };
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
    this.state.stats.plotsUnlocked = this.state.plots.length;

    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'unlockPlot', plotCount: this.state.plots.length });
    apiUnlockPlot().then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true };
  }

  canClaimBonus(now = Date.now()) {
    const cooldown = 4 * 60 * 60 * 1000;
    return now - (this.state.lastBonusAt || 0) >= cooldown;
  }

  getBonusRemainingMs(now = Date.now()) {
    const cooldown = 4 * 60 * 60 * 1000;
    return Math.max(0, cooldown - (now - (this.state.lastBonusAt || 0)));
  }

  claimBonus() {
    const now = Date.now();
    if (!this.canClaimBonus(now)) return { ok: false, reason: 'Бонус ещё перезаряжается' };
    const reward = 150 + (this.state.level - 1) * 50;
    this.state.coins += reward;
    this.state.lastBonusAt = now;
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'bonus', reward });
    return { ok: true, reward };
  }

  // Cat helper
  getCatBonusMultiplier() {
    return 1 + (this.state.catLevel || 0) * 0.05;
  }

  getCatNextCost() {
    const lvl = this.state.catLevel || 0;
    return lvl < CAT_UPGRADE_COSTS.length ? CAT_UPGRADE_COSTS[lvl] : null;
  }

  upgradeCat() {
    const cost = this.getCatNextCost();
    if (cost === null) return { ok: false, reason: 'Котик уже максимального уровня!' };
    if (this.state.coins < cost) return { ok: false, reason: 'Недостаточно монет' };

    this.state.coins -= cost;
    this.state.catLevel = (this.state.catLevel || 0) + 1;
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'catUpgrade', catLevel: this.state.catLevel });
    return { ok: true, catLevel: this.state.catLevel };
  }

  // Weather & passive environment tick
  getWeatherType(now = Date.now()) {
    const w = this.state.weather;
    if (!w || w.type === 'sunny') return 'sunny';
    if (now >= w.endsAt) return 'sunny';
    return w.type;
  }

  tickEnvironment(now = Date.now()) {
    let changed = false;
    const w = this.state.weather || { type: 'sunny', endsAt: 0, nextAt: now + 40000 };

    if (w.type !== 'sunny' && now >= w.endsAt) {
      this.state.weather = { type: 'sunny', endsAt: 0, nextAt: now + 75 * 1000 };
      changed = true;
    } else if (w.type === 'sunny' && now >= (w.nextAt || 0)) {
      const nextType = Math.random() < 0.55 ? 'rain' : 'rainbow';
      this.state.weather = { type: nextType, endsAt: now + 45 * 1000, nextAt: 0 };
      changed = true;
    }

    if (this.getWeatherType(now) === 'rain') {
      this.state.plots.forEach((_, idx) => {
        const res = this.waterPlot(idx);
        if (res.ok) changed = true;
      });
    }

    if ((this.state.catLevel || 0) >= 3 && this.canHarvestApples(now)) {
      this.harvestApples();
      changed = true;
    }
    if ((this.state.catLevel || 0) >= 5 && this.getChickenStatus(now).status === 'ready') {
      this.collectEggs();
      changed = true;
    }

    if (changed) {
      telegram.saveState(this.state);
    }

    return changed;
  }

  // Achievements
  hasClaimableAchievement() {
    return ACHIEVEMENTS.some(
      (a) => !this.state.claimedAchievements?.[a.id] && (this.state.stats?.[a.stat] || 0) >= a.target
    );
  }

  claimAchievement(id) {
    const ach = ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach) return { ok: false, reason: 'Не найдено' };
    if (this.state.claimedAchievements?.[id]) return { ok: false, reason: 'Уже получено' };
    if ((this.state.stats?.[ach.stat] || 0) < ach.target) return { ok: false, reason: 'Ещё не выполнено' };

    this.state.claimedAchievements[id] = true;
    this.state.coins += ach.rewardCoins;
    if (ach.rewardFertilizer) {
      this.state.fertilizers = (this.state.fertilizers || 0) + ach.rewardFertilizer;
    }
    const leveledUp = this.addXp(ach.rewardXp);
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'achievement', id, leveledUp });
    return { ok: true, ach, leveledUp };
  }

  // Collections (from mferma.ru inspiration)
  tryDropCollectionItem(chance = 0.3) {
    if (Math.random() > chance) return null;
    const allItems = COLLECTIONS.flatMap((c) => c.items);
    const picked = allItems[Math.floor(Math.random() * allItems.length)];
    this.state.collections[picked.id] = (this.state.collections[picked.id] || 0) + 1;
    return picked;
  }

  canExchangeCollection(colId) {
    const col = COLLECTIONS.find((c) => c.id === colId);
    if (!col) return false;
    return col.items.every((item) => (this.state.collections[item.id] || 0) >= 1);
  }

  hasReadyCollection() {
    return COLLECTIONS.some((c) => this.canExchangeCollection(c.id));
  }

  exchangeCollection(colId) {
    const col = COLLECTIONS.find((c) => c.id === colId);
    if (!col || !this.canExchangeCollection(colId)) {
      return { ok: false, reason: 'Соберите все 4 предмета коллекции' };
    }
    for (const item of col.items) {
      this.state.collections[item.id] -= 1;
    }
    this.state.coins += col.rewardCoins;
    this.state.fertilizers = (this.state.fertilizers || 0) + col.rewardFertilizer;
    const leveledUp = this.addXp(col.rewardXp);
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'collectionExchange', colId, leveledUp });
    return { ok: true, col, leveledUp };
  }

  // Story Quests
  getCurrentStoryQuest() {
    const idx = this.state.storyIndex || 0;
    return idx < STORY_QUESTS.length ? STORY_QUESTS[idx] : null;
  }

  isStoryQuestReady() {
    const sq = this.getCurrentStoryQuest();
    if (!sq) return false;
    return (this.state.stats?.[sq.stat] || 0) >= sq.target;
  }

  claimStoryQuest() {
    const sq = this.getCurrentStoryQuest();
    if (!sq || !this.isStoryQuestReady()) return { ok: false, reason: 'Поручение ещё не выполнено' };
    this.state.storyIndex = (this.state.storyIndex || 0) + 1;
    this.state.coins += sq.rewardCoins;
    if (sq.rewardFertilizer) {
      this.state.fertilizers = (this.state.fertilizers || 0) + sq.rewardFertilizer;
    }
    const leveledUp = this.addXp(sq.rewardXp);
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'storyQuest', sq, leveledUp });
    return { ok: true, sq, leveledUp };
  }

  // Neighbor Help (up to 5 neighbors per day)
  ensureHelpedNeighbors(now = Date.now()) {
    const today = getTodayKey(now);
    if (!this.state.helpedNeighbors || this.state.helpedNeighbors.date !== today) {
      this.state.helpedNeighbors = { date: today, ids: [] };
    }
  }

  canHelpNeighbor(neighborId, now = Date.now()) {
    this.ensureHelpedNeighbors(now);
    const ids = this.state.helpedNeighbors.ids || [];
    return ids.length < 5 && !ids.includes(String(neighborId));
  }

  helpNeighbor(neighborId) {
    if (!this.canHelpNeighbor(neighborId)) {
      return { ok: false, reason: 'Вы уже помогли этому соседу (или лимит 5/день)' };
    }
    this.state.helpedNeighbors.ids.push(String(neighborId));
    this.state.coins += 15;
    const leveledUp = this.addXp(5);
    sound.playCoin();
    telegram.haptic('light');
    this.emit({ type: 'helpNeighbor', neighborId, leveledUp });
    return { ok: true, coins: 15, xp: 5, leveledUp };
  }

  // Grand Projects & Global World Project
  getGrandProjectsState() {
    if (this.state.grandProjects?.activeProject) return this.state.grandProjects;
    const s = this.state.stats || {};
    const evalTask = (t) => {
      switch (t.type) {
        case 'OWN_PLOTS': return (this.state.plots || []).filter((p) => p.unlocked).length;
        case 'COLLECT_CROP':
          if (t.filter === 'vegetables') return s.vegetables_collected || 0;
          if (t.filter === 'strawberry') return s.strawberry_collected || 0;
          return s.harvested || 0;
        case 'OWN_ANIMAL':
          return t.filter
            ? (this.state.animals || []).filter((a) => a.animalType === t.filter).length
            : (this.state.animals || []).length;
        case 'COLLECT_ANIMAL_PRODUCT':
          if (t.filter === 'egg') return s.eggs_collected || 0;
          if (t.filter === 'milk') return s.milk_collected || 0;
          return (s.eggs_collected || 0) + (s.milk_collected || 0) + (s.wool_collected || 0) + (s.bacon_collected || 0);
        case 'BUILD_STRUCTURE':
          return t.filter
            ? (this.isBuildingUnlocked(t.filter) ? 1 : 0)
            : (this.state.buildings || []).filter((b) => b.unlocked).length;
        case 'PRODUCE_ITEM':
          if (t.filter === 'flour') return s.flour_produced || 0;
          if (t.filter === 'bread') return s.bread_produced || 0;
          return s.items_produced || 0;
        case 'COMPLETE_ORDER': return s.ordersDone || 0;
        case 'EARN_COINS': return s.coinsEarned || 0;
        case 'EXPAND_LAND': return (this.state.expansions || []).length;
        case 'HELP_PLAYER': return (this.state.helpedNeighbors?.ids || []).length;
        case 'REACH_LEVEL': return this.state.level || 1;
        default: return 0;
      }
    };

    let activeProject = null;
    const projects = GRAND_PROJECTS_CONFIG.map((cfg, idx) => {
      const prevDone = idx === 0 || Boolean(this.state.claimedProjects?.[GRAND_PROJECTS_CONFIG[idx - 1].id]);
      const isClaimed = Boolean(this.state.claimedProjects?.[cfg.id]);
      const tasks = cfg.tasks.map((t) => {
        const progress = Math.min(t.target, evalTask(t));
        const claimed = Boolean(this.state.claimedProjectTasks?.[`${cfg.id}:${t.id}`]);
        const status = !prevDone ? 'Locked' : claimed ? 'Reward Claimed' : progress >= t.target ? 'Completed' : 'In Progress';
        return { ...t, progress, status };
      });
      const completedCount = tasks.filter((t) => t.progress >= t.target).length;
      const status = !prevDone ? 'Locked' : isClaimed ? 'Reward Claimed' : completedCount === tasks.length ? 'Completed' : 'In Progress';
      const p = { ...cfg, status, completedCount, totalTasks: tasks.length, tasks };
      if (!activeProject && prevDone && !isClaimed) activeProject = p;
      return p;
    });
    if (!activeProject) activeProject = projects[projects.length - 1];
    return { activeProject, projects };
  }

  getGlobalProjectState() {
    if (this.state.globalProject) return this.state.globalProject;
    return {
      ...GLOBAL_WORLD_PROJECT,
      currentAmount: this.state.globalContribution || 0,
      myContribution: this.state.globalContribution || 0,
      status: 'active',
    };
  }

  claimProjectTask(projectId, taskId) {
    const gp = this.getGrandProjectsState();
    const proj = gp.projects.find((p) => p.id === projectId);
    const task = proj?.tasks.find((t) => t.id === taskId);
    if (!proj || proj.status === 'Locked') return { ok: false, reason: 'Проект закрыт' };
    if (!task || task.status === 'Reward Claimed') return { ok: false, reason: 'Уже получено' };
    if (task.progress < task.target) return { ok: false, reason: 'Задание ещё не выполнено' };

    this.state.claimedProjectTasks = { ...(this.state.claimedProjectTasks || {}), [`${projectId}:${taskId}`]: true };
    this.state.coins += task.rewardCoins || 0;
    this.state.grandProjects = null;
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'claimProjectTask', projectId, taskId });
    apiClaimProjectTask(projectId, taskId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, rewardCoins: task.rewardCoins || 0 };
  }

  claimGrandProject(projectId) {
    const gp = this.getGrandProjectsState();
    const proj = gp.projects.find((p) => p.id === projectId);
    if (!proj || proj.status === 'Reward Claimed') return { ok: false, reason: 'Уже получено' };
    if (proj.completedCount < proj.totalTasks) return { ok: false, reason: 'Выполните все задания проекта' };

    this.state.claimedProjects = { ...(this.state.claimedProjects || {}), [projectId]: true };
    this.state.coins += proj.reward.coins || 0;
    this.state.gems = (this.state.gems || 0) + (proj.reward.gems || 0);
    const leveledUp = this.addXp(proj.reward.xp || 0);
    this.state.grandProjects = null;
    sound.playLevelUp();
    telegram.haptic('success');
    this.emit({ type: 'claimGrandProject', projectId, leveledUp });
    apiClaimGrandProject(projectId).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, reward: proj.reward, leveledUp };
  }

  contributeGlobalProject(itemId, amount = 1) {
    const owned = this.state.inventory[itemId] || 0;
    if (owned < amount) return { ok: false, reason: 'Недостаточно ресурсов на складе' };
    this.state.inventory[itemId] -= amount;
    const coinReward = Math.round(getItemSellPrice(itemId) * amount * 1.2);
    const xpReward = amount * 2;
    this.state.coins += coinReward;
    this.state.globalContribution = (this.state.globalContribution || 0) + amount;
    this.state.globalProject = null;
    const leveledUp = this.addXp(xpReward);
    sound.playCoin();
    telegram.haptic('success');
    this.emit({ type: 'globalContribute', itemId, amount, coinReward, xpReward, leveledUp });
    apiContributeGlobal(itemId, amount).then((snap) => {
      if (snap?.ok) {
        this.applyServerSnapshot(snap);
        this.emit({ type: 'serverSync' });
      }
    });
    return { ok: true, coinReward, xpReward, leveledUp };
  }

  reset() {
    this.state = createInitialState();
    this.emit({ type: 'reset' });
  }
}
