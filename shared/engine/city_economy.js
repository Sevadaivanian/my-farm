// City building, creature recruitment, daily/weekly economy, hero XP & army management
import { ALL_FACTION_BUILDINGS } from '../core/buildings.js';
import { CREATURES } from '../core/creatures.js';
import { FACTIONS } from '../core/factions.js';
import { MINE_DAILY_INCOME, RESOURCE_IDS } from '../core/resources.js';
import { MAX_HERO_SKILLS, SKILL_IDS, getSkillEffectValue } from '../core/skills.js';
import { SPELL_LIST } from '../core/spells.js';

export function hasEnoughResources(wallet, cost) {
  for (const [res, amt] of Object.entries(cost || {})) {
    if ((wallet[res] || 0) < amt) return false;
  }
  return true;
}

export function deductResources(wallet, cost) {
  for (const [res, amt] of Object.entries(cost || {})) {
    wallet[res] = (wallet[res] || 0) - amt;
  }
}

export function canBuildInCity(city, buildingId, wallet) {
  if (city.builtToday) return { ok: false, error: 'В этом городе сегодня уже построено здание' };
  if (city.buildings.includes(buildingId)) return { ok: false, error: 'Здание уже построено' };
  const factionBuildings = ALL_FACTION_BUILDINGS[city.factionId];
  const cfg = factionBuildings?.[buildingId];
  if (!cfg) return { ok: false, error: 'Неизвестное здание' };
  for (const req of cfg.requires) {
    if (!city.buildings.includes(req)) {
      return { ok: false, error: `Требуется: ${factionBuildings[req]?.name || req}` };
    }
  }
  if (!hasEnoughResources(wallet, cfg.cost)) {
    return { ok: false, error: 'Недостаточно ресурсов' };
  }
  return { ok: true, cfg };
}

export function buildInCity(city, buildingId, wallet) {
  const check = canBuildInCity(city, buildingId, wallet);
  if (!check.ok) return check;
  const { cfg } = check;
  deductResources(wallet, cfg.cost);
  city.buildings.push(buildingId);
  city.builtToday = true;

  if (cfg.effect?.fortLevel) city.fortLevel = Math.max(city.fortLevel || 0, cfg.effect.fortLevel);
  if (cfg.effect?.spellLevel) {
    city.mageGuildLevel = Math.max(city.mageGuildLevel || 0, cfg.effect.spellLevel);
    // Unlock spells for this guild level if not already generated
    if (!city.guildSpells) city.guildSpells = {};
    if (!city.guildSpells[cfg.effect.spellLevel]) {
      const pool = SPELL_LIST.filter((s) => s.level === cfg.effect.spellLevel).map((s) => s.id);
      city.guildSpells[cfg.effect.spellLevel] = pool.slice(0, 3);
    }
  }
  if (cfg.effect?.unlockCreatureTier) {
    const tier = cfg.effect.unlockCreatureTier;
    const cId = cfg.effect.upgraded ? `${city.factionId}_t${tier}_upg` : `${city.factionId}_t${tier}_base`;
    const creature = CREATURES[cId];
    if (creature) {
      city.availableRecruits[cId] = (city.availableRecruits[cId] || 0) + creature.growth;
    }
  }
  return { ok: true, building: cfg };
}

export function addToArmy(army, creatureId, count) {
  const existing = army.find((s) => s && s.creatureId === creatureId);
  if (existing) {
    existing.count += count;
    return true;
  }
  const emptyIdx = army.findIndex((s) => !s || s.count <= 0);
  if (emptyIdx !== -1) {
    army[emptyIdx] = { creatureId, count };
    return true;
  }
  if (army.length < 7) {
    army.push({ creatureId, count });
    return true;
  }
  return false;
}

export function recruitCreature(city, targetArmy, creatureId, count, wallet) {
  const qty = Math.floor(Number(count));
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: 'Некорректное количество' };
  const creature = CREATURES[creatureId];
  if (!creature || creature.factionId !== city.factionId) return { ok: false, error: 'Существо не принадлежит фракции города' };
  if (!city.buildings.includes(creature.requiresBuilding)) return { ok: false, error: 'Жилище не построено' };

  const avail = city.availableRecruits[creatureId] || 0;
  if (avail < qty) return { ok: false, error: 'Недостаточно доступных существ для найма' };

  const cost = { gold: creature.costGold * qty };
  if (creature.specialRes && creature.specialCost > 0) {
    cost[creature.specialRes] = creature.specialCost * qty;
  }
  if (!hasEnoughResources(wallet, cost)) return { ok: false, error: 'Недостаточно ресурсов' };

  const armyCopy = targetArmy.map((s) => (s ? { ...s } : null));
  if (!addToArmy(armyCopy, creatureId, qty)) {
    return { ok: false, error: 'Все 7 слотов армии заняты' };
  }

  deductResources(wallet, cost);
  city.availableRecruits[creatureId] -= qty;
  targetArmy.length = 0;
  targetArmy.push(...armyCopy);
  return { ok: true, recruited: qty, creatureId };
}

export function upgradeArmyStack(city, army, slotIdx, wallet) {
  const stack = army[slotIdx];
  if (!stack || stack.count <= 0) return { ok: false, error: 'Слот пуст' };
  const base = CREATURES[stack.creatureId];
  if (!base || !base.upgradesTo) return { ok: false, error: 'Улучшение недоступно' };
  const upg = CREATURES[base.upgradesTo];
  if (!upg || upg.factionId !== city.factionId) return { ok: false, error: 'Невозможно улучшить в этом городе' };
  if (!city.buildings.includes(upg.requiresBuilding)) return { ok: false, error: 'Улучшенное жилище не построено' };

  const cost = { gold: Math.max(10, upg.costGold - base.costGold) * stack.count };
  if (upg.specialRes && upg.specialCost > base.specialCost) {
    cost[upg.specialRes] = (upg.specialCost - base.specialCost) * stack.count;
  }
  if (!hasEnoughResources(wallet, cost)) return { ok: false, error: 'Недостаточно ресурсов для улучшения' };

  deductResources(wallet, cost);
  stack.creatureId = upg.id;
  return { ok: true, stack };
}

export function computeCityDailyGold(city) {
  let gold = 500;
  if (city.buildings.includes('city_hall')) gold = 1500;
  if (city.buildings.includes('capitol')) gold = 4000;
  if (city.factionId === 'solar' && city.buildings.includes('special_faction')) gold += 500;
  const mult = FACTIONS[city.factionId]?.economyBonus?.goldIncomeBonus || 1;
  return Math.round(gold * mult);
}

export function getHeroMaxMana(hero) {
  let base = Math.max(1, hero.knowledge) * 10;
  if (hero.skills?.intelligence) {
    base = Math.round(base * (1 + getSkillEffectValue('intelligence', hero.skills.intelligence)));
  }
  return base;
}

export function getXpForHeroLevel(level) {
  return Math.round(1000 * Math.pow(1.28, Math.max(0, level - 1)));
}

export function awardHeroXp(hero, rawXp, rng = Math.random) {
  const learnBonus = hero.skills?.learning ? getSkillEffectValue('learning', hero.skills.learning) : 0;
  hero.xp = (hero.xp || 0) + Math.round(rawXp * (1 + learnBonus));
  const levelUps = [];
  while (hero.xp >= getXpForHeroLevel(hero.level)) {
    hero.xp -= getXpForHeroLevel(hero.level);
    hero.level += 1;
    const faction = FACTIONS[hero.factionId];
    const cls = faction?.heroClasses.find((c) => c.id === hero.heroClass) || faction?.heroClasses[0];
    const weights = cls?.growthWeights || { attack: 25, defense: 25, spellPower: 25, knowledge: 25 };
    const roll = rng() * 100;
    let stat = 'attack';
    if (roll < weights.attack) stat = 'attack';
    else if (roll < weights.attack + weights.defense) stat = 'defense';
    else if (roll < weights.attack + weights.defense + weights.spellPower) stat = 'spellPower';
    else stat = 'knowledge';
    hero[stat] = (hero[stat] || 1) + 1;
    hero.maxMana = getHeroMaxMana(hero);

    // Grant up to 2 skill choices or auto-upgrade for AI
    const currentSkills = Object.keys(hero.skills || {});
    const candidates = SKILL_IDS.filter((sId) => {
      const rank = hero.skills?.[sId] || 0;
      if (rank >= 3) return false;
      if (rank === 0 && currentSkills.length >= MAX_HERO_SKILLS) return false;
      return true;
    });
    const offered = [];
    for (let i = 0; i < 2 && candidates.length > 0; i++) {
      const pickIdx = Math.floor(rng() * candidates.length);
      offered.push(candidates.splice(pickIdx, 1)[0]);
    }
    levelUps.push({ level: hero.level, statGained: stat, offeredSkills: offered });
  }
  return levelUps;
}

export function applyNewDayForPlayer(state, seat) {
  const wallet = state.resources[seat];
  if (!wallet) return;
  const playerCities = state.cities.filter((c) => c.ownerSeat === seat);
  for (const c of playerCities) {
    c.builtToday = false;
    wallet.gold += computeCityDailyGold(c);
    if (c.factionId === 'sylvan' && c.buildings.includes('special_faction')) wallet.wood += 1;
    if (c.factionId === 'mountain' && c.buildings.includes('special_faction')) wallet.iron += 1;
    if (c.factionId === 'ash' && c.buildings.includes('special_faction')) wallet.crystals += 1;
    if (c.factionId === 'maritime' && c.buildings.includes('special_faction')) wallet.aether += 1;
  }

  for (const obj of state.map.objects) {
    if (obj.type === 'mine' && obj.ownerSeat === seat && RESOURCE_IDS.includes(obj.subtype)) {
      wallet[obj.subtype] += MINE_DAILY_INCOME[obj.subtype] || 1;
    }
  }

  const isNewWeek = state.day > 1 && (state.day - 1) % 7 === 0;
  if (isNewWeek) {
    for (const c of playerCities) {
      const fortMult = c.fortLevel >= 3 ? 2.0 : c.fortLevel === 2 ? 1.5 : 1.0;
      for (let tier = 1; tier <= 7; tier++) {
        const upgId = `${c.factionId}_t${tier}_upg`;
        const baseId = `${c.factionId}_t${tier}_base`;
        if (c.buildings.includes(`dwell_t${tier}_upg`)) {
          c.availableRecruits[upgId] = (c.availableRecruits[upgId] || 0) + Math.floor(CREATURES[upgId].growth * fortMult);
        } else if (c.buildings.includes(`dwell_t${tier}_base`)) {
          c.availableRecruits[baseId] = (c.availableRecruits[baseId] || 0) + Math.floor(CREATURES[baseId].growth * fortMult);
        }
      }
    }
  }

  for (const h of state.heroes) {
    if (h.ownerSeat !== seat) continue;
    const bonus = FACTIONS[h.factionId]?.economyBonus;
    h.movePoints = h.maxMovePoints;
    const regen = 2 + (h.skills?.mysticism ? getSkillEffectValue('mysticism', h.skills.mysticism) : 0);
    h.maxMana = getHeroMaxMana(h);
    h.mana = Math.min(h.maxMana, h.mana + regen);
    if (bonus?.goldIncomeBonus && h.skills?.estates) {
      wallet.gold += getSkillEffectValue('estates', h.skills.estates);
    }
  }
}
