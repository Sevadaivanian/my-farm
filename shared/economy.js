// Single source of truth for Farm Empire ("Моя ферма") economy & progression.
// Imported by both frontend (GitHub Pages ES modules) and backend (Cloudflare Worker).

export const INITIAL_ECONOMY = {
  coins: 1000,
  gems: 10,
  barnCapacity: 60,
  freePlots: 2,
  maxPlots: 8,
};

export const XP_REWARDS = {
  plant: 1,
  harvest: 2,
  animalProduce: 2,
  production: 3,
  orderNormal: 20,
  orderLarge: 50,
  orderSpecial: 100,
};

export const LEVEL_STAGES = [
  { minLevel: 1, maxLevel: 5, title: 'Начинающий фермер' },
  { minLevel: 6, maxLevel: 10, title: 'Развитие хозяйства' },
  { minLevel: 11, maxLevel: 20, title: 'Фермерский бизнес' },
  { minLevel: 21, maxLevel: 35, title: 'Агропромышленная империя' },
  { minLevel: 36, maxLevel: 50, title: 'Легенда фермерского мира' },
];

// Centralized XP table for levels 1..50 (XP required to advance from level L to L+1)
export const LEVEL_XP_TABLE = Array.from({ length: 50 }, (_, idx) => {
  const lvl = idx + 1;
  if (lvl <= 5) return 50 + (lvl - 1) * 50; // 50, 100, 150, 200, 250
  if (lvl <= 10) return 300 + (lvl - 6) * 100; // 300..700
  if (lvl <= 20) return 850 + (lvl - 11) * 180; // 850..2470
  if (lvl <= 35) return 2700 + (lvl - 21) * 320; // 2700..7180
  return 7600 + (lvl - 36) * 550; // 7600..15300
});

export const PRESTIGE_XP_STEP = 16000;

export function getXpForLevel(level) {
  if (level <= 0) return LEVEL_XP_TABLE[0];
  if (level <= 50) return LEVEL_XP_TABLE[level - 1];
  return PRESTIGE_XP_STEP + (level - 50) * 1000;
}

export function getStageTitle(level) {
  if (level > 50) return 'Престиж фермера';
  const stage = LEVEL_STAGES.find((s) => level >= s.minLevel && level <= s.maxLevel);
  return stage ? stage.title : 'Начинающий фермер';
}

export const PLOT_UNLOCK_COSTS = [0, 0, 300, 650, 1200, 2000, 3500, 5500];

export const CROPS_CONFIG = {
  carrot: {
    id: 'carrot',
    name: 'Морковь',
    seedName: 'Семена моркови',
    category: 'vegetables',
    growSeconds: 300, // 5 min
    seedPrice: 15,
    sellPrice: 50,
    yieldAmount: 3,
    unlockLevel: 1,
    initialHarvest: 12,
    initialSeeds: 3,
  },
  wheat: {
    id: 'wheat',
    name: 'Пшеница',
    seedName: 'Семена пшеницы',
    category: 'grain',
    growSeconds: 600, // 10 min
    seedPrice: 25,
    sellPrice: 90,
    yieldAmount: 3,
    unlockLevel: 1,
    initialHarvest: 0,
    initialSeeds: 2,
  },
  potato: {
    id: 'potato',
    name: 'Картофель',
    seedName: 'Семена картофеля',
    category: 'vegetables',
    growSeconds: 900, // 15 min
    seedPrice: 30,
    sellPrice: 110,
    yieldAmount: 3,
    unlockLevel: 2,
    initialHarvest: 0,
    initialSeeds: 0,
  },
  tomato: {
    id: 'tomato',
    name: 'Помидоры',
    seedName: 'Семена томата',
    category: 'vegetables',
    growSeconds: 1200, // 20 min
    seedPrice: 45,
    sellPrice: 160,
    yieldAmount: 3,
    unlockLevel: 2,
    initialHarvest: 0,
    initialSeeds: 0,
  },
  strawberry: {
    id: 'strawberry',
    name: 'Клубника',
    seedName: 'Семена клубники',
    category: 'berries',
    growSeconds: 1800, // 30 min
    seedPrice: 70,
    sellPrice: 250,
    yieldAmount: 3,
    unlockLevel: 3,
    initialHarvest: 0,
    initialSeeds: 0,
  },
  corn: {
    id: 'corn',
    name: 'Кукуруза',
    seedName: 'Семена кукурузы',
    category: 'grain',
    growSeconds: 1500, // 25 min
    seedPrice: 55,
    sellPrice: 195,
    yieldAmount: 3,
    unlockLevel: 4,
    initialHarvest: 0,
    initialSeeds: 0,
  },
};

export const CROP_ORDER = ['carrot', 'wheat', 'potato', 'tomato', 'strawberry', 'corn'];


export const ANIMAL_HOUSES_CONFIG = {
  coop: { id: 'coop', name: 'Курятник', baseCapacity: 2, maxLevel: 5, upgradeBaseCost: 200, minLevel: 1 },
  cowshed: { id: 'cowshed', name: 'Коровник', baseCapacity: 2, maxLevel: 5, upgradeBaseCost: 350, minLevel: 2 },
  sheepfold: { id: 'sheepfold', name: 'Овчарня', baseCapacity: 2, maxLevel: 5, upgradeBaseCost: 500, minLevel: 3 },
  pigsty: { id: 'pigsty', name: 'Свинарник', baseCapacity: 2, maxLevel: 5, upgradeBaseCost: 700, minLevel: 4 },
};

export const ANIMALS_CONFIG = {
  chicken: {
    id: 'chicken',
    name: 'Курица',
    icon: '🐔',
    houseId: 'coop',
    buyPrice: 120,
    feedId: 'carrot',
    feedAmount: 1,
    intervalSeconds: 120,
    productId: 'egg',
    productAmount: 2,
    minLevel: 1,
  },
  cow: {
    id: 'cow',
    name: 'Корова',
    icon: '🐄',
    houseId: 'cowshed',
    buyPrice: 350,
    feedId: 'wheat',
    feedAmount: 2,
    intervalSeconds: 300,
    productId: 'milk',
    productAmount: 2,
    minLevel: 2,
  },
  sheep: {
    id: 'sheep',
    name: 'Овца',
    icon: '🐑',
    houseId: 'sheepfold',
    buyPrice: 600,
    feedId: 'potato',
    feedAmount: 2,
    intervalSeconds: 420,
    productId: 'wool',
    productAmount: 2,
    minLevel: 3,
  },
  pig: {
    id: 'pig',
    name: 'Свинья',
    icon: '🐷',
    houseId: 'pigsty',
    buyPrice: 950,
    feedId: 'corn',
    feedAmount: 2,
    intervalSeconds: 600,
    productId: 'bacon',
    productAmount: 2,
    minLevel: 4,
  },
};

export const BUILDINGS_CONFIG = {
  mill: { id: 'mill', name: 'Мельница', icon: '🌬️', minLevel: 1, buildCost: 0 },
  bakery: { id: 'bakery', name: 'Пекарня', icon: '🥐', minLevel: 1, buildCost: 0 },
  cheese_dairy: { id: 'cheese_dairy', name: 'Сыроварня', icon: '🧀', minLevel: 2, buildCost: 250 },
  juice_press: { id: 'juice_press', name: 'Соковый завод', icon: '🧃', minLevel: 3, buildCost: 450 },
  textile_mill: { id: 'textile_mill', name: 'Текстильная мастерская', icon: '🧵', minLevel: 3, buildCost: 600 },
};

export const PRODUCTION_RECIPES_CONFIG = [
  {
    id: 'flour',
    buildingId: 'mill',
    name: 'Мука',
    icon: '🌾',
    ingredients: { wheat: 2 },
    durationSeconds: 60,
    outputId: 'flour',
    outputAmount: 1,
    sellPrice: 75,
    minLevel: 1,
  },
  {
    id: 'bread',
    buildingId: 'bakery',
    name: 'Свежий хлеб',
    icon: '🍞',
    ingredients: { flour: 2, egg: 1 },
    durationSeconds: 90,
    outputId: 'bread',
    outputAmount: 1,
    sellPrice: 220,
    minLevel: 1,
  },
  {
    id: 'draniki',
    buildingId: 'bakery',
    name: 'Драники',
    icon: '🥞',
    ingredients: { potato: 2, egg: 1 },
    durationSeconds: 90,
    outputId: 'draniki',
    outputAmount: 1,
    sellPrice: 240,
    minLevel: 2,
  },
  {
    id: 'pie',
    buildingId: 'bakery',
    name: 'Яблочный пирог',
    icon: '🥧',
    ingredients: { apple: 2, egg: 1 },
    durationSeconds: 120,
    outputId: 'pie',
    outputAmount: 1,
    sellPrice: 260,
    minLevel: 2,
  },
  {
    id: 'cheese',
    buildingId: 'cheese_dairy',
    name: 'Фермерский сыр',
    icon: '🧀',
    ingredients: { milk: 2 },
    durationSeconds: 120,
    outputId: 'cheese',
    outputAmount: 1,
    sellPrice: 220,
    minLevel: 2,
  },
  {
    id: 'juice',
    buildingId: 'juice_press',
    name: 'Клубничный сок',
    icon: '🧃',
    ingredients: { strawberry: 2 },
    durationSeconds: 120,
    outputId: 'juice',
    outputAmount: 1,
    sellPrice: 540,
    minLevel: 3,
  },
  {
    id: 'fabric',
    buildingId: 'textile_mill',
    name: 'Тёплая ткань',
    icon: '🧵',
    ingredients: { wool: 3 },
    durationSeconds: 150,
    outputId: 'fabric',
    outputAmount: 1,
    sellPrice: 340,
    minLevel: 3,
  },
];


export const TERRITORIES_CONFIG = [
  { id: 'meadow_east', name: 'Восточный луг', icon: '🌿', cost: 400, minLevel: 2, bonusText: 'Открывает восточные угодья' },
  { id: 'orchard_north', name: 'Северный сад', icon: '🍏', cost: 850, minLevel: 3, bonusText: 'Ускоряет рост в саду' },
  { id: 'river_south', name: 'Южный берег', icon: '🏞️', cost: 1400, minLevel: 5, bonusText: 'Речной причал для торговли' },
  { id: 'forest_west', name: 'Западная роща', icon: '🌲', cost: 2200, minLevel: 7, bonusText: 'Элитные земли империи' },
];

export function getBarnUpgradeCost(currentCapacity = 60) {
  return 180 + Math.floor((currentCapacity - 60) / 30) * 160;
}

export const ORDER_CATEGORIES = {
  normal: { id: 'normal', label: 'Обычный', xp: XP_REWARDS.orderNormal, mult: 1.35, gems: 0, minLevel: 1 },
  large: { id: 'large', label: 'Крупный', xp: XP_REWARDS.orderLarge, mult: 1.55, gems: 0, minLevel: 2 },
  special: { id: 'special', label: 'Особый', xp: XP_REWARDS.orderSpecial, mult: 1.75, gems: 1, minLevel: 3 },
};


export const DECORATIONS_CONFIG = [
  { id: 'fence', name: 'Деревянный забор', icon: '🪵', costCoins: 80, costGems: 0, beauty: 5 },
  { id: 'flowerbed', name: 'Цветочная клумба', icon: '🌷', costCoins: 150, costGems: 0, beauty: 10 },
  { id: 'lantern', name: 'Садовый фонарь', icon: '🏮', costCoins: 120, costGems: 0, beauty: 8 },
  { id: 'fountain', name: 'Каменный фонтан', icon: '⛲', costCoins: 0, costGems: 2, beauty: 18 },
  { id: 'statue', name: 'Статуя фермера', icon: '🗽', costCoins: 0, costGems: 4, beauty: 30 },
];

export const SEASONS_CONFIG = [
  { id: 'spring', name: 'Весна', icon: '🌸', bonusText: '+10% XP за все действия' },
  { id: 'summer', name: 'Лето', icon: '☀️', bonusText: '+10% монет с продаж' },
  { id: 'autumn', name: 'Осень', icon: '🍂', bonusText: 'Щедрые заказы соседей' },
  { id: 'winter', name: 'Зима', icon: '❄️', bonusText: 'Уютная зимняя ферма' },
];

export function getCurrentSeason(now = Date.now()) {
  const days = Math.floor(now / (24 * 60 * 60 * 1000));
  const idx = Math.floor(days / 30) % SEASONS_CONFIG.length;
  const dayInSeason = (days % 30) + 1;
  return { ...SEASONS_CONFIG[idx], dayInSeason, totalDays: 30 };
}

export function getCompetitionWeekKey(now = Date.now()) {
  const weekNum = Math.floor(now / (7 * 24 * 60 * 60 * 1000));
  return `week_${weekNum}`;
}

export function getLeagueForLevel(level) {
  if (level <= 5) return { id: 'beginners', name: 'Начинающие' };
  if (level <= 15) return { id: 'experienced', name: 'Опытные' };
  return { id: 'pros', name: 'Профессионалы' };
}
