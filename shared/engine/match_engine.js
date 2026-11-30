// Complete turn-based match engine (used by Durable Object MatchRoom & tests)
import { ARTIFACTS, getEquippedSetBonuses } from '../core/artifacts.js';
import { FACTIONS, HERO_TEMPLATES } from '../core/factions.js';
import { STARTING_RESOURCES } from '../core/resources.js';
import { runAiBattleTurn, runAiStrategicTurn } from './ai_engine.js';
import { addToArmy, applyNewDayForPlayer, awardHeroXp, buildInCity, getHeroMaxMana, recruitCreature } from './city_economy.js';
import { createBattleState, executeBattleAction } from './hex_battle.js';
import { generateAdventureMap } from './map_generator.js';
import { computeHeroMaxMovePoints, computeVisibleTiles, getTileMoveCost } from './pathfinding.js';

export function createMatchState({
  gameId = 'match_1',
  mode = 'single',
  scenarioId = 'border_skirmish',
  mapSize = 36,
  hasUnderground = false,
  difficulty = 'normal',
  seed = 1001,
  players = [
    { seat: 0, userId: 'u1', factionId: 'asterion', isAi: false },
    { seat: 1, userId: null, factionId: 'mortis', isAi: true },
  ],
} = {}) {
  const factionIds = players.map((p) => p.factionId);
  const map = generateAdventureMap({
    size: mapSize,
    seed,
    playerCount: players.length,
    hasUnderground,
    factionIds,
  });

  const resources = {};
  const cities = [];
  const heroes = [];

  for (const p of players) {
    resources[p.seat] = { ...(STARTING_RESOURCES[difficulty] || STARTING_RESOURCES.normal) };
    const cityObj = map.objects.find((o) => o.type === 'city' && o.ownerSeat === p.seat);
    const tpl = HERO_TEMPLATES.find((h) => h.factionId === p.factionId) || HERO_TEMPLATES[0];
    const cls = FACTIONS[p.factionId].heroClasses[0];

    const city = {
      id: `city_seat_${p.seat}`,
      mapObjectId: cityObj?.id,
      factionId: p.factionId,
      ownerSeat: p.seat,
      name: `${FACTIONS[p.factionId].shortName} Цитадель`,
      x: cityObj?.x ?? 4,
      y: cityObj?.y ?? 4,
      z: 0,
      builtToday: false,
      fortLevel: 0,
      mageGuildLevel: 0,
      buildings: ['town_hall', 'dwell_t1_base'],
      availableRecruits: { [`${p.factionId}_t1_base`]: 14 },
      garrison: [],
    };
    cities.push(city);

    const hero = {
      id: `hero_seat_${p.seat}`,
      ownerSeat: p.seat,
      factionId: p.factionId,
      templateId: tpl.id,
      name: tpl.name,
      heroClass: cls.id,
      level: 1,
      xp: 0,
      attack: cls.baseStats.attack,
      defense: cls.baseStats.defense,
      spellPower: cls.baseStats.spellPower,
      knowledge: cls.baseStats.knowledge,
      mana: cls.baseStats.knowledge * 10,
      maxMana: cls.baseStats.knowledge * 10,
      skills: {},
      spells: [tpl.startingSpell],
      artifacts: [],
      movePoints: 1500,
      maxMovePoints: 1500,
      x: city.x,
      y: Math.min(map.height - 1, city.y + 1),
      z: 0,
      army: [
        { creatureId: `${p.factionId}_t1_base`, count: 16 },
        { creatureId: `${p.factionId}_t2_base`, count: 6 },
      ],
    };
    hero.maxMana = getHeroMaxMana(hero);
    hero.mana = hero.maxMana;
    hero.maxMovePoints = computeHeroMaxMovePoints(hero, FACTIONS[p.factionId].economyBonus);
    hero.movePoints = hero.maxMovePoints;
    heroes.push(hero);
  }

  return {
    gameId,
    mode,
    scenarioId,
    status: 'active',
    day: 1,
    currentTurnSeat: players[0].seat,
    version: 1,
    winnerSeat: null,
    players: players.map((p) => ({ ...p, status: 'active' })),
    resources,
    cities,
    heroes,
    map,
    activeBattle: null,
  };
}

export function moveHeroOnMap(state, seat, heroId, path) {
  if (state.status !== 'active') return { ok: false, error: 'Партия завершена' };
  if (state.currentTurnSeat !== seat) return { ok: false, error: 'Сейчас не ваш ход' };
  if (state.activeBattle) return { ok: false, error: 'Завершите текущее сражение' };
  const hero = state.heroes.find((h) => h.id === heroId && h.ownerSeat === seat);
  if (!hero) return { ok: false, error: 'Герой не найден' };
  if (!Array.isArray(path) || path.length === 0) return { ok: false, error: 'Пустой маршрут' };

  const events = [];
  for (const step of path) {
    if (step.z !== hero.z) return { ok: false, error: 'Нельзя сменить уровень без портала' };
    const dx = Math.abs(step.x - hero.x);
    const dy = Math.abs(step.y - hero.y);
    if (dx > 1 || dy > 1 || (dx === 0 && dy === 0)) {
      return { ok: false, error: 'Некорректный шаг маршрута' };
    }
    const terrainId = state.map.layers[hero.z]?.[step.y]?.[step.x];
    const baseCost = getTileMoveCost(terrainId, hero);
    if (baseCost === Infinity) return { ok: false, error: 'Непроходимая клетка' };
    const stepCost = dx === 1 && dy === 1 ? Math.round(baseCost * 1.41) : baseCost;
    if (hero.movePoints < stepCost) break;

    hero.movePoints -= stepCost;
    hero.x = step.x;
    hero.y = step.y;

    // Interact with objects on tile
    const objIdx = state.map.objects.findIndex((o) => o.z === hero.z && o.x === hero.x && o.y === hero.y);
    if (objIdx !== -1) {
      const obj = state.map.objects[objIdx];
      if (obj.type === 'resource') {
        state.resources[seat][obj.subtype] += obj.amount || 1;
        state.map.objects.splice(objIdx, 1);
        events.push({ type: 'collect_resource', resource: obj.subtype, amount: obj.amount });
      } else if (obj.type === 'artifact') {
        hero.artifacts.push(obj.subtype);
        const art = ARTIFACTS[obj.subtype];
        if (art?.bonus?.attack) hero.attack += art.bonus.attack;
        if (art?.bonus?.defense) hero.defense += art.bonus.defense;
        if (art?.bonus?.spellPower) hero.spellPower += art.bonus.spellPower;
        if (art?.bonus?.knowledge) hero.knowledge += art.bonus.knowledge;
        hero.maxMovePoints = computeHeroMaxMovePoints(hero, FACTIONS[hero.factionId].economyBonus);
        const sets = getEquippedSetBonuses(hero.artifacts);
        state.map.objects.splice(objIdx, 1);
        events.push({ type: 'collect_artifact', artifactId: obj.subtype, activeSets: sets.map((s) => s.id) });
      } else if (obj.type === 'mine') {
        obj.ownerSeat = seat;
        events.push({ type: 'capture_mine', mineId: obj.id, resource: obj.subtype });
      } else if (obj.type === 'shrine') {
        hero.mana = hero.maxMana;
        events.push({ type: 'visit_shrine', shrineId: obj.id });
      } else if (obj.type === 'teleport' || obj.type === 'portal_gate') {
        if (obj.target) {
          hero.z = obj.target.z;
          hero.x = obj.target.x;
          hero.y = obj.target.y;
          events.push({ type: 'teleport', to: obj.target });
        }
      } else if (obj.type === 'neutral') {
        const battle = createBattleState({
          id: `battle_${state.version}`,
          seed: state.version * 7919,
          attackerHero: hero,
          attackerArmy: hero.army,
          defenderArmy: [{ creatureId: obj.subtype, count: obj.count }],
        });
        battle.context = { type: 'neutral', objectId: obj.id, attackerSeat: seat, heroId: hero.id };
        state.activeBattle = battle;
        events.push({ type: 'battle_started', battleId: battle.id });
        break;
      } else if (obj.type === 'city') {
        const city = state.cities.find((c) => c.mapObjectId === obj.id || (c.x === obj.x && c.y === obj.y));
        if (city && city.ownerSeat !== seat) {
          if (city.garrison.length > 0) {
            const battle = createBattleState({
              id: `siege_${state.version}`,
              seed: state.version * 7919,
              attackerHero: hero,
              attackerArmy: hero.army,
              defenderArmy: city.garrison,
              isSiege: true,
              fortLevel: city.fortLevel,
            });
            battle.context = { type: 'siege', cityId: city.id, attackerSeat: seat, heroId: hero.id };
            state.activeBattle = battle;
            events.push({ type: 'siege_started', battleId: battle.id });
            break;
          } else {
            city.ownerSeat = seat;
            obj.ownerSeat = seat;
            events.push({ type: 'capture_city', cityId: city.id });
          }
        }
      }
    }

    // Check enemy hero encounter
    const enemyHero = state.heroes.find((h) => h.ownerSeat !== seat && h.z === hero.z && h.x === hero.x && h.y === hero.y);
    if (enemyHero) {
      const battle = createBattleState({
        id: `pvp_${state.version}`,
        seed: state.version * 7919,
        attackerHero: hero,
        attackerArmy: hero.army,
        defenderHero: enemyHero,
        defenderArmy: enemyHero.army,
      });
      battle.context = { type: 'hero', attackerSeat: seat, heroId: hero.id, defenderHeroId: enemyHero.id };
      state.activeBattle = battle;
      events.push({ type: 'hero_battle_started', battleId: battle.id });
      break;
    }
  }

  // If AI triggered a battle against neutral/player, auto-resolve if AI is attacker
  const player = state.players.find((p) => p.seat === seat);
  if (player?.isAi && state.activeBattle) {
    while (!state.activeBattle.winner) {
      const act = state.activeBattle.stacks.find((s) => s.uid === state.activeBattle.activeUid);
      if (!act) break;
      runAiBattleTurn(state.activeBattle, act.side);
    }
    resolveFinishedBattle(state);
  }

  state.version += 1;
  checkMatchVictory(state);
  return { ok: true, events };
}

export function resolveFinishedBattle(state) {
  const b = state.activeBattle;
  if (!b || !b.winner) return;

  const ctx = b.context || {};
  const hero = state.heroes.find((h) => h.id === ctx.heroId);
  if (b.winner === 'attacker' && hero) {
    // Sync surviving attacker stacks back to hero
    hero.army = b.stacks
      .filter((s) => s.side === 'attacker' && s.count > 0)
      .map((s) => ({ creatureId: s.creatureId, count: s.count }));
    awardHeroXp(hero, 350);
    if (ctx.type === 'neutral') {
      state.map.objects = state.map.objects.filter((o) => o.id !== ctx.objectId);
    } else if (ctx.type === 'siege') {
      const city = state.cities.find((c) => c.id === ctx.cityId);
      if (city) {
        city.ownerSeat = ctx.attackerSeat;
        city.garrison = [];
      }
    } else if (ctx.type === 'hero') {
      state.heroes = state.heroes.filter((h) => h.id !== ctx.defenderHeroId);
    }
  } else if (b.winner === 'defender') {
    if (hero) {
      state.heroes = state.heroes.filter((h) => h.id !== hero.id);
    }
  }

  state.activeBattle = null;
  checkMatchVictory(state);
}

export function checkMatchVictory(state) {
  for (const p of state.players) {
    if (p.status !== 'active') continue;
    const hasCity = state.cities.some((c) => c.ownerSeat === p.seat);
    const hasHero = state.heroes.some((h) => h.ownerSeat === p.seat);
    if (!hasCity && !hasHero) {
      p.status = 'eliminated';
    }
  }
  const alive = state.players.filter((p) => p.status === 'active');
  if (alive.length === 1) {
    state.status = 'finished';
    state.winnerSeat = alive[0].seat;
  }
}

export function endPlayerTurn(state, seat) {
  if (state.status !== 'active') return { ok: false, error: 'Партия завершена' };
  if (state.currentTurnSeat !== seat) return { ok: false, error: 'Сейчас не ваш ход' };
  if (state.activeBattle) return { ok: false, error: 'Завершите бой перед передачей хода' };

  const activeSeats = state.players.filter((p) => p.status === 'active').map((p) => p.seat);
  const idx = activeSeats.indexOf(seat);
  const nextIdx = (idx + 1) % activeSeats.length;
  if (nextIdx === 0) {
    state.day += 1;
    for (const s of activeSeats) applyNewDayForPlayer(state, s);
  }
  state.currentTurnSeat = activeSeats[nextIdx];
  state.version += 1;

  // Run consecutive AI turns automatically
  let aiGuard = 0;
  while (state.status === 'active' && aiGuard < 8) {
    const curPlayer = state.players.find((p) => p.seat === state.currentTurnSeat);
    if (!curPlayer || !curPlayer.isAi) break;
    aiGuard += 1;
    runAiStrategicTurn(state, curPlayer.seat, moveHeroOnMap);
    const curActive = state.players.filter((p) => p.status === 'active').map((p) => p.seat);
    const cIdx = curActive.indexOf(curPlayer.seat);
    const nIdx = (cIdx + 1) % curActive.length;
    if (nIdx === 0) {
      state.day += 1;
      for (const s of curActive) applyNewDayForPlayer(state, s);
    }
    state.currentTurnSeat = curActive[nIdx];
    state.version += 1;
  }

  return { ok: true };
}

export function projectStateForSeat(state, seat) {
  const visible = computeVisibleTiles(state.map, state.heroes, state.cities, seat);
  return {
    gameId: state.gameId,
    mode: state.mode,
    scenarioId: state.scenarioId,
    status: state.status,
    day: state.day,
    currentTurnSeat: state.currentTurnSeat,
    version: state.version,
    winnerSeat: state.winnerSeat,
    mySeat: seat,
    players: state.players,
    resources: state.resources[seat],
    cities: state.cities.filter((c) => c.ownerSeat === seat || visible.has(`${c.z},${c.x},${c.y}`)),
    heroes: state.heroes.filter((h) => h.ownerSeat === seat || visible.has(`${h.z},${h.x},${h.y}`)),
    visibleTiles: Array.from(visible),
    map: {
      width: state.map.width,
      height: state.map.height,
      hasUnderground: state.map.hasUnderground,
      layers: state.map.layers,
      objects: state.map.objects.filter((o) => o.ownerSeat === seat || visible.has(`${o.z},${o.x},${o.y}`)),
    },
    activeBattle: state.activeBattle,
  };
}
