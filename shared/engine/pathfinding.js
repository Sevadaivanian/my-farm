// A* adventure map pathfinding, movement cost calculation, and Fog of War visibility
import { TERRAIN } from './map_generator.js';
import { getSkillEffectValue } from '../core/skills.js';

export function getTileMoveCost(terrainId, hero = null) {
  const t = TERRAIN[terrainId];
  if (!t) return Infinity;
  if (!t.passable) {
    if (t.boatPassable && hero?.inBoat) return t.cost;
    return Infinity;
  }
  let cost = t.cost;
  if (terrainId === 'snow' && hero?.factionId === 'north') {
    cost = 100;
  }
  if (cost > 100 && hero?.skills?.pathfinding) {
    const reduction = getSkillEffectValue('pathfinding', hero.skills.pathfinding);
    cost = Math.round(100 + (cost - 100) * (1 - reduction));
  }
  return cost;
}

export function computeHeroMaxMovePoints(hero, factionBonus = null) {
  let base = 1500;
  if (hero?.skills?.logistics) {
    base = Math.round(base * (1 + getSkillEffectValue('logistics', hero.skills.logistics)));
  }
  if (hero?.artifacts?.includes('wind_boots')) {
    base += 400;
  }
  if (hero?.inBoat && factionBonus?.seaMoveBonus) {
    base += factionBonus.seaMoveBonus;
  }
  return base;
}

export function findPath(mapData, start, goal, hero = null, blockedKeys = new Set()) {
  if (start.z !== goal.z) return null;
  const grid = mapData.layers?.[start.z];
  if (!grid) return null;
  const h = grid.length;
  const w = grid[0].length;
  if (goal.x < 0 || goal.y < 0 || goal.x >= w || goal.y >= h) return null;
  if (getTileMoveCost(grid[goal.y][goal.x], hero) === Infinity) return null;

  const key = (x, y) => `${x},${y}`;
  const startKey = key(start.x, start.y);
  const goalKey = key(goal.x, goal.y);

  const open = [{ x: start.x, y: start.y, g: 0, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
  const gScore = new Map([[startKey, 0]]);
  const cameFrom = new Map();
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    const cKey = key(cur.x, cur.y);
    if (cKey === goalKey) {
      const path = [];
      let trace = goalKey;
      while (trace !== startKey) {
        const [px, py] = trace.split(',').map(Number);
        path.unshift({ x: px, y: py, z: start.z });
        trace = cameFrom.get(trace);
      }
      return { path, totalCost: cur.g };
    }

    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nKey = key(nx, ny);
      if (nKey !== goalKey && blockedKeys.has(`${start.z},${nx},${ny}`)) continue;

      const stepBase = getTileMoveCost(grid[ny][nx], hero);
      if (stepBase === Infinity) continue;
      const diagMult = dx !== 0 && dy !== 0 ? 1.41 : 1.0;
      const tentativeG = cur.g + Math.round(stepBase * diagMult);

      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, cKey);
        gScore.set(nKey, tentativeG);
        const heur = (Math.abs(goal.x - nx) + Math.abs(goal.y - ny)) * 75;
        open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + heur });
      }
    }
  }
  return null;
}

export function computeVisibleTiles(mapData, heroes = [], cities = [], seat = 0) {
  const visible = new Set();
  const revealCircle = (z, cx, cy, radius) => {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < mapData.width && ny < mapData.height) {
          visible.add(`${z},${nx},${ny}`);
        }
      }
    }
  };

  for (const h of heroes) {
    if (h.ownerSeat !== seat) continue;
    const bonus = h.skills?.scouting ? getSkillEffectValue('scouting', h.skills.scouting) : 0;
    revealCircle(h.z || 0, h.x, h.y, 5 + bonus);
  }
  for (const c of cities) {
    if (c.ownerSeat !== seat) continue;
    revealCircle(c.z || 0, c.x, c.y, 7);
  }
  return visible;
}
