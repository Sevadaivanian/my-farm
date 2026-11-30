// Artifacts across 9 categories, 5 rarities, and combo sets

export const ARTIFACT_SLOTS = ['weapon', 'armor', 'helmet', 'shield', 'boots', 'ring', 'amulet', 'magic_item', 'relic'];

export const ARTIFACT_RARITIES = {
  common: { id: 'common', name: 'Обычный', color: '#94a3b8' },
  uncommon: { id: 'uncommon', name: 'Необычный', color: '#22c55e' },
  rare: { id: 'rare', name: 'Редкий', color: '#3b82f6' },
  epic: { id: 'epic', name: 'Эпический', color: '#a855f7' },
  legendary: { id: 'legendary', name: 'Легендарный', color: '#f59e0b' },
};

export const ARTIFACTS = {
  iron_blade: { id: 'iron_blade', slot: 'weapon', rarity: 'common', name: 'Закалённый клинок', bonus: { attack: 2 }, setId: 'warden_set', assetKey: 'artifacts/iron_blade' },
  oak_shield: { id: 'oak_shield', slot: 'shield', rarity: 'common', name: 'Дубовый щит стража', bonus: { defense: 2 }, setId: 'warden_set', assetKey: 'artifacts/oak_shield' },
  steel_helm: { id: 'steel_helm', slot: 'helmet', rarity: 'uncommon', name: 'Шлем Ордена', bonus: { defense: 2, knowledge: 1 }, setId: 'warden_set', assetKey: 'artifacts/steel_helm' },
  chain_cuirass: { id: 'chain_cuirass', slot: 'armor', rarity: 'rare', name: 'Кираса рыцаря', bonus: { defense: 4 }, setId: 'warden_set', assetKey: 'artifacts/chain_cuirass' },

  wind_boots: { id: 'wind_boots', slot: 'boots', rarity: 'rare', name: 'Сапоги путника', bonus: { moveBonus: 400 }, setId: null, assetKey: 'artifacts/wind_boots' },
  ruby_ring: { id: 'ruby_ring', slot: 'ring', rarity: 'uncommon', name: 'Кольцо ярости', bonus: { attack: 1, morale: 1 }, setId: 'arcane_set', assetKey: 'artifacts/ruby_ring' },
  sapphire_amulet: { id: 'sapphire_amulet', slot: 'amulet', rarity: 'rare', name: 'Амулет ясного разума', bonus: { knowledge: 3 }, setId: 'arcane_set', assetKey: 'artifacts/sapphire_amulet' },
  astral_orb: { id: 'astral_orb', slot: 'magic_item', rarity: 'epic', name: 'Сфера Эфира', bonus: { spellPower: 4, manaRegen: 3 }, setId: 'arcane_set', assetKey: 'artifacts/astral_orb' },

  crown_of_realms: { id: 'crown_of_realms', slot: 'relic', rarity: 'legendary', name: 'Корона Владений', bonus: { attack: 4, defense: 4, spellPower: 4, knowledge: 4, morale: 2, luck: 2 }, setId: null, assetKey: 'artifacts/crown_of_realms' },
};

export const ARTIFACT_SETS = {
  warden_set: {
    id: 'warden_set',
    name: 'Доспех Хранителя Короны',
    requiredPieces: ['iron_blade', 'oak_shield', 'steel_helm', 'chain_cuirass'],
    setBonus: { attack: 4, defense: 4, hpBonusPct: 0.10 },
    desc: 'При сборе всех 4 предметов даёт +4 Атаки, +4 Защиты и +10% здоровья армии.',
  },
  arcane_set: {
    id: 'arcane_set',
    name: 'Регалии Архимага',
    requiredPieces: ['ruby_ring', 'sapphire_amulet', 'astral_orb'],
    setBonus: { spellPower: 5, knowledge: 5, spellDmgPct: 0.15 },
    desc: 'При сборе всех 3 предметов даёт +5 Силы магии, +5 Знаний и +15% к урону заклинаний.',
  },
};

export function getEquippedSetBonuses(equippedIds) {
  const eq = new Set(equippedIds || []);
  const activeSets = [];
  for (const setCfg of Object.values(ARTIFACT_SETS)) {
    if (setCfg.requiredPieces.every((id) => eq.has(id))) {
      activeSets.push(setCfg);
    }
  }
  return activeSets;
}
