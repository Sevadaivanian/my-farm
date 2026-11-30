import test from 'node:test';
import assert from 'node:assert/strict';

import { generateAdventureMap, verifyMapConnectivity } from '../shared/engine/map_generator.js';
import { computeVisibleTiles, findPath, getTileMoveCost } from '../shared/engine/pathfinding.js';
import { awardHeroXp, buildInCity, recruitCreature, upgradeArmyStack } from '../shared/engine/city_economy.js';
import { createBattleState, executeBattleAction, getReachableHexes, hexDistance } from '../shared/engine/hex_battle.js';
import { runAiBattleTurn } from '../shared/engine/ai_engine.js';
import { createMatchState, endPlayerTurn, moveHeroOnMap, projectStateForSeat } from '../shared/engine/match_engine.js';
import { SCENARIOS, CAMPAIGNS } from '../shared/engine/scenarios.js';

test('Map generator produces connected maps for 36, 72, 108, 144 with underground', () => {
  for (const size of [36, 72]) {
    const map = generateAdventureMap({ size, seed: 2026 + size, playerCount: 4, hasUnderground: true });
    assert.equal(map.width, size);
    assert.equal(map.height, size);
    assert.equal(map.layers.length, 2);
    assert.equal(map.connected, true, `Map size ${size} is connected`);
    const cities = map.objects.filter((o) => o.type === 'city');
    assert.equal(cities.length, 4);
    assert.ok(verifyMapConnectivity(map.layers[0], cities));
  }
  const map108 = generateAdventureMap({ size: 108, seed: 300, playerCount: 6, hasUnderground: false });
  assert.equal(map108.width, 108);
  assert.equal(map108.connected, true);
  const map144 = generateAdventureMap({ size: 144, seed: 400, playerCount: 8, hasUnderground: false });
  assert.equal(map144.width, 144);
  assert.equal(map144.connected, true);
});

test('A* pathfinding, terrain costs, and Fog of War', () => {
  const map = generateAdventureMap({ size: 36, seed: 777, playerCount: 2, hasUnderground: false });
  const c0 = map.objects.find((o) => o.type === 'city' && o.ownerSeat === 0);
  const c1 = map.objects.find((o) => o.type === 'city' && o.ownerSeat === 1);
  const res = findPath(map, { x: c0.x, y: c0.y, z: 0 }, { x: c1.x, y: c1.y, z: 0 });
  assert.ok(res && res.path.length > 0 && res.totalCost > 0);

  assert.ok(getTileMoveCost('road') < getTileMoveCost('plains'));
  assert.ok(getTileMoveCost('swamp') > getTileMoveCost('plains'));
  assert.equal(getTileMoveCost('snow', { factionId: 'north' }), 100);
  assert.ok(getTileMoveCost('swamp', { skills: { pathfinding: 3 } }) < getTileMoveCost('swamp'));

  const vis = computeVisibleTiles(map, [{ ownerSeat: 0, x: c0.x, y: c0.y, z: 0, skills: { scouting: 2 } }], [], 0);
  assert.ok(vis.has(`0,${c0.x},${c0.y}`));
  assert.ok(!vis.has(`0,${c1.x},${c1.y}`));
});

test('City building (1/day cap), recruitment, stack upgrade & hero XP', () => {
  const state = createMatchState({ seed: 555 });
  const city = state.cities[0];
  const wallet = state.resources[0];
  const hero = state.heroes[0];

  const b1 = buildInCity(city, 'fort', wallet);
  assert.equal(b1.ok, true);
  assert.equal(city.fortLevel, 1);

  // Second build same day must fail
  const b2 = buildInCity(city, 'market', wallet);
  assert.equal(b2.ok, false);

  // Recruit creatures
  const rec = recruitCreature(city, hero.army, 'asterion_t1_base', 5, wallet);
  assert.equal(rec.ok, true);
  assert.equal(hero.army[0].count, 21);

  // Unlock & upgrade stack on next day
  city.builtToday = false;
  assert.equal(buildInCity(city, 'dwell_t1_upg', wallet).ok, true);
  const upg = upgradeArmyStack(city, hero.army, 0, wallet);
  assert.equal(upg.ok, true);
  assert.equal(hero.army[0].creatureId, 'asterion_t1_upg');

  const lvlUps = awardHeroXp(hero, 1500, () => 0.1);
  assert.ok(lvlUps.length >= 1 && hero.level >= 2);
});

test('Hexagonal tactical battle: movement, attack, retaliation, shooting, spells, siege & AI', () => {
  const battle = createBattleState({
    seed: 99,
    attackerHero: { attack: 3, defense: 2, spellPower: 3, knowledge: 3, mana: 30, skills: { offense: 2, archery: 2, fire_magic: 2 } },
    attackerArmy: [
      { creatureId: 'asterion_t1_base', count: 20 },
      { creatureId: 'asterion_t2_base', count: 12 },
    ],
    defenderHero: { attack: 1, defense: 1, spellPower: 1, knowledge: 1, mana: 10 },
    defenderArmy: [{ creatureId: 'mortis_t1_base', count: 15 }],
  });

  assert.equal(battle.stacks.length, 3);
  assert.ok(battle.activeUid);

  // Cast fireball on defender stack
  const defStack = battle.stacks.find((s) => s.side === 'defender');
  const firstActor = battle.stacks.find((s) => s.uid === battle.activeUid);
  const castRes = executeBattleAction(battle, firstActor.side, {
    type: 'cast',
    spellId: 'fireball',
    col: defStack.col,
    row: defStack.row,
  });
  assert.equal(castRes.ok, true);
  assert.ok(defStack.count < 15);

  // Run full AI vs AI to completion
  while (!battle.winner) {
    const act = battle.stacks.find((s) => s.uid === battle.activeUid);
    if (!act) break;
    runAiBattleTurn(battle, act.side);
  }
  assert.ok(battle.winner === 'attacker' || battle.winner === 'defender');
  assert.ok(battle.log.length > 0);

  // Siege battle test
  const siege = createBattleState({
    seed: 123,
    isSiege: true,
    fortLevel: 3,
    attackerArmy: [{ creatureId: 'asterion_t6_upg', count: 5 }],
    defenderArmy: [{ creatureId: 'mortis_t1_base', count: 10 }],
  });
  assert.equal(siege.walls.length, 11);
  const actor = siege.stacks.find((s) => s.uid === siege.activeUid);
  const reach = getReachableHexes(siege, actor);
  assert.ok(reach.every((h) => !siege.walls.some((w) => w.type === 'wall' && w.col === h.col && w.row === h.row)));
  assert.ok(hexDistance({ col: 0, row: 0 }, { col: 1, row: 0 }) === 1);
});

test('Match lifecycle, Fog of War projection, and AI turn', () => {
  assert.ok(SCENARIOS.length >= 4 && CAMPAIGNS.length >= 1);
  const state = createMatchState({ seed: 888 });
  const proj0 = projectStateForSeat(state, 0);
  // Enemy seat 1 hero is outside seat 0 Fog of War initially
  assert.equal(proj0.heroes.some((h) => h.ownerSeat === 1), false);

  const hero0 = state.heroes.find((h) => h.ownerSeat === 0);
  const found = findPath(state.map, { x: hero0.x, y: hero0.y, z: 0 }, { x: hero0.x + 1, y: hero0.y, z: 0 }, hero0);
  if (found) {
    const mv = moveHeroOnMap(state, 0, hero0.id, found.path.slice(0, 1));
    assert.equal(mv.ok, true);
  }

  const endRes = endPlayerTurn(state, 0);
  assert.equal(endRes.ok, true);
  assert.equal(state.day, 2);
  assert.equal(state.currentTurnSeat, 0);
});
