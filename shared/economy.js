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
