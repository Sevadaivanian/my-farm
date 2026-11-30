// 28 original secondary skills with 3 mastery ranks (basic=1, advanced=2, expert=3) and exact formulas

export const SKILL_RANKS = {
  1: { id: 'basic', name: 'Базовый' },
  2: { id: 'advanced', name: 'Продвинутый' },
  3: { id: 'expert', name: 'Экспертный' },
};

export const SKILLS = {
  offense: { id: 'offense', name: 'Натиск', category: 'combat', desc: '+10% / +20% / +30% к урону в ближнем бою', values: [0.10, 0.20, 0.30] },
  archery: { id: 'archery', name: 'Меткость', category: 'combat', desc: '+10% / +25% / +50% к урону стрелков', values: [0.10, 0.25, 0.50] },
  armorer: { id: 'armorer', name: 'Закалка', category: 'combat', desc: '-5% / -10% / -15% входящего физического урона', values: [0.05, 0.10, 0.15] },
  tactics: { id: 'tactics', name: 'Тактика', category: 'combat', desc: 'Расширенная зона расстановки: 2 / 4 / 6 линий и +1 / +2 / +3 инициативы в 1-м раунде', values: [1, 2, 3] },
  ballistics: { id: 'ballistics', name: 'Осадное дело', category: 'combat', desc: 'Усиливает катапульту при осаде: 1 / 2 / 2 прицельных выстрела', values: [1, 2, 3] },
  first_aid: { id: 'first_aid', name: 'Полевой лекарь', category: 'combat', desc: 'Восстанавливает 25 / 50 / 100 HP отряда за ход', values: [25, 50, 100] },
  artillery: { id: 'artillery', name: 'Баллиста', category: 'combat', desc: 'Автоматический залп осадной баллисты: ×1 / ×1.5 / ×2 урона', values: [1, 1.5, 2] },
  resistance: { id: 'resistance', name: 'Стойкость к чарам', category: 'combat', desc: '5% / 10% / 20% сопротивления вражеской магии', values: [0.05, 0.10, 0.20] },

  wisdom: { id: 'wisdom', name: 'Мудрость', category: 'magic', desc: 'Доступ к заклинаниям 3 / 4 / 5 уровня', values: [3, 4, 5] },
  intelligence: { id: 'intelligence', name: 'Резерв маны', category: 'magic', desc: '+25% / +50% / +100% к максимальному запасу маны', values: [0.25, 0.50, 1.00] },
  mysticism: { id: 'mysticism', name: 'Медитация', category: 'magic', desc: '+4 / +8 / +14 маны в начале каждого дня', values: [4, 8, 14] },
  sorcery: { id: 'sorcery', name: 'Чародейство', category: 'magic', desc: '+5% / +10% / +15% к урону боевых заклинаний', values: [0.05, 0.10, 0.15] },
  air_magic: { id: 'air_magic', name: 'Магия Воздуха', category: 'magic', desc: 'Снижает стоимость и усиливает заклинания Воздуха (ур. 1–3)', values: [1, 2, 3] },
  earth_magic: { id: 'earth_magic', name: 'Магия Земли', category: 'magic', desc: 'Снижает стоимость и усиливает заклинания Земли (ур. 1–3)', values: [1, 2, 3] },
  fire_magic: { id: 'fire_magic', name: 'Магия Огня', category: 'magic', desc: 'Снижает стоимость и усиливает заклинания Огня (ур. 1–3)', values: [1, 2, 3] },
  water_magic: { id: 'water_magic', name: 'Магия Воды', category: 'magic', desc: 'Снижает стоимость и усиливает заклинания Воды (ур. 1–3)', values: [1, 2, 3] },
  scholar: { id: 'scholar', name: 'Книжник', category: 'magic', desc: 'Обмен заклинаниями между героями до 2 / 3 / 4 уровня', values: [2, 3, 4] },
  necromancy: { id: 'necromancy', name: 'Некромантия', category: 'magic', desc: 'Поднимает 10% / 20% / 30% павших врагов в виде костяных воинов', values: [0.10, 0.20, 0.30] },

  logistics: { id: 'logistics', name: 'Логистика', category: 'movement', desc: '+10% / +20% / +30% к очкам передвижения по карте', values: [0.10, 0.20, 0.30] },
  pathfinding: { id: 'pathfinding', name: 'Следопытство', category: 'movement', desc: 'Снижает штраф сложной местности на 25% / 50% / 75%', values: [0.25, 0.50, 0.75] },
  navigation: { id: 'navigation', name: 'Навигация', category: 'movement', desc: '+50% / +100% / +150% к дальности передвижения по воде', values: [0.50, 1.00, 1.50] },
  scouting: { id: 'scouting', name: 'Разведка', category: 'scouting', desc: '+1 / +2 / +3 к радиусу обзора в тумане войны', values: [1, 2, 3] },
  eagle_eye: { id: 'eagle_eye', name: 'Наблюдательность', category: 'scouting', desc: '40% / 50% / 60% шанс изучить применённое врагом заклинание', values: [0.40, 0.50, 0.60] },

  estates: { id: 'estates', name: 'Казначейство', category: 'economy', desc: '+125 / +250 / +500 золота в день', values: [125, 250, 500] },
  learning: { id: 'learning', name: 'Просвещение', category: 'economy', desc: '+5% / +10% / +15% к получаемому опыту', values: [0.05, 0.10, 0.15] },

  leadership: { id: 'leadership', name: 'Лидерство', category: 'army', desc: '+1 / +2 / +3 к морали армии', values: [1, 2, 3] },
  luck: { id: 'luck', name: 'Удача', category: 'army', desc: '+1 / +2 / +3 к удаче армии', values: [1, 2, 3] },
  diplomacy: { id: 'diplomacy', name: 'Дипломатия', category: 'diplomacy', desc: 'Скидка 20% / 40% / 60% при найме нейтралов и откупе', values: [0.20, 0.40, 0.60] },
};

export const SKILL_IDS = Object.keys(SKILLS);
export const MAX_HERO_SKILLS = 8;

export function getSkillEffectValue(skillId, rank) {
  const skill = SKILLS[skillId];
  if (!skill || rank < 1 || rank > 3) return 0;
  return skill.values[rank - 1];
}
