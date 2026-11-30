// AI Strategic & Tactical Engine (4 difficulties, strictly respects Fog of War)
import { ALL_FACTION_BUILDINGS } from '../core/buildings.js';
import { CREATURES } from '../core/creatures.js';
import { buildInCity, recruitCreature } from './city_economy.js';
import { executeBattleAction, getReachableHexes, hexDistance } from './hex_battle.js';
import { computeVisibleTiles, findPath } from './pathfinding.js';

export const AI_DIFFICULTIES = ['easy', 'normal', 'hard', 'expert'];

export function runAiBattleTurn(battle, aiSide = 'defender') {
  let guard = 0;
  while (!battle.winner && guard < 120) {
    guard += 1;
    const actor = battle.stacks.find((s) => s.uid === battle.activeUid);
    if (!actor || actor.side !== aiSide) break;

    const enemies = battle.stacks.filter((s) => s.count > 0 && s.side !== aiSide);
    if (enemies.length === 0) break;

    enemies.sort((a, b) => hexDistance(actor, a) - hexDistance(actor, b));
    const target = enemies[0];

    // If shooter and not blocked, shoot nearest/strongest enemy
    if (actor.shots > 0) {
      const adjacent = enemies.some((e) => hexDistance(actor, e) <= 1);
      if (!adjacent || actor.abilities.includes('no_melee_penalty')) {
        const res = executeBattleAction(battle, aiSide, { type: 'shoot', targetUid: target.uid });
        if (res.ok) continue;
      }
    }

    // If already adjacent, melee attack
    if (hexDistance(actor, target) <= 1) {
      const res = executeBattleAction(battle, aiSide, { type: 'attack', targetUid: target.uid });
      if (res.ok) continue;
    }

    // Move toward target and attack if reachable
    const reachable = getReachableHexes(battle, actor);
    if (reachable.length > 0) {
      reachable.sort((a, b) => hexDistance(a, target) - hexDistance(b, target));
      const best = reachable[0];
      if (hexDistance(best, target) <= 1) {
        const res = executeBattleAction(battle, aiSide, {
          type: 'attack',
          targetUid: target.uid,
          moveCol: best.col,
          moveRow: best.row,
        });
        if (res.ok) continue;
      }
      const resMove = executeBattleAction(battle, aiSide, { type: 'move', col: best.col, row: best.row });
      if (resMove.ok) continue;
    }

    executeBattleAction(battle, aiSide, { type: 'defend' });
  }
  return battle;
}

export function runAiStrategicTurn(state, aiSeat, moveHeroFn) {
  const wallet = state.resources[aiSeat];
  if (!wallet) return;

  // 1. Build in AI cities (priority: fort -> dwellings -> city_hall)
  const buildPriority = ['fort', 'dwell_t1_base', 'dwell_t2_base', 'market', 'city_hall', 'dwell_t3_base', 'citadel'];
  for (const city of state.cities.filter((c) => c.ownerSeat === aiSeat)) {
    if (!city.builtToday) {
      for (const bId of buildPriority) {
        if (!ALL_FACTION_BUILDINGS[city.factionId]?.[bId]) continue;
        const built = buildInCity(city, bId, wallet);
        if (built.ok) break;
      }
    }
    // Recruit available troops into AI hero if present, else city garrison
    const hero = state.heroes.find((h) => h.ownerSeat === aiSeat);
    if (hero) {
      for (let t = 7; t >= 1; t--) {
        const cId = `${city.factionId}_t${t}_base`;
        const avail = city.availableRecruits[cId] || 0;
        const c = CREATURES[cId];
        if (avail > 0 && c) {
          const affordable = Math.min(avail, Math.floor(wallet.gold / c.costGold));
          if (affordable > 0) {
            recruitCreature(city, hero.army, cId, affordable, wallet);
          }
        }
      }
    }
  }

  // 2. Move AI heroes strictly using Fog of War (visible tiles only!)
  const visible = computeVisibleTiles(state.map, state.heroes, state.cities, aiSeat);
  for (const hero of state.heroes.filter((h) => h.ownerSeat === aiSeat)) {
    const targets = state.map.objects.filter((o) => {
      if (o.z !== hero.z) return false;
      if (!visible.has(`${o.z},${o.x},${o.y}`)) return false;
      if (o.type === 'resource' || o.type === 'artifact') return true;
      if (o.type === 'mine' && o.ownerSeat !== aiSeat) return true;
      if (o.type === 'city' && o.ownerSeat !== aiSeat) return true;
      return false;
    });
    if (targets.length === 0) continue;
    targets.sort((a, b) => (Math.abs(a.x - hero.x) + Math.abs(a.y - hero.y)) - (Math.abs(b.x - hero.x) + Math.abs(b.y - hero.y)));
    const goal = targets[0];
    const found = findPath(state.map, { x: hero.x, y: hero.y, z: hero.z }, { x: goal.x, y: goal.y, z: goal.z }, hero);
    if (found && found.path.length > 0 && moveHeroFn) {
      moveHeroFn(state, aiSeat, hero.id, found.path);
    }
  }
}
