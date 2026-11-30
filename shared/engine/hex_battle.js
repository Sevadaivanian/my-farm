// Server-authoritative 15x11 hexagonal tactical battle engine with siege, spells, abilities & replayable log
import { CREATURES } from '../core/creatures.js';
import { getSkillEffectValue } from '../core/skills.js';
import { SPELLS, computeSpellPower } from '../core/spells.js';
import { createPrng } from './map_generator.js';

export const BATTLE_COLS = 15;
export const BATTLE_ROWS = 11;

export function hexDistance(a, b) {
  // Odd-r offset -> cube distance
  const toCube = (c, r) => {
    const x = c - ((r - (r & 1)) >> 1);
    const z = r;
    const y = -x - z;
    return { x, y, z };
  };
  const ac = toCube(a.col, a.row);
  const bc = toCube(b.col, b.row);
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
}

export function getHexNeighbors(col, row) {
  const odd = row & 1;
  const dirs = odd
    ? [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]]
    : [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
  const res = [];
  for (const [dc, dr] of dirs) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc >= 0 && nc < BATTLE_COLS && nr >= 0 && nr < BATTLE_ROWS) {
      res.push({ col: nc, row: nr });
    }
  }
  return res;
}

export function createBattleState({
  id = 'battle_1',
  seed = 42,
  attackerHero = null,
  attackerArmy = [],
  defenderHero = null,
  defenderArmy = [],
  isSiege = false,
  fortLevel = 0,
} = {}) {
  const obstacles = [];
  const walls = [];
  if (isSiege && fortLevel > 0) {
    for (let r = 0; r < BATTLE_ROWS; r++) {
      if (r === 5) {
        walls.push({ col: 10, row: r, type: 'gate', hp: 150 * fortLevel, maxHp: 150 * fortLevel });
      } else {
        walls.push({ col: 10, row: r, type: 'wall', hp: 200 * fortLevel, maxHp: 200 * fortLevel });
      }
    }
  } else {
    const rng = createPrng(seed);
    for (let i = 0; i < 6; i++) {
      const col = 4 + Math.floor(rng() * 7);
      const row = Math.floor(rng() * BATTLE_ROWS);
      if (!obstacles.some((o) => o.col === col && o.row === row)) {
        obstacles.push({ col, row });
      }
    }
  }

  const spawnRows = [1, 3, 5, 7, 9, 2, 8];
  const stacks = [];
  let stackCounter = 1;

  const pushSide = (army, side, hero) => {
    army.slice(0, 7).forEach((s, idx) => {
      if (!s || s.count <= 0) return;
      const c = CREATURES[s.creatureId];
      if (!c) return;
      stacks.push({
        uid: `${side}_${stackCounter++}`,
        side,
        creatureId: c.id,
        name: c.name,
        count: s.count,
        maxCount: s.count,
        hpPerUnit: c.hp,
        topHp: c.hp,
        attack: c.attack + (hero?.attack || 0),
        defense: c.defense + (hero?.defense || 0),
        minDmg: c.minDmg,
        maxDmg: c.maxDmg,
        speed: c.speed,
        initiative: c.initiative,
        shots: c.shots,
        abilities: [...c.abilities],
        col: side === 'attacker' ? 0 : BATTLE_COLS - 1,
        row: spawnRows[idx % spawnRows.length],
        retaliatedThisRound: false,
        defending: false,
        waited: false,
        actedThisRound: false,
        buffs: {},
      });
    });
  };

  pushSide(attackerArmy, 'attacker', attackerHero);
  pushSide(defenderArmy, 'defender', defenderHero);

  const battle = {
    id,
    seed,
    rngStep: 0,
    round: 1,
    isSiege,
    fortLevel,
    obstacles,
    walls,
    attackerHero: attackerHero ? { ...attackerHero, castThisRound: false } : null,
    defenderHero: defenderHero ? { ...defenderHero, castThisRound: false } : null,
    stacks,
    turnOrder: [],
    activeUid: null,
    winner: null,
    log: [],
  };
  rebuildTurnOrder(battle);
  return battle;
}

function nextRand(battle) {
  const rng = createPrng(battle.seed + battle.rngStep * 9973);
  battle.rngStep += 1;
  return rng();
}

export function rebuildTurnOrder(battle) {
  const alive = battle.stacks.filter((s) => s.count > 0 && !s.actedThisRound);
  if (alive.length === 0) {
    battle.round += 1;
    for (const s of battle.stacks) {
      if (s.count > 0) {
        s.actedThisRound = false;
        s.retaliatedThisRound = false;
        s.defending = false;
        s.waited = false;
      }
    }
    if (battle.attackerHero) battle.attackerHero.castThisRound = false;
    if (battle.defenderHero) battle.defenderHero.castThisRound = false;
    // Siege tower fire at start of round
    if (battle.isSiege && battle.fortLevel >= 2) {
      const target = battle.stacks.find((s) => s.side === 'attacker' && s.count > 0);
      if (target) {
        const dmg = 20 * battle.fortLevel;
        applyDamageToStack(target, dmg);
        battle.log.push({ type: 'siege_tower', target: target.uid, damage: dmg, round: battle.round });
      }
    }
  }
  const candidates = battle.stacks.filter((s) => s.count > 0 && !s.actedThisRound);
  candidates.sort((a, b) => {
    if (a.waited !== b.waited) return a.waited ? 1 : -1;
    const effA = a.initiative + (a.buffs.speed || 0);
    const effB = b.initiative + (b.buffs.speed || 0);
    return effB - effA;
  });
  battle.turnOrder = candidates.map((s) => s.uid);
  battle.activeUid = battle.turnOrder[0] || null;
  checkBattleEnd(battle);
}

export function checkBattleEnd(battle) {
  const attAlive = battle.stacks.some((s) => s.side === 'attacker' && s.count > 0);
  const defAlive = battle.stacks.some((s) => s.side === 'defender' && s.count > 0);
  if (!attAlive && !defAlive) battle.winner = 'defender';
  else if (!defAlive) battle.winner = 'attacker';
  else if (!attAlive) battle.winner = 'defender';
  return battle.winner;
}

export function getReachableHexes(battle, stack) {
  const moveRange = Math.max(1, stack.speed + (stack.buffs.speed || 0));
  const isFlying = stack.abilities.includes('flying');
  const blocked = new Set([
    ...battle.obstacles.map((o) => `${o.col},${o.row}`),
    ...battle.walls.filter((w) => w.hp > 0 && w.type === 'wall').map((w) => `${w.col},${w.row}`),
    ...battle.stacks.filter((s) => s.count > 0 && s.uid !== stack.uid).map((s) => `${s.col},${s.row}`),
  ]);

  const visited = new Map([[`${stack.col},${stack.row}`, 0]]);
  const queue = [{ col: stack.col, row: stack.row, dist: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.dist >= moveRange) continue;
    for (const n of getHexNeighbors(cur.col, cur.row)) {
      const k = `${n.col},${n.row}`;
      if (!isFlying && blocked.has(k)) continue;
      if (isFlying && cur.dist + 1 === moveRange && blocked.has(k)) continue;
      if (!visited.has(k) || visited.get(k) > cur.dist + 1) {
        visited.set(k, cur.dist + 1);
        queue.push({ col: n.col, row: n.row, dist: cur.dist + 1 });
      }
    }
  }
  const result = [];
  for (const [k, d] of visited.entries()) {
    if (d === 0 || blocked.has(k)) continue;
    const [col, row] = k.split(',').map(Number);
    result.push({ col, row, dist: d });
  }
  return result;
}

export function computeStackDamage(battle, attacker, defender, { isRanged = false, hero = null } = {}) {
  const minD = attacker.buffs.maxDmg ? attacker.maxDmg : attacker.minDmg;
  const maxD = attacker.buffs.minDmg ? attacker.minDmg : attacker.maxDmg;
  const roll = minD + Math.floor(nextRand(battle) * (maxD - minD + 1));
  let dmg = roll * attacker.count;

  const effAtk = attacker.attack + (attacker.buffs.attack || 0);
  const effDef = (defender.defense + (defender.buffs.defense || 0)) * (defender.defending ? 1.25 : 1);
  if (effAtk >= effDef) {
    dmg *= 1 + Math.min(3.0, (effAtk - effDef) * 0.05);
  } else {
    dmg /= 1 + Math.min(2.0, (effDef - effAtk) * 0.04);
  }

  if (!isRanged && hero?.skills?.offense) {
    dmg *= 1 + getSkillEffectValue('offense', hero.skills.offense);
  }
  if (isRanged && hero?.skills?.archery) {
    dmg *= 1 + getSkillEffectValue('archery', hero.skills.archery);
  }
  if (isRanged && !attacker.abilities.includes('no_melee_penalty') && hexDistance(attacker, defender) > 8) {
    dmg *= 0.5;
  }
  if (attacker.abilities.includes('fury') && attacker.count < attacker.maxCount) {
    dmg *= 1.25;
  }
  return Math.max(1, Math.round(dmg));
}

export function applyDamageToStack(stack, damage) {
  let rem = Math.max(0, Math.round(damage));
  let killed = 0;
  while (rem > 0 && stack.count > 0) {
    if (rem >= stack.topHp) {
      rem -= stack.topHp;
      stack.count -= 1;
      killed += 1;
      stack.topHp = stack.count > 0 ? stack.hpPerUnit : 0;
    } else {
      stack.topHp -= rem;
      rem = 0;
    }
  }
  return killed;
}

export function executeBattleAction(battle, side, action) {
  if (battle.winner) return { ok: false, error: 'Бой уже завершён' };

  const actor = battle.stacks.find((s) => s.uid === battle.activeUid);
  if (!actor) return { ok: false, error: 'Нет активного отряда' };
  if (actor.side !== side) return { ok: false, error: 'Сейчас ход другой стороны' };

  const hero = side === 'attacker' ? battle.attackerHero : battle.defenderHero;

  if (action.type === 'wait') {
    if (actor.waited) return { ok: false, error: 'Отряд уже ожидал в этом раунде' };
    actor.waited = true;
    battle.log.push({ type: 'wait', uid: actor.uid, round: battle.round });
    rebuildTurnOrder(battle);
    return { ok: true, battle };
  }

  if (action.type === 'defend') {
    actor.defending = true;
    actor.actedThisRound = true;
    battle.log.push({ type: 'defend', uid: actor.uid, round: battle.round });
    rebuildTurnOrder(battle);
    return { ok: true, battle };
  }

  if (action.type === 'move') {
    const reachable = getReachableHexes(battle, actor);
    const dest = reachable.find((h) => h.col === action.col && h.row === action.row);
    if (!dest) return { ok: false, error: 'Клетка недоступна для перемещения' };
    actor.col = dest.col;
    actor.row = dest.row;
    actor.actedThisRound = true;
    battle.log.push({ type: 'move', uid: actor.uid, col: dest.col, row: dest.row, round: battle.round });
    rebuildTurnOrder(battle);
    return { ok: true, battle };
  }

  if (action.type === 'attack') {
    const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side !== side);
    if (!target) return { ok: false, error: 'Цель не найдена' };
    if (action.moveCol !== undefined && action.moveRow !== undefined && (action.moveCol !== actor.col || action.moveRow !== actor.row)) {
      const reachable = getReachableHexes(battle, actor);
      const dest = reachable.find((h) => h.col === action.moveCol && h.row === action.moveRow);
      if (!dest) return { ok: false, error: 'Позиция атаки недоступна' };
      actor.col = dest.col;
      actor.row = dest.row;
    }
    if (hexDistance(actor, target) > 1) return { ok: false, error: 'Цель слишком далеко для рукопашной атаки' };

    const dmg = computeStackDamage(battle, actor, target, { isRanged: false, hero });
    const killed = applyDamageToStack(target, dmg);
    battle.log.push({ type: 'attack', uid: actor.uid, target: target.uid, damage: dmg, killed, round: battle.round });

    if (actor.abilities.includes('life_drain') && dmg > 0) {
      const healHp = Math.floor(dmg * 0.4);
      actor.topHp = Math.min(actor.hpPerUnit, actor.topHp + healHp);
    }

    // Counterattack
    if (
      target.count > 0 &&
      !actor.abilities.includes('no_retaliation') &&
      (!target.retaliatedThisRound || target.abilities.includes('unlimited_retaliation'))
    ) {
      target.retaliatedThisRound = true;
      const retDmg = computeStackDamage(battle, target, actor, { isRanged: false });
      const retKilled = applyDamageToStack(actor, retDmg);
      battle.log.push({ type: 'retaliate', uid: target.uid, target: actor.uid, damage: retDmg, killed: retKilled, round: battle.round });
    }

    // Double strike
    if (actor.count > 0 && target.count > 0 && actor.abilities.includes('double_strike')) {
      const dmg2 = computeStackDamage(battle, actor, target, { isRanged: false, hero });
      const k2 = applyDamageToStack(target, dmg2);
      battle.log.push({ type: 'attack_double', uid: actor.uid, target: target.uid, damage: dmg2, killed: k2, round: battle.round });
    }

    actor.actedThisRound = true;
    rebuildTurnOrder(battle);
    return { ok: true, battle };
  }

  if (action.type === 'shoot') {
    if (actor.shots <= 0) return { ok: false, error: 'Отряд не умеет стрелять' };
    const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side !== side);
    if (!target) return { ok: false, error: 'Цель не найдена' };
    const adjacentEnemy = battle.stacks.some((s) => s.side !== side && s.count > 0 && hexDistance(actor, s) <= 1);
    if (adjacentEnemy && !actor.abilities.includes('no_melee_penalty')) {
      return { ok: false, error: 'Стрельба заблокирована врагом вплотную' };
    }
    actor.shots -= 1;
    const dmg = computeStackDamage(battle, actor, target, { isRanged: true, hero });
    const killed = applyDamageToStack(target, dmg);
    battle.log.push({ type: 'shoot', uid: actor.uid, target: target.uid, damage: dmg, killed, round: battle.round });

    if (target.count > 0 && actor.shots > 0 && actor.abilities.includes('double_shot')) {
      actor.shots -= 1;
      const dmg2 = computeStackDamage(battle, actor, target, { isRanged: true, hero });
      const k2 = applyDamageToStack(target, dmg2);
      battle.log.push({ type: 'shoot_double', uid: actor.uid, target: target.uid, damage: dmg2, killed: k2, round: battle.round });
    }

    actor.actedThisRound = true;
    rebuildTurnOrder(battle);
    return { ok: true, battle };
  }

  if (action.type === 'cast') {
    if (!hero || hero.castThisRound) return { ok: false, error: 'Герой уже сотворил заклинание в этом раунде' };
    const spell = SPELLS[action.spellId];
    if (!spell) return { ok: false, error: 'Заклинание не найдено' };
    if ((hero.mana || 0) < spell.manaCost) return { ok: false, error: 'Недостаточно маны' };

    hero.mana -= spell.manaCost;
    hero.castThisRound = true;
    const schoolRank = hero.skills?.[`${spell.school}_magic`] || 0;
    const sorceryRank = hero.skills?.sorcery || 0;
    const power = computeSpellPower(spell, hero.spellPower || 1, schoolRank, sorceryRank);

    if (spell.effectType === 'damage') {
      const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0);
      if (!target) return { ok: false, error: 'Цель не найдена' };
      const killed = applyDamageToStack(target, power);
      battle.log.push({ type: 'cast', spellId: spell.id, target: target.uid, power, killed, round: battle.round });
    } else if (spell.effectType === 'aoe_damage') {
      const center = { col: action.col ?? 7, row: action.row ?? 5 };
      const radius = spell.area === 'battlefield' ? 99 : spell.area === 'radius_2' ? 2 : 1;
      for (const s of battle.stacks) {
        if (s.count > 0 && hexDistance(center, s) <= radius) {
          applyDamageToStack(s, power);
        }
      }
      battle.log.push({ type: 'cast_aoe', spellId: spell.id, center, power, round: battle.round });
    } else if (spell.effectType === 'heal') {
      const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side === side);
      if (target) {
        target.topHp = Math.min(target.hpPerUnit, target.topHp + power);
      }
      battle.log.push({ type: 'cast_heal', spellId: spell.id, target: action.targetUid, power, round: battle.round });
    } else if (spell.effectType === 'buff_speed') {
      const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side === side);
      if (target) target.buffs.speed = (target.buffs.speed || 0) + 3 + schoolRank;
      battle.log.push({ type: 'cast_buff', spellId: spell.id, target: action.targetUid, round: battle.round });
    } else if (spell.effectType === 'buff_attack') {
      const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side === side);
      if (target) target.buffs.attack = (target.buffs.attack || 0) + 3 + schoolRank;
      battle.log.push({ type: 'cast_buff', spellId: spell.id, target: action.targetUid, round: battle.round });
    } else if (spell.effectType === 'buff_defense') {
      const target = battle.stacks.find((s) => s.uid === action.targetUid && s.count > 0 && s.side === side);
      if (target) target.buffs.defense = (target.buffs.defense || 0) + 3 + schoolRank;
      battle.log.push({ type: 'cast_buff', spellId: spell.id, target: action.targetUid, round: battle.round });
    }

    checkBattleEnd(battle);
    return { ok: true, battle };
  }

  return { ok: false, error: 'Неизвестное боевое действие' };
}
