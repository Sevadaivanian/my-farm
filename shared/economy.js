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


export const TASK_TYPES = {
  COLLECT_CROP: 'COLLECT_CROP',
  PLANT_CROP: 'PLANT_CROP',
  OWN_ANIMAL: 'OWN_ANIMAL',
  FEED_ANIMAL: 'FEED_ANIMAL',
  COLLECT_ANIMAL_PRODUCT: 'COLLECT_ANIMAL_PRODUCT',
  BUILD_STRUCTURE: 'BUILD_STRUCTURE',
  PRODUCE_ITEM: 'PRODUCE_ITEM',
  SELL_ITEM: 'SELL_ITEM',
  COMPLETE_ORDER: 'COMPLETE_ORDER',
  EARN_COINS: 'EARN_COINS',
  EXPAND_LAND: 'EXPAND_LAND',
  VISIT_FARM: 'VISIT_FARM',
  HELP_PLAYER: 'HELP_PLAYER',
  WIN_COMPETITION: 'WIN_COMPETITION',
  REACH_LEVEL: 'REACH_LEVEL',
  OWN_PLOTS: 'OWN_PLOTS',
};

export const GRAND_PROJECTS_CONFIG = [
  {
    id: 'project_1',
    order: 1,
    title: 'Восстановление старой фермы',
    description: 'Расширьте грядки, заведите первых кур и запустите мельницу.',
    icon: '🏚️',
    nextGoalHint: 'Главный поставщик городского рынка',
    reward: { coins: 3000, gems: 5, xp: 150, title: 'Хозяин усадьбы', decorId: 'flowerbed' },
    tasks: [
      { id: 'p1_plots', title: 'Открыть 6 грядок', type: 'OWN_PLOTS', target: 6, minLevel: 1, rewardCoins: 200 },
      { id: 'p1_veg', title: 'Собрать 100 ед. овощей', type: 'COLLECT_CROP', filter: 'vegetables', target: 100, minLevel: 1, rewardCoins: 300 },
      { id: 'p1_chickens', title: 'Иметь 3 курицы', type: 'OWN_ANIMAL', filter: 'chicken', target: 3, minLevel: 1, rewardCoins: 250 },
      { id: 'p1_eggs', title: 'Получить 6 яиц', type: 'COLLECT_ANIMAL_PRODUCT', filter: 'egg', target: 6, minLevel: 1, rewardCoins: 200 },
      { id: 'p1_flour', title: 'Произвести 20 ед. муки', type: 'PRODUCE_ITEM', filter: 'flour', target: 20, minLevel: 1, rewardCoins: 350 },
      { id: 'p1_coins', title: 'Заработать 5 000 монет', type: 'EARN_COINS', target: 5000, minLevel: 1, rewardCoins: 400 },
    ],
  },
  {
    id: 'project_2',
    order: 2,
    title: 'Главный поставщик городского рынка',
    description: 'Наладьте выпечку хлеба, молочное хозяйство и городские поставки.',
    icon: '🏪',
    nextGoalHint: 'Агропромышленный комплекс',
    reward: { coins: 8000, gems: 10, xp: 400, title: 'Поставщик города', decorId: 'lantern' },
    tasks: [
      { id: 'p2_bakery', title: 'Построить Пекарню', type: 'BUILD_STRUCTURE', filter: 'bakery', target: 1, minLevel: 1, rewardCoins: 300 },
      { id: 'p2_bread', title: 'Испечь 50 хлебов', type: 'PRODUCE_ITEM', filter: 'bread', target: 50, minLevel: 1, rewardCoins: 600 },
      { id: 'p2_cows', title: 'Развести 5 коров', type: 'OWN_ANIMAL', filter: 'cow', target: 5, minLevel: 2, rewardCoins: 700 },
      { id: 'p2_milk', title: 'Получить 100 ед. молока', type: 'COLLECT_ANIMAL_PRODUCT', filter: 'milk', target: 100, minLevel: 2, rewardCoins: 700 },
      { id: 'p2_orders', title: 'Выполнить 20 заказов', type: 'COMPLETE_ORDER', target: 20, minLevel: 1, rewardCoins: 900 },
      { id: 'p2_coins', title: 'Заработать 20 000 монет', type: 'EARN_COINS', target: 20000, minLevel: 1, rewardCoins: 1000 },
    ],
  },
  {
    id: 'project_3',
    order: 3,
    title: 'Агропромышленный комплекс',
    description: 'Запустите 3 новых цеха и масштабируйте переработку.',
    icon: '🏭',
    nextGoalHint: 'Торговая империя',
    reward: { coins: 15000, gems: 15, xp: 800, title: 'Агропромышленник', decorId: 'fountain' },
    tasks: [
      { id: 'p3_buildings', title: 'Построить 4 здания', type: 'BUILD_STRUCTURE', target: 4, minLevel: 2, rewardCoins: 1000 },
      { id: 'p3_animals', title: 'Иметь 12 животных', type: 'OWN_ANIMAL', target: 12, minLevel: 2, rewardCoins: 1200 },
      { id: 'p3_berries', title: 'Собрать 120 клубники', type: 'COLLECT_CROP', filter: 'strawberry', target: 120, minLevel: 3, rewardCoins: 1500 },
      { id: 'p3_prod', title: 'Произвести 100 товаров', type: 'PRODUCE_ITEM', target: 100, minLevel: 2, rewardCoins: 1500 },
      { id: 'p3_orders', title: 'Выполнить 40 заказов', type: 'COMPLETE_ORDER', target: 40, minLevel: 2, rewardCoins: 1800 },
    ],
  },
  {
    id: 'project_4',
    order: 4,
    title: 'Торговая империя',
    description: 'Расширьте владения и помогайте соседям развивать регион.',
    icon: '🚂',
    nextGoalHint: 'Фермерская столица',
    reward: { coins: 30000, gems: 25, xp: 1500, title: 'Торговый магнат', decorId: 'statue' },
    tasks: [
      { id: 'p4_land', title: 'Открыть 3 территории', type: 'EXPAND_LAND', target: 3, minLevel: 3, rewardCoins: 2000 },
      { id: 'p4_coins', title: 'Заработать 60 000 монет', type: 'EARN_COINS', target: 60000, minLevel: 3, rewardCoins: 2500 },
      { id: 'p4_prod', title: 'Произвести 200 товаров', type: 'PRODUCE_ITEM', target: 200, minLevel: 3, rewardCoins: 2500 },
      { id: 'p4_help', title: 'Помочь 10 соседям', type: 'HELP_PLAYER', target: 10, minLevel: 1, rewardCoins: 1500 },
    ],
  },
  {
    id: 'project_5',
    order: 5,
    title: 'Фермерская столица',
    description: 'Вершина развития! Создайте легендарную столицу сельского хозяйства.',
    icon: '👑',
    nextGoalHint: 'Престиж и мировое лидерство',
    reward: { coins: 50000, gems: 50, xp: 3000, title: 'Легенда фермерского мира', decorId: 'statue' },
    tasks: [
      { id: 'p5_land', title: 'Открыть все 4 территории', type: 'EXPAND_LAND', target: 4, minLevel: 7, rewardCoins: 4000 },
      { id: 'p5_buildings', title: 'Построить все 5 зданий', type: 'BUILD_STRUCTURE', target: 5, minLevel: 3, rewardCoins: 4000 },
      { id: 'p5_animals', title: 'Иметь 20 животных', type: 'OWN_ANIMAL', target: 20, minLevel: 4, rewardCoins: 4000 },
      { id: 'p5_orders', title: 'Выполнить 80 заказов', type: 'COMPLETE_ORDER', target: 80, minLevel: 3, rewardCoins: 5000 },
      { id: 'p5_level', title: 'Достичь 50 уровня', type: 'REACH_LEVEL', target: 50, minLevel: 1, rewardCoins: 10000 },
    ],
  },
];

export const GLOBAL_WORLD_PROJECT = {
  id: 'global_city_supply_1',
  title: 'Строительство Городского Рынка',
  description: 'Все фермеры региона вместе поставляют 100 000 ед. продукции для открытия Городской Ярмарки!',
  targetAmount: 100000,
  rewardText: '+10% бонус к заказам для всех участников',
};
