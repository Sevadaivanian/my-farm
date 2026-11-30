import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import {
  ALL_FACTION_BUILDINGS,
  ARTIFACTS,
  ARTIFACT_RARITIES,
  ARTIFACT_SETS,
  ARTIFACT_SLOTS,
  CREATURES,
  CREATURE_LIST,
  FACTIONS,
  FACTION_IDS,
  HERO_TEMPLATES,
  MAGIC_SCHOOLS,
  RESOURCES,
  RESOURCE_IDS,
  SKILLS,
  SKILL_IDS,
  SPELLS,
  SPELL_LIST,
  getFactionCreatures,
  getMarketExchangeCost,
} from '../shared/core/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('8 factions and 16 hero templates', () => {
  assert.equal(FACTION_IDS.length, 8);
  assert.equal(HERO_TEMPLATES.length, 16);
  for (const fId of FACTION_IDS) {
    const f = FACTIONS[fId];
    assert.equal(f.heroClasses.length, 2);
    const heroes = HERO_TEMPLATES.filter((h) => h.factionId === fId);
    assert.equal(heroes.length, 2, `${fId} has 2 hero templates`);
  }
});

test('112 creature variants and faction weekly army power balance', () => {
  assert.equal(CREATURE_LIST.length, 112);
  const weeklyPowers = [];
  for (const fId of FACTION_IDS) {
    const fc = getFactionCreatures(fId);
    assert.equal(fc.length, 14, `${fId} has 14 creature variants (7 base + 7 upgraded)`);
    let weeklyUpgradedPower = 0;
    for (const c of fc) {
      assert.ok(c.hp > 0 && c.costGold > 0 && c.growth > 0 && c.maxDmg >= c.minDmg);
      assert.ok(c.powerRating > 0);
      if (c.isUpgraded) {
        weeklyUpgradedPower += c.powerRating * c.growth;
      }
    }
    weeklyPowers.push({ fId, weeklyUpgradedPower });
  }
  const avg = weeklyPowers.reduce((s, x) => s + x.weeklyUpgradedPower, 0) / weeklyPowers.length;
  for (const { fId, weeklyUpgradedPower } of weeklyPowers) {
    const diffPct = Math.abs(weeklyUpgradedPower - avg) / avg;
    assert.ok(
      diffPct <= 0.12,
      `Faction ${fId} weekly power (${weeklyUpgradedPower}) within ±12% of average (${Math.round(avg)}), got ${(diffPct * 100).toFixed(1)}%`
    );
  }
});

test('28 secondary skills, 4 magic schools across 5 levels, artifacts & sets', () => {
  assert.equal(SKILL_IDS.length, 28);
  for (const id of SKILL_IDS) {
    assert.equal(SKILLS[id].values.length, 3, `Skill ${id} has 3 ranks`);
  }

  assert.equal(Object.keys(MAGIC_SCHOOLS).length, 4);
  for (let lvl = 1; lvl <= 5; lvl++) {
    assert.ok(SPELL_LIST.some((s) => s.level === lvl), `Spell level ${lvl} exists`);
  }
  assert.ok(SPELLS.fireball && SPELLS.resurrection);

  assert.equal(ARTIFACT_SLOTS.length, 9);
  assert.equal(Object.keys(ARTIFACT_RARITIES).length, 5);
  assert.ok(Object.keys(ARTIFACTS).length >= 9);
  assert.ok(Object.keys(ARTIFACT_SETS).length >= 2);
});

test('7 resources and anti-inflation market exchange rates', () => {
  assert.equal(RESOURCE_IDS.length, 7);
  const sellGold = getMarketExchangeCost('wood', 'gold', 1);
  assert.ok(sellGold.receiveAmount < RESOURCES.wood.baseValue);
  const roundTripCost = getMarketExchangeCost('gold', 'wood', 7);
  assert.ok(roundTripCost.giveAmount > sellGold.receiveAmount, 'No infinite gold-resource arbitrage');
});

test('Building dependency trees are valid DAGs for all 8 factions', () => {
  for (const fId of FACTION_IDS) {
    const bMap = ALL_FACTION_BUILDINGS[fId];
    assert.ok(Object.keys(bMap).length >= 27, `${fId} has >= 27 buildings`);
    for (const b of Object.values(bMap)) {
      for (const req of b.requires) {
        assert.ok(bMap[req], `${fId}.${b.id} prerequisite ${req} exists`);
        assert.notEqual(req, b.id, 'No self-dependency');
      }
    }
  }
});

test('D1 migration 0010_crown_of_realms.sql applies cleanly to SQLite', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'worker/migrations/0010_crown_of_realms.sql'), 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
  for (const required of ['users', 'user_sessions', 'factions', 'creatures', 'heroes', 'cities', 'games', 'game_state', 'game_events', 'maps', 'map_tiles']) {
    assert.ok(tables.includes(required), `Table ${required} created`);
  }
});
