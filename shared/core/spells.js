// 4 magic schools (air, earth, fire, water) across 5 spell tiers

export const MAGIC_SCHOOLS = {
  air: { id: 'air', name: 'Воздух', color: '#38bdf8' },
  earth: { id: 'earth', name: 'Земля', color: '#84cc16' },
  fire: { id: 'fire', name: 'Огонь', color: '#f97316' },
  water: { id: 'water', name: 'Вода', color: '#3b82f6' },
};

export const SPELLS = {
  // Level 1
  magic_arrow: { id: 'magic_arrow', name: 'Магическая стрела', school: 'air', level: 1, manaCost: 5, target: 'enemy_stack', area: 'single', duration: 0, basePower: 15, powerScale: 10, effectType: 'damage', desc: 'Наносит прямой магический урон выбранному отряду.' },
  haste: { id: 'haste', name: 'Ускорение', school: 'air', level: 1, manaCost: 6, target: 'ally_stack', area: 'single', duration: 3, basePower: 3, powerScale: 0, effectType: 'buff_speed', desc: 'Увеличивает скорость отряда на +3 (+5 на эксперте Воздуха).' },
  shield: { id: 'shield', name: 'Щит веры', school: 'earth', level: 1, manaCost: 5, target: 'ally_stack', area: 'single', duration: 3, basePower: 15, powerScale: 0, effectType: 'buff_defense_pct', desc: 'Снижает входящий рукопашный урон на 15% (до 30%).' },
  stone_skin: { id: 'stone_skin', name: 'Каменная кожа', school: 'earth', level: 1, manaCost: 5, target: 'ally_stack', area: 'single', duration: 3, basePower: 3, powerScale: 0, effectType: 'buff_defense', desc: 'Увеличивает защиту отряда на +3 (+6 на эксперте Земли).' },
  bloodlust: { id: 'bloodlust', name: 'Жажда битвы', school: 'fire', level: 1, manaCost: 5, target: 'ally_stack', area: 'single', duration: 3, basePower: 3, powerScale: 0, effectType: 'buff_attack', desc: 'Увеличивает атаку отряда в ближнем бою на +3 (+6).' },
  curse: { id: 'curse', name: 'Проклятие', school: 'fire', level: 1, manaCost: 6, target: 'enemy_stack', area: 'single', duration: 3, basePower: 1, powerScale: 0, effectType: 'debuff_min_dmg', desc: 'Отряд противника наносит минимальный урон.' },
  bless: { id: 'bless', name: 'Благословение', school: 'water', level: 1, manaCost: 5, target: 'ally_stack', area: 'single', duration: 3, basePower: 1, powerScale: 0, effectType: 'buff_max_dmg', desc: 'Отряд наносит максимальный урон при каждой атаке.' },
  heal: { id: 'heal', name: 'Исцеление', school: 'water', level: 1, manaCost: 6, target: 'ally_stack', area: 'single', duration: 0, basePower: 20, powerScale: 10, effectType: 'heal', desc: 'Восстанавливает здоровье живым существам и снимает негативные чары.' },

  // Level 2
  lightning_bolt: { id: 'lightning_bolt', name: 'Молния', school: 'air', level: 2, manaCost: 10, target: 'enemy_stack', area: 'single', duration: 0, basePower: 25, powerScale: 20, effectType: 'damage', desc: 'Мощный разряд воздуха по одному отряду.' },
  entangle: { id: 'entangle', name: 'Опутывание', school: 'earth', level: 2, manaCost: 9, target: 'enemy_stack', area: 'single', duration: 3, basePower: 3, powerScale: 0, effectType: 'debuff_speed', desc: 'Снижает скорость цели на 25%–50%.' },
  fire_arrow: { id: 'fire_arrow', name: 'Огненная стрела', school: 'fire', level: 2, manaCost: 9, target: 'enemy_stack', area: 'single', duration: 0, basePower: 22, powerScale: 16, effectType: 'damage', desc: 'Поджигает отряд врага, игнорируя броню.' },
  ice_bolt: { id: 'ice_bolt', name: 'Ледяная стрела', school: 'water', level: 2, manaCost: 9, target: 'enemy_stack', area: 'single', duration: 0, basePower: 22, powerScale: 16, effectType: 'damage', desc: 'Пробивает цель ледяным шипом.' },

  // Level 3
  dispel: { id: 'dispel', name: 'Рассеивание', school: 'air', level: 3, manaCost: 10, target: 'any_stack', area: 'single', duration: 0, basePower: 1, powerScale: 0, effectType: 'dispel', desc: 'Снимает все положительные и отрицательные эффекты с цели.' },
  animate_dead: { id: 'animate_dead', name: 'Поднятие нежити', school: 'earth', level: 3, manaCost: 15, target: 'ally_undead', area: 'single', duration: 0, basePower: 30, powerScale: 35, effectType: 'resurrect_undead', desc: 'Восстанавливает павших воинов в отряде нежити.' },
  fireball: { id: 'fireball', name: 'Огненный шар', school: 'fire', level: 3, manaCost: 15, target: 'hex', area: 'radius_1', duration: 0, basePower: 30, powerScale: 18, effectType: 'aoe_damage', desc: 'Взрыв накрывает выбранный гекс и всех соседей.' },
  frost_ring: { id: 'frost_ring', name: 'Кольцо холода', school: 'water', level: 3, manaCost: 14, target: 'hex', area: 'ring_1', duration: 0, basePower: 25, powerScale: 16, effectType: 'aoe_damage', desc: 'Поражает все 6 клеток вокруг указанного гекса.' },

  // Level 4
  chain_lightning: { id: 'chain_lightning', name: 'Цепная молния', school: 'air', level: 4, manaCost: 24, target: 'enemy_stack', area: 'chain_4', duration: 0, basePower: 40, powerScale: 30, effectType: 'chain_damage', desc: 'Поражает до 4 отрядов, снижая урон вдвое с каждым скачком.' },
  meteor_shower: { id: 'meteor_shower', name: 'Метеоритный дождь', school: 'earth', level: 4, manaCost: 22, target: 'hex', area: 'radius_2', duration: 0, basePower: 40, powerScale: 24, effectType: 'aoe_damage', desc: 'Массированный обстрел крупной области на поле боя.' },
  armageddon_flame: { id: 'armageddon_flame', name: 'Огненный шквал', school: 'fire', level: 4, manaCost: 24, target: 'all', area: 'battlefield', duration: 0, basePower: 35, powerScale: 22, effectType: 'aoe_damage', desc: 'Огненная буря поражает все уязвимые к огню отряды на поле.' },
  prayer: { id: 'prayer', name: 'Молитва света', school: 'water', level: 4, manaCost: 20, target: 'ally_all', area: 'all_allies', duration: 3, basePower: 3, powerScale: 0, effectType: 'buff_all_stats', desc: 'Повышает атаку, защиту и скорость союзных отрядов.' },

  // Level 5
  summon_air: { id: 'summon_air', name: 'Призыв бури', school: 'air', level: 5, manaCost: 28, target: 'empty_hex', area: 'single', duration: 0, basePower: 4, powerScale: 2, effectType: 'summon', desc: 'Призывает отряд воздушных стражей на поле боя.' },
  implosion: { id: 'implosion', name: 'Взрыв бездны', school: 'earth', level: 5, manaCost: 30, target: 'enemy_stack', area: 'single', duration: 0, basePower: 100, powerScale: 55, effectType: 'damage', desc: 'Колоссальный точечный урон по одному вражескому отряду.' },
  infernal_nova: { id: 'infernal_nova', name: 'Сверхновая пепла', school: 'fire', level: 5, manaCost: 28, target: 'hex', area: 'radius_2', duration: 0, basePower: 55, powerScale: 30, effectType: 'aoe_damage', desc: 'Испепеляющий взрыв высочайшей мощи.' },
  resurrection: { id: 'resurrection', name: 'Воскрешение', school: 'water', level: 5, manaCost: 28, target: 'ally_stack', area: 'single', duration: 0, basePower: 50, powerScale: 45, effectType: 'resurrect', desc: 'Возвращает к жизни павших живых существ.' },
};

export const SPELL_LIST = Object.values(SPELLS);

export function computeSpellPower(spell, heroSpellPower, schoolRank = 0, sorceryRank = 0) {
  const base = spell.basePower + heroSpellPower * spell.powerScale;
  const schoolBonus = schoolRank > 0 ? 1 + schoolRank * 0.1 : 1;
  const sorceryBonus = sorceryRank > 0 ? 1 + sorceryRank * 0.05 : 1;
  return Math.round(base * schoolBonus * sorceryBonus);
}
