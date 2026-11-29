// Crop, produce, recipe, booster, and quest definitions
import {
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  BUILDINGS_CONFIG,
  CROPS_CONFIG,
  CROP_ORDER as SHARED_CROP_ORDER,
  DECORATIONS_CONFIG,
  GLOBAL_WORLD_PROJECT,
  GRAND_PROJECTS_CONFIG,
  INITIAL_ECONOMY,
  ORDER_CATEGORIES,
  PLOT_UNLOCK_COSTS as SHARED_PLOT_COSTS,
  PRODUCTION_RECIPES_CONFIG,
  TERRITORIES_CONFIG,
  XP_REWARDS,
  getBarnUpgradeCost,
  getCurrentSeason,
  getLeagueForLevel,
  getStageTitle,
  getXpForLevel,
} from '../shared/economy.js?v=20261129e';

export const CROPS = CROPS_CONFIG;
export const CROP_ORDER = SHARED_CROP_ORDER;
export const PLOT_UNLOCK_COSTS = SHARED_PLOT_COSTS;
export {
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  BUILDINGS_CONFIG,
  DECORATIONS_CONFIG,
  GLOBAL_WORLD_PROJECT,
  GRAND_PROJECTS_CONFIG,
  INITIAL_ECONOMY,
  ORDER_CATEGORIES,
  PRODUCTION_RECIPES_CONFIG,
  TERRITORIES_CONFIG,
  XP_REWARDS,
  getBarnUpgradeCost,
  getCurrentSeason,
  getLeagueForLevel,
  getStageTitle,
};

export function xpForLevel(level) {
  return getXpForLevel(level);
}

export const EXTRA_ITEMS = {
  apple: { id: 'apple', name: 'Яблоко', sellPrice: 40, icon: '🍎' },
  egg: { id: 'egg', name: 'Яйцо', sellPrice: 65, icon: '🥚' },
  milk: { id: 'milk', name: 'Молоко', sellPrice: 80, icon: '🥛' },
  wool: { id: 'wool', name: 'Шерсть', sellPrice: 95, icon: '🧶' },
  bacon: { id: 'bacon', name: 'Бекон', sellPrice: 140, icon: '🥓' },
  flour: { id: 'flour', name: 'Мука', sellPrice: 75, icon: '🌾' },
  bread: { id: 'bread', name: 'Хлеб', sellPrice: 220, icon: '🍞' },
  cheese: { id: 'cheese', name: 'Сыр', sellPrice: 220, icon: '🧀' },
  draniki: { id: 'draniki', name: 'Драники', sellPrice: 240, icon: '🥞' },
  pie: { id: 'pie', name: 'Ябл. пирог', sellPrice: 260, icon: '🥧' },
  salad: { id: 'salad', name: 'Салат', sellPrice: 320, icon: '🥗' },
  juice: { id: 'juice', name: 'Сок', sellPrice: 540, icon: '🧃' },
  fabric: { id: 'fabric', name: 'Ткань', sellPrice: 340, icon: '🧵' },
  scarf: { id: 'scarf', name: 'Шарф', sellPrice: 360, icon: '🧣' },
};

export const ALL_SELLABLE_ORDER = [
  'carrot',
  'wheat',
  'potato',
  'tomato',
  'strawberry',
  'corn',
  'apple',
  'egg',
  'milk',
  'wool',
  'bacon',
  'flour',
  'bread',
  'cheese',
  'draniki',
  'pie',
  'salad',
  'juice',
  'fabric',
  'scarf',
];

export const RECIPES = [
  {
    id: 'bread',
    name: 'Свежий хлеб',
    icon: '🍞',
    ingredients: { wheat: 3 },
    xp: 30,
    sellPrice: 115,
  },
  {
    id: 'cheese',
    name: 'Фермерский сыр',
    icon: '🧀',
    ingredients: { milk: 2 },
    xp: 55,
    sellPrice: 220,
  },
  {
    id: 'draniki',
    name: 'Драники',
    icon: '🥞',
    ingredients: { potato: 2, egg: 1 },
    xp: 45,
    sellPrice: 240,
  },
  {
    id: 'pie',
    name: 'Яблочный пирог',
    icon: '🥧',
    ingredients: { apple: 2, egg: 1 },
    xp: 50,
    sellPrice: 260,
  },
  {
    id: 'salad',
    name: 'Фермерский салат',
    icon: '🥗',
    ingredients: { carrot: 2, tomato: 1 },
    xp: 65,
    sellPrice: 320,
  },
  {
    id: 'scarf',
    name: 'Тёплый шарф',
    icon: '🧣',
    ingredients: { wool: 3 },
    xp: 75,
    sellPrice: 360,
  },
];

export const QUEST_TEMPLATES = [
  { id: 'plant', title: 'Посадить грядки', target: 3, rewardCoins: 70, rewardXp: 20, rewardFertilizer: 0 },
  { id: 'water', title: 'Полить грядки', target: 2, rewardCoins: 40, rewardXp: 15, rewardFertilizer: 1 },
  { id: 'trade', title: 'Продать урожай / выполнить заказ', target: 2, rewardCoins: 110, rewardXp: 30, rewardFertilizer: 0 },
];

export const CAT_UPGRADE_COSTS = [150, 300, 500, 800, 1200];

export const ACHIEVEMENTS = [
  { id: 'harvester', title: 'Первые плоды', desc: 'Собрать 15 ед. урожая', stat: 'harvested', target: 15, rewardCoins: 120, rewardXp: 25, rewardFertilizer: 1 },
  { id: 'orders', title: 'Любимец соседей', desc: 'Выполнить 3 заказа', stat: 'ordersDone', target: 3, rewardCoins: 220, rewardXp: 50, rewardFertilizer: 0 },
  { id: 'rich', title: 'Богатый фермер', desc: 'Заработать 2000 монет', stat: 'coinsEarned', target: 2000, rewardCoins: 300, rewardXp: 60, rewardFertilizer: 1 },
  { id: 'landlord', title: 'Большой участок', desc: 'Открыть все 6 грядок', stat: 'plotsUnlocked', target: 6, rewardCoins: 700, rewardXp: 150, rewardFertilizer: 2 },
];

export const COLLECTIONS = [
  {
    id: 'garden',
    name: 'Дары сада',
    rewardCoins: 320,
    rewardXp: 70,
    rewardFertilizer: 2,
    items: [
      { id: 'clover', name: 'Клевер удачи', icon: '🍀' },
      { id: 'ladybug', name: 'Божья коровка', icon: '🐞' },
      { id: 'mushroom', name: 'Лесной гриб', icon: '🍄' },
      { id: 'honey', name: 'Баночка мёда', icon: '🍯' },
    ],
  },
  {
    id: 'attic',
    name: 'Старинный чердак',
    rewardCoins: 450,
    rewardXp: 100,
    rewardFertilizer: 2,
    items: [
      { id: 'key', name: 'Золотой ключик', icon: '🔑' },
      { id: 'compass', name: 'Старый компас', icon: '🧭' },
      { id: 'amphora', name: 'Глиняный кувшин', icon: '🏺' },
      { id: 'map', name: 'Карта клада', icon: '📜' },
    ],
  },
];

export const STORY_QUESTS = [
  { id: 'sq1', title: 'Первые шаги', desc: 'Соберите первый урожай с грядки', stat: 'harvested', target: 3, rewardCoins: 80, rewardXp: 25, rewardFertilizer: 1 },
  { id: 'sq2', title: 'Сытая курочка', desc: 'Покормите курочку и соберите яйца', stat: 'eggsCollected', target: 2, rewardCoins: 110, rewardXp: 35, rewardFertilizer: 0 },
  { id: 'sq3', title: 'Свежая выпечка', desc: 'Испеките хлеб на кухне', stat: 'crafted', target: 1, rewardCoins: 150, rewardXp: 45, rewardFertilizer: 1 },
  { id: 'sq4', title: 'Выгодная сделка', desc: 'Выполните 1 заказ на доске заказов', stat: 'ordersDone', target: 1, rewardCoins: 200, rewardXp: 60, rewardFertilizer: 0 },
  { id: 'sq5', title: 'Расширение владений', desc: 'Откройте 3-ю грядку в магазине', stat: 'plotsUnlocked', target: 3, rewardCoins: 280, rewardXp: 80, rewardFertilizer: 2 },
];

export const PLOT_UNLOCK_COSTS_UNUSED = [];

export const FERTILIZER_PRICE = 30;
export const WATERING_CAN_PRICE = 250;
export const APPLE_COOLDOWN_MS = 60 * 1000;
export const CHICKEN_COOLDOWN_MS = 30 * 1000;
export const COW_COOLDOWN_MS = 40 * 1000;
export const SHEEP_COOLDOWN_MS = 50 * 1000;

// xpForLevel imported from shared/economy.js

export function getItemName(id) {
  return CROPS[id]?.name || EXTRA_ITEMS[id]?.name || id;
}

export function getItemSellPrice(id) {
  return CROPS[id]?.sellPrice || EXTRA_ITEMS[id]?.sellPrice || 0;
}

export function getItemIconHtml(id) {
  if (CROPS[id]) return getCropSvg(id, 'mature');
  const emoji = EXTRA_ITEMS[id]?.icon || '📦';
  return `<span class="emoji-item-icon">${emoji}</span>`;
}

export function getCropSvg(cropId, stage = 'mature') {
  if (stage === 'seedling') {
    return `
      <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
        <ellipse cx="32" cy="54" rx="14" ry="4" fill="rgba(0,0,0,0.22)"/>
        <path d="M32 52 C32 42, 32 34, 32 28" stroke="#4ca626" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <path d="M32 36 C24 32, 18 26, 20 20 C26 20, 31 26, 32 34 Z" fill="#6fd438" stroke="#2f6e12" stroke-width="2"/>
        <path d="M32 34 C40 30, 46 24, 44 18 C38 18, 33 24, 32 32 Z" fill="#88e84a" stroke="#2f6e12" stroke-width="2"/>
      </svg>`;
  }

  switch (cropId) {
    case 'carrot':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <path d="M32 24 C27 12, 20 10, 22 18 C24 22, 28 24, 32 24 Z" fill="#52c428" stroke="#255d10" stroke-width="2"/>
          <path d="M32 24 C32 10, 32 6, 36 12 C37 16, 35 22, 32 24 Z" fill="#6fe03a" stroke="#255d10" stroke-width="2"/>
          <path d="M32 24 C38 12, 45 11, 43 19 C41 23, 36 24, 32 24 Z" fill="#46b21f" stroke="#255d10" stroke-width="2"/>
          <path d="M22 26 C22 22, 42 22, 42 26 C41 37, 36 53, 32 57 C28 53, 23 37, 22 26 Z" fill="url(#carrotGrad)" stroke="#8c3605" stroke-width="2.2"/>
          <path d="M26 32 H33 M28 39 H35 M29 46 H33" stroke="#b94b08" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="28" cy="29" rx="2.5" ry="5" fill="rgba(255,255,255,0.28)" transform="rotate(-8 28 29)"/>
          <defs>
            <linearGradient id="carrotGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#ff9924"/>
              <stop offset="100%" stop-color="#e8580c"/>
            </linearGradient>
          </defs>
        </svg>`;
    case 'potato':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <ellipse cx="26" cy="40" rx="15" ry="11" transform="rotate(-14 26 40)" fill="#d69c4e" stroke="#6d4716" stroke-width="2.2"/>
          <ellipse cx="40" cy="36" rx="14" ry="11" transform="rotate(18 40 36)" fill="#e7b466" stroke="#6d4716" stroke-width="2.2"/>
          <ellipse cx="36" cy="31" rx="4" ry="2.2" fill="rgba(255,255,255,0.32)"/>
          <circle cx="22" cy="38" r="1.5" fill="#8b5b21"/>
          <circle cx="29" cy="44" r="1.4" fill="#8b5b21"/>
          <circle cx="44" cy="38" r="1.6" fill="#8b5b21"/>
          <circle cx="38" cy="42" r="1.3" fill="#8b5b21"/>
        </svg>`;
    case 'corn':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <path d="M25 14 C25 8, 39 8, 39 14 L41 44 C41 50, 23 50, 23 44 Z" fill="#ffd028" stroke="#9d6d04" stroke-width="2.2"/>
          <path d="M26 20 H38 M25 26 H39 M25 32 H39 M26 38 H38" stroke="#d99606" stroke-width="1.6"/>
          <path d="M30 14 V44 M34 14 V44" stroke="#d99606" stroke-width="1.5"/>
          <path d="M23 48 C15 40, 14 26, 19 20 C23 26, 25 36, 28 48 Z" fill="#58c42a" stroke="#255d10" stroke-width="2"/>
          <path d="M41 48 C49 40, 50 26, 45 20 C41 26, 39 36, 36 48 Z" fill="#49b01f" stroke="#255d10" stroke-width="2"/>
          <path d="M22 48 C26 42, 38 42, 42 48 C38 54, 26 54, 22 48 Z" fill="#67d934" stroke="#255d10" stroke-width="2"/>
        </svg>`;
    case 'tomato':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <circle cx="32" cy="36" r="18" fill="url(#tomatoGrad)" stroke="#7f130d" stroke-width="2.2"/>
          <ellipse cx="25" cy="29" rx="4.5" ry="3" transform="rotate(-25 25 29)" fill="rgba(255,255,255,0.38)"/>
          <path d="M32 20 C28 15, 22 17, 23 21 C26 22, 29 22, 32 21 C35 22, 38 22, 41 21 C42 17, 36 15, 32 20 Z" fill="#4ec325" stroke="#1e570c" stroke-width="1.8"/>
          <path d="M32 21 C32 14, 34 11, 36 12" stroke="#2f7e14" stroke-width="2.5" stroke-linecap="round" fill="none"/>
          <defs>
            <radialGradient id="tomatoGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stop-color="#ff5a47"/>
              <stop offset="100%" stop-color="#cc1912"/>
            </radialGradient>
          </defs>
        </svg>`;
    case 'wheat':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <path d="M32 56 V18" stroke="#c88d19" stroke-width="3.5" stroke-linecap="round"/>
          <ellipse cx="26" cy="24" rx="5" ry="3" transform="rotate(-35 26 24)" fill="#ffd84d" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="38" cy="24" rx="5" ry="3" transform="rotate(35 38 24)" fill="#ffd84d" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="26" cy="33" rx="5" ry="3" transform="rotate(-35 26 33)" fill="#ffc928" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="38" cy="33" rx="5" ry="3" transform="rotate(35 38 33)" fill="#ffc928" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="26" cy="42" rx="5" ry="3" transform="rotate(-35 26 42)" fill="#f2b818" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="38" cy="42" rx="5" ry="3" transform="rotate(35 38 42)" fill="#f2b818" stroke="#8f5d08" stroke-width="1.6"/>
          <ellipse cx="32" cy="14" rx="3.5" ry="6" fill="#ffe473" stroke="#8f5d08" stroke-width="1.6"/>
        </svg>`;
    case 'strawberry':
      return `
        <svg viewBox="0 0 64 64" class="crop-svg" aria-hidden="true">
          <path d="M20 26 C20 20, 44 20, 44 26 C44 40, 36 53, 32 56 C28 53, 20 40, 20 26 Z" fill="#ff3b4e" stroke="#82101d" stroke-width="2.2"/>
          <path d="M22 22 C26 16, 30 16, 32 21 C34 16, 38 16, 42 22 C37 24, 27 24, 22 22 Z" fill="#4ec325" stroke="#1e570c" stroke-width="1.8"/>
          <circle cx="27" cy="32" r="1.4" fill="#ffe77a"/>
          <circle cx="37" cy="32" r="1.4" fill="#ffe77a"/>
          <circle cx="32" cy="38" r="1.4" fill="#ffe77a"/>
          <circle cx="28" cy="44" r="1.4" fill="#ffe77a"/>
          <circle cx="36" cy="44" r="1.4" fill="#ffe77a"/>
        </svg>`;
    default:
      return '';
  }
}
