// 7 core resources and market exchange formulas for Crown of Realms

export const RESOURCES = {
  gold: { id: 'gold', name: 'Золото', baseValue: 1, icon: '🪙', color: '#f59e0b' },
  wood: { id: 'wood', name: 'Древесина', baseValue: 125, icon: '🪵', color: '#92400e' },
  iron: { id: 'iron', name: 'Железо', baseValue: 150, icon: '⛓️', color: '#64748b' },
  stone: { id: 'stone', name: 'Камень', baseValue: 125, icon: '🪨', color: '#94a3b8' },
  mercury: { id: 'mercury', name: 'Ртуть', baseValue: 350, icon: '⚗️', color: '#06b6d4' },
  crystals: { id: 'crystals', name: 'Кристаллы', baseValue: 350, icon: '💎', color: '#ec4899' },
  aether: { id: 'aether', name: 'Эфир', baseValue: 400, icon: '✨', color: '#8b5cf6' },
};

export const RESOURCE_IDS = Object.keys(RESOURCES);

export const STARTING_RESOURCES = {
  easy: { gold: 20000, wood: 20, iron: 10, stone: 20, mercury: 6, crystals: 6, aether: 4 },
  normal: { gold: 15000, wood: 15, iron: 6, stone: 15, mercury: 4, crystals: 4, aether: 2 },
  hard: { gold: 10000, wood: 10, iron: 4, stone: 10, mercury: 2, crystals: 2, aether: 1 },
  expert: { gold: 5000, wood: 6, iron: 2, stone: 6, mercury: 1, crystals: 1, aether: 0 },
};

export const MINE_DAILY_INCOME = {
  gold: 1000,
  wood: 2,
  stone: 2,
  iron: 1,
  mercury: 1,
  crystals: 1,
  aether: 1,
};

/**
 * Market exchange rate: how many units of `fromRes` are required per 1 unit of `toRes` (or gold).
 * More markets owned improve rates, capped to prevent infinite arbitrage.
 */
export function getMarketExchangeCost(fromRes, toRes, marketCount = 1) {
  if (fromRes === toRes) return null;
  const effMarkets = Math.max(1, Math.min(7, marketCount));
  const penalty = Math.max(1.8, 4.5 - (effMarkets - 1) * 0.45);
  const fromVal = RESOURCES[fromRes]?.baseValue || 1;
  const toVal = RESOURCES[toRes]?.baseValue || 1;
  if (toRes === 'gold') {
    // Selling resource for gold
    return { giveAmount: 1, receiveAmount: Math.max(1, Math.floor(fromVal / penalty)) };
  }
  const giveAmount = Math.max(1, Math.ceil((toVal * penalty) / fromVal));
  return { giveAmount, receiveAmount: 1 };
}
