// Single-player scenarios and multi-mission campaigns

export const SCENARIOS = [
  {
    id: 'border_skirmish',
    title: 'Пограничный конфликт',
    desc: 'Небольшая долина 36×36 для быстрой схватки 1 на 1.',
    size: 36,
    maxPlayers: 2,
    victoryType: 'eliminate_all',
    hasUnderground: false,
  },
  {
    id: 'four_crowns',
    title: 'Четыре Короны',
    desc: 'Классическое противостояние 4 держав на карте 72×72 с подземельем.',
    size: 72,
    maxPlayers: 4,
    victoryType: 'eliminate_all',
    hasUnderground: true,
  },
  {
    id: 'great_continent',
    title: 'Великий Континент',
    desc: 'Эпическая война до 8 игроков на карте 108×108.',
    size: 108,
    maxPlayers: 8,
    victoryType: 'eliminate_all',
    hasUnderground: true,
  },
  {
    id: 'crown_quest',
    title: 'Поход за Короной Владений',
    desc: 'Огромный мир 144×144: сокрушите врагов или захватите реликвию.',
    size: 144,
    maxPlayers: 8,
    victoryType: 'artifact_or_eliminate',
    targetArtifact: 'crown_of_realms',
    hasUnderground: true,
  },
];

export const CAMPAIGNS = [
  {
    id: 'rise_of_asterion',
    title: 'Восхождение Астериона',
    desc: 'Кампания из 3 глав о восстановлении Ордена Короны.',
    missions: [
      { id: 'c1_m1', title: 'Глава I: Рубеж Запада', scenarioId: 'border_skirmish', playerFaction: 'asterion', enemyFactions: ['mortis'] },
      { id: 'c1_m2', title: 'Глава II: Перевал Гномов', scenarioId: 'four_crowns', playerFaction: 'asterion', enemyFactions: ['mortis', 'ash', 'north'] },
      { id: 'c1_m3', title: 'Глава III: Трон Империи', scenarioId: 'crown_quest', playerFaction: 'asterion', enemyFactions: ['mortis', 'ash'] },
    ],
  },
];
