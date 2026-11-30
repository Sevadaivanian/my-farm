// City building dependency tree (1 building per city per game day)
import { FACTION_IDS } from './factions.js';

export const COMMON_BUILDINGS = {
  town_hall: {
    id: 'town_hall', name: 'Ратуша', category: 'economy',
    cost: { gold: 0 }, requires: [], effect: { goldIncome: 500 },
    assetKey: 'buildings/town_hall',
  },
  city_hall: {
    id: 'city_hall', name: 'Магистрат', category: 'economy',
    cost: { gold: 2500, wood: 5, stone: 5 }, requires: ['town_hall', 'market'], effect: { goldIncome: 1500 },
    assetKey: 'buildings/city_hall',
  },
  capitol: {
    id: 'capitol', name: 'Капитолий', category: 'economy',
    cost: { gold: 8000, wood: 10, stone: 10, iron: 5 }, requires: ['city_hall', 'castle'], effect: { goldIncome: 4000 },
    assetKey: 'buildings/capitol',
  },
  market: {
    id: 'market', name: 'Рынок', category: 'economy',
    cost: { gold: 500, wood: 5 }, requires: ['town_hall'], effect: { marketAccess: true },
    assetKey: 'buildings/market',
  },
  blacksmith: {
    id: 'blacksmith', name: 'Кузница', category: 'military',
    cost: { gold: 1000, wood: 5, iron: 3 }, requires: ['town_hall'], effect: { siegeBallista: true },
    assetKey: 'buildings/blacksmith',
  },
  fort: {
    id: 'fort', name: 'Форт', category: 'defense',
    cost: { gold: 3000, wood: 10, stone: 10 }, requires: ['town_hall'], effect: { fortLevel: 1, walls: true },
    assetKey: 'buildings/fort',
  },
  citadel: {
    id: 'citadel', name: 'Цитадель', category: 'defense',
    cost: { gold: 4500, stone: 15, iron: 5 }, requires: ['fort'], effect: { fortLevel: 2, growthBonusPct: 0.5, towers: 1 },
    assetKey: 'buildings/citadel',
  },
  castle: {
    id: 'castle', name: 'Замок', category: 'defense',
    cost: { gold: 6500, wood: 10, stone: 20, iron: 10 }, requires: ['citadel'], effect: { fortLevel: 3, growthBonusPct: 1.0, towers: 3 },
    assetKey: 'buildings/castle',
  },
  mage_guild_1: {
    id: 'mage_guild_1', name: 'Гильдия магов I', category: 'magic',
    cost: { gold: 1500, wood: 5, stone: 5 }, requires: ['town_hall'], effect: { spellLevel: 1 },
    assetKey: 'buildings/mage_guild_1',
  },
  mage_guild_2: {
    id: 'mage_guild_2', name: 'Гильдия магов II', category: 'magic',
    cost: { gold: 2000, wood: 5, stone: 5, mercury: 2, crystals: 2 }, requires: ['mage_guild_1'], effect: { spellLevel: 2 },
    assetKey: 'buildings/mage_guild_2',
  },
  mage_guild_3: {
    id: 'mage_guild_3', name: 'Гильдия магов III', category: 'magic',
    cost: { gold: 3000, wood: 5, stone: 5, mercury: 4, crystals: 4, aether: 2 }, requires: ['mage_guild_2'], effect: { spellLevel: 3 },
    assetKey: 'buildings/mage_guild_3',
  },
  mage_guild_4: {
    id: 'mage_guild_4', name: 'Гильдия магов IV', category: 'magic',
    cost: { gold: 4500, stone: 10, mercury: 6, crystals: 6, aether: 4 }, requires: ['mage_guild_3'], effect: { spellLevel: 4 },
    assetKey: 'buildings/mage_guild_4',
  },
  mage_guild_5: {
    id: 'mage_guild_5', name: 'Гильдия магов V', category: 'magic',
    cost: { gold: 6000, stone: 10, mercury: 8, crystals: 8, aether: 8 }, requires: ['mage_guild_4'], effect: { spellLevel: 5 },
    assetKey: 'buildings/mage_guild_5',
  },
};

const FACTION_SPECIAL_BUILDINGS = {
  asterion: { id: 'special_faction', name: 'Академия Ордена', cost: { gold: 2500, wood: 5, stone: 5 }, requires: ['fort'], effect: { heroAttackBonus: 1, growthT6: 1 } },
  sylvan: { id: 'special_faction', name: 'Священная роща', cost: { gold: 2200, wood: 10, crystals: 4 }, requires: ['fort'], effect: { woodDaily: 1, growthT2: 2 } },
  mortis: { id: 'special_faction', name: 'Алтарь Некромантии', cost: { gold: 2400, stone: 10, mercury: 4 }, requires: ['mage_guild_1'], effect: { necromancyBonus: 0.08 } },
  mountain: { id: 'special_faction', name: 'Плавильня рун', cost: { gold: 2600, iron: 8, stone: 10 }, requires: ['blacksmith'], effect: { ironDaily: 1, defenseAura: 1 } },
  solar: { id: 'special_faction', name: 'Золотой караван-сарай', cost: { gold: 2500, wood: 5, mercury: 4 }, requires: ['market'], effect: { goldDaily: 500 } },
  ash: { id: 'special_faction', name: 'Серная кузница', cost: { gold: 2600, crystals: 6, stone: 5 }, requires: ['fort'], effect: { crystalsDaily: 1, attackAura: 1 } },
  north: { id: 'special_faction', name: 'Чертог Ярлов', cost: { gold: 2400, wood: 10, iron: 4 }, requires: ['fort'], effect: { moraleBonus: 1, growthT4: 1 } },
  maritime: { id: 'special_faction', name: 'Адмиралтейская верфь', cost: { gold: 2300, wood: 12, aether: 3 }, requires: ['market'], effect: { aetherDaily: 1, seaBonus: true } },
};

const DWELLING_COSTS = {
  1: { base: { gold: 500, wood: 5 }, upg: { gold: 800, wood: 5 } },
  2: { base: { gold: 900, wood: 5, stone: 5 }, upg: { gold: 1200, wood: 5, stone: 5 } },
  3: { base: { gold: 1400, wood: 5, stone: 5 }, upg: { gold: 1800, wood: 5, iron: 4 } },
  4: { base: { gold: 2000, stone: 10, iron: 4 }, upg: { gold: 2500, stone: 10, mercury: 3 } },
  5: { base: { gold: 2800, wood: 10, crystals: 4 }, upg: { gold: 3400, stone: 10, crystals: 5 } },
  6: { base: { gold: 4200, wood: 10, stone: 10, iron: 6 }, upg: { gold: 5200, iron: 8, aether: 4 } },
  7: { base: { gold: 8500, wood: 15, stone: 15, aether: 8 }, upg: { gold: 11000, stone: 20, aether: 12 } },
};

export function getFactionBuildings(factionId) {
  const buildings = {};
  for (const [id, b] of Object.entries(COMMON_BUILDINGS)) {
    buildings[id] = { ...b, factionId };
  }
  const spec = FACTION_SPECIAL_BUILDINGS[factionId] || FACTION_SPECIAL_BUILDINGS.asterion;
  buildings.special_faction = {
    ...spec,
    category: 'special',
    factionId,
    assetKey: `buildings/${factionId}_special`,
  };
  for (let tier = 1; tier <= 7; tier++) {
    const baseReqs = tier === 1 ? ['fort'] : [`dwell_t${tier - 1}_base`];
    buildings[`dwell_t${tier}_base`] = {
      id: `dwell_t${tier}_base`,
      name: `Жилище ${tier} ур.`,
      category: 'dwelling',
      factionId,
      tier,
      cost: DWELLING_COSTS[tier].base,
      requires: baseReqs,
      effect: { unlockCreatureTier: tier, upgraded: false },
      assetKey: `buildings/${factionId}_dwell_${tier}_base`,
    };
    buildings[`dwell_t${tier}_upg`] = {
      id: `dwell_t${tier}_upg`,
      name: `Улучш. жилище ${tier} ур.`,
      category: 'dwelling',
      factionId,
      tier,
      cost: DWELLING_COSTS[tier].upg,
      requires: [`dwell_t${tier}_base`],
      effect: { unlockCreatureTier: tier, upgraded: true },
      assetKey: `buildings/${factionId}_dwell_${tier}_upg`,
    };
  }
  return buildings;
}

export const ALL_FACTION_BUILDINGS = Object.fromEntries(
  FACTION_IDS.map((fId) => [fId, getFactionBuildings(fId)])
);
