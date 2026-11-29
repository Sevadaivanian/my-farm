// Single source of truth for TRADE EMPIRE economy, resources, enterprises, routes, territories, levels & quests.

export const INITIAL_SETTLEMENT = {
  coins: 1200,
  gems: 10,
  warehouseCapacity: 50,
  transportSlots: 1,
  maxOfflineHours: 12,
};

export const RESOURCES = {
  // Raw materials
  wood: { id: 'wood', name: 'Древесина', category: 'raw', basePrice: 10, weight: 1, minLevel: 1, color: '#a16207' },
  stone: { id: 'stone', name: 'Камень', category: 'raw', basePrice: 16, weight: 2, minLevel: 1, color: '#64748b' },
  iron_ore: { id: 'iron_ore', name: 'Железная руда', category: 'raw', basePrice: 22, weight: 2, minLevel: 2, color: '#475569' },
  grain: { id: 'grain', name: 'Зерно', category: 'raw', basePrice: 12, weight: 1, minLevel: 1, color: '#eab308' },

  // Intermediate goods
  planks: { id: 'planks', name: 'Доски', category: 'intermediate', basePrice: 32, weight: 2, minLevel: 1, color: '#d97706' },
  iron_ingot: { id: 'iron_ingot', name: 'Железные слитки', category: 'intermediate', basePrice: 68, weight: 2, minLevel: 2, color: '#94a3b8' },
  flour: { id: 'flour', name: 'Мука', category: 'intermediate', basePrice: 36, weight: 1, minLevel: 1, color: '#fef3c7' },

  // Finished goods
  tools: { id: 'tools', name: 'Инструменты', category: 'finished', basePrice: 155, weight: 2, minLevel: 2, color: '#0ea5e9' },
  furniture: { id: 'furniture', name: 'Мебель', category: 'finished', basePrice: 140, weight: 3, minLevel: 2, color: '#b45309' },
  bread: { id: 'bread', name: 'Хлеб', category: 'finished', basePrice: 95, weight: 1, minLevel: 1, color: '#f59e0b' },
  metalware: { id: 'metalware', name: 'Металлические изделия', category: 'finished', basePrice: 185, weight: 2, minLevel: 3, color: '#6366f1' },
};

export const RESOURCE_ORDER = [
  'wood', 'stone', 'iron_ore', 'grain',
  'planks', 'iron_ingot', 'flour',
  'bread', 'furniture', 'tools', 'metalware',
];

export const ENTERPRISES = {
  sawmill: {
    id: 'sawmill',
    name: 'Лесопилка',
    desc: 'Заготовка леса и распил досок',
    minLevel: 1,
    buildCost: 0, // Starter enterprise
    buildMaterials: {},
    upgradeBaseCoins: 250,
    maxLevel: 5,
    zone: 'core',
  },
  quarry: {
    id: 'quarry',
    name: 'Каменоломня',
    desc: 'Добыча строительного камня',
    minLevel: 1,
    buildCost: 220,
    buildMaterials: { wood: 4 },
    upgradeBaseCoins: 300,
    maxLevel: 5,
    zone: 'core',
  },
  mill: {
    id: 'mill',
    name: 'Мельница',
    desc: 'Сбор зерна и помол муки',
    minLevel: 1,
    buildCost: 260,
    buildMaterials: { wood: 4 },
    upgradeBaseCoins: 320,
    maxLevel: 5,
    zone: 'core',
  },
  bakery: {
    id: 'bakery',
    name: 'Пекарня',
    desc: 'Выпечка свежего хлеба',
    minLevel: 1,
    buildCost: 340,
    buildMaterials: { planks: 2, stone: 2 },
    upgradeBaseCoins: 400,
    maxLevel: 5,
    zone: 'core',
  },
  iron_mine: {
    id: 'iron_mine',
    name: 'Железная шахта',
    desc: 'Добыча железной руды',
    minLevel: 2,
    buildCost: 480,
    buildMaterials: { planks: 4, stone: 3 },
    upgradeBaseCoins: 500,
    maxLevel: 5,
    zone: 'north_ridge',
  },
  smelter: {
    id: 'smelter',
    name: 'Металлургический завод',
    desc: 'Плавка слитков и изделий',
    minLevel: 2,
    buildCost: 650,
    buildMaterials: { stone: 6, planks: 4 },
    upgradeBaseCoins: 650,
    maxLevel: 5,
    zone: 'north_ridge',
  },
  furniture_factory: {
    id: 'furniture_factory',
    name: 'Мебельная фабрика',
    desc: 'Производство мебели из досок',
    minLevel: 2,
    buildCost: 580,
    buildMaterials: { planks: 6, stone: 2 },
    upgradeBaseCoins: 600,
    maxLevel: 5,
    zone: 'east_quarter',
  },
  workshop: {
    id: 'workshop',
    name: 'Мастерская',
    desc: 'Изготовление инструментов',
    minLevel: 3,
    buildCost: 820,
    buildMaterials: { planks: 4, iron_ingot: 3 },
    upgradeBaseCoins: 750,
    maxLevel: 5,
    zone: 'east_quarter',
  },
};

export const RECIPES = [
  { id: 'extract_wood', enterpriseId: 'sawmill', name: 'Заготовка древесины', inputs: {}, outputId: 'wood', outputAmount: 4, durationSec: 20, minLevel: 1, xp: 4 },
  { id: 'make_planks', enterpriseId: 'sawmill', name: 'Распил досок', inputs: { wood: 2 }, outputId: 'planks', outputAmount: 1, durationSec: 35, minLevel: 1, xp: 7 },
  { id: 'extract_stone', enterpriseId: 'quarry', name: 'Добыча камня', inputs: {}, outputId: 'stone', outputAmount: 3, durationSec: 25, minLevel: 1, xp: 5 },
  { id: 'extract_grain', enterpriseId: 'mill', name: 'Сбор зерна', inputs: {}, outputId: 'grain', outputAmount: 4, durationSec: 20, minLevel: 1, xp: 4 },
  { id: 'make_flour', enterpriseId: 'mill', name: 'Помол муки', inputs: { grain: 2 }, outputId: 'flour', outputAmount: 1, durationSec: 30, minLevel: 1, xp: 7 },
  { id: 'make_bread', enterpriseId: 'bakery', name: 'Выпечка хлеба', inputs: { flour: 2 }, outputId: 'bread', outputAmount: 1, durationSec: 45, minLevel: 1, xp: 12 },
  { id: 'extract_iron', enterpriseId: 'iron_mine', name: 'Добыча руды', inputs: {}, outputId: 'iron_ore', outputAmount: 3, durationSec: 35, minLevel: 2, xp: 8 },
  { id: 'make_ingot', enterpriseId: 'smelter', name: 'Плавка слитков', inputs: { iron_ore: 2 }, outputId: 'iron_ingot', outputAmount: 1, durationSec: 50, minLevel: 2, xp: 14 },
  { id: 'make_metalware', enterpriseId: 'smelter', name: 'Металлические изделия', inputs: { iron_ingot: 2 }, outputId: 'metalware', outputAmount: 1, durationSec: 75, minLevel: 3, xp: 22 },
  { id: 'make_furniture', enterpriseId: 'furniture_factory', name: 'Производство мебели', inputs: { planks: 3 }, outputId: 'furniture', outputAmount: 1, durationSec: 60, minLevel: 2, xp: 18 },
  { id: 'make_tools', enterpriseId: 'workshop', name: 'Сборка инструментов', inputs: { planks: 1, iron_ingot: 1 }, outputId: 'tools', outputAmount: 1, durationSec: 65, minLevel: 3, xp: 20 },
];

export const TERRITORIES = [
  { id: 'core', name: 'Торговое ядро', costCoins: 0, minLevel: 1, desc: 'Стартовое поселение, склад и порт' },
  { id: 'north_ridge', name: 'Северный кряж', costCoins: 450, minLevel: 2, desc: 'Открывает Железную шахту и Металлургию' },
  { id: 'east_quarter', name: 'Восточный квартал', costCoins: 750, minLevel: 2, desc: 'Открывает Мебельную фабрику и Мастерскую' },
  { id: 'deep_harbor', name: 'Глубоководный порт', costCoins: 1400, minLevel: 4, desc: '+1 торговый маршрут одновременно' },
];

export const TRADE_ROUTES = [
  { id: 'local_market', name: 'Внутренний рынок', durationSec: 30, profitMult: 1.25, minLevel: 1, xp: 10 },
  { id: 'neighbor_city', name: 'Соседний город', durationSec: 90, profitMult: 1.45, minLevel: 2, xp: 25 },
  { id: 'coastal_port', name: 'Прибрежный порт', durationSec: 180, profitMult: 1.7, minLevel: 3, xp: 45 },
  { id: 'distant_region', name: 'Дальний регион', durationSec: 300, profitMult: 2.0, minLevel: 5, xp: 80 },
];

export const CONTRACT_TIERS = {
  small: { id: 'small', name: 'Малый контракт', mult: 1.35, xp: 20, gems: 0, minLevel: 1 },
  medium: { id: 'medium', name: 'Средний контракт', mult: 1.5, xp: 40, gems: 0, minLevel: 2 },
  large: { id: 'large', name: 'Крупный контракт', mult: 1.65, xp: 75, gems: 1, minLevel: 3 },
  special: { id: 'special', name: 'Особый контракт', mult: 1.85, xp: 120, gems: 2, minLevel: 4 },
};

export const TASKS_CONFIG = [
  { id: 't_planks', title: 'Произвести 10 досок', stat: 'planks_produced', target: 10, rewardCoins: 180, rewardXp: 30, minLevel: 1 },
  { id: 't_sell', title: 'Продать 25 ед. товаров', stat: 'goods_sold', target: 25, rewardCoins: 240, rewardXp: 40, minLevel: 1 },
  { id: 't_contracts', title: 'Выполнить 3 контракта', stat: 'contracts_done', target: 3, rewardCoins: 400, rewardXp: 70, minLevel: 1 },
  { id: 't_routes', title: 'Завершить 3 торговых маршрута', stat: 'routes_done', target: 3, rewardCoins: 450, rewardXp: 80, minLevel: 1 },
  { id: 't_smelter', title: 'Построить Металлургический завод', stat: 'buildings_count', target: 5, rewardCoins: 600, rewardXp: 100, minLevel: 2 },
  { id: 't_regional', title: 'Внести 20 ед. в Региональный проект', stat: 'regional_contributed', target: 20, rewardCoins: 500, rewardXp: 90, minLevel: 1 },
];

export const REGIONAL_PROJECT_CONFIG = {
  id: 'reg_materials_1',
  title: 'Строительство Регионального Хаба',
  description: 'Сообщество предпринимателей собирает 100 000 строительных и торговых товаров для открытия нового торгового коридора.',
  targetAmount: 100000,
  rewardText: '+15% к прибыли всех торговых маршрутов',
};

export function getXpForLevel(level) {
  return 80 + (level - 1) * 70 + Math.floor(Math.pow(Math.max(0, level - 1), 1.4) * 20);
}

export function getWarehouseUpgradeCost(currentCap = 50) {
  const step = Math.max(0, Math.floor((currentCap - 50) / 25));
  return { coins: 200 + step * 180, planks: 2 + step * 2, stone: 2 + step };
}

// Predictable market demand cycle based on UTC 10-minute blocks
export function getMarketDemand(now = Date.now()) {
  const block = Math.floor(now / (10 * 60 * 1000));
  const demand = {};
  RESOURCE_ORDER.forEach((id, idx) => {
    const phase = (block + idx * 3) % 5;
    if (phase === 0) demand[id] = { level: 'high', label: 'Высокий спрос', mult: 1.25 };
    else if (phase === 4) demand[id] = { level: 'low', label: 'Низкий спрос', mult: 0.8 };
    else demand[id] = { level: 'normal', label: 'Обычный спрос', mult: 1.0 };
  });
  return { demand, nextChangeAt: (block + 1) * 10 * 60 * 1000 };
}
