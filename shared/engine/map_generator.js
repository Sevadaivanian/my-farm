// Seeded procedural adventure map generator (36x36, 72x72, 108x108, 144x144) with surface + underground & reachability check

export const MAP_SIZES = [36, 72, 108, 144];

export const TERRAIN = {
  plains: { id: 'plains', name: 'Равнина', cost: 100, passable: true, color: '#4d7c0f' },
  road: { id: 'road', name: 'Дорога', cost: 75, passable: true, color: '#a16207' },
  forest: { id: 'forest', name: 'Лес', cost: 135, passable: true, color: '#166534' },
  swamp: { id: 'swamp', name: 'Болото', cost: 175, passable: true, color: '#3f6212' },
  desert: { id: 'desert', name: 'Пустыня', cost: 140, passable: true, color: '#ca8a04' },
  snow: { id: 'snow', name: 'Снег', cost: 150, passable: true, color: '#bae6fd' },
  volcanic: { id: 'volcanic', name: 'Пепельные земли', cost: 140, passable: true, color: '#7f1d1d' },
  subterranean: { id: 'subterranean', name: 'Подземелье', cost: 110, passable: true, color: '#334155' },
  water: { id: 'water', name: 'Вода', cost: 100, passable: false, boatPassable: true, color: '#0369a1' },
  mountain: { id: 'mountain', name: 'Горы', cost: 9999, passable: false, color: '#475569' },
};

export function createPrng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function carvePath(grid, x0, y0, x1, y1, terrainId) {
  let x = x0;
  let y = y0;
  while (x !== x1 || y !== y1) {
    if (grid[y]?.[x] !== undefined && grid[y][x] !== 'water') {
      grid[y][x] = terrainId;
    }
    if (x !== x1) x += x < x1 ? 1 : -1;
    else if (y !== y1) y += y < y1 ? 1 : -1;
  }
  if (grid[y1]?.[x1] !== undefined) grid[y1][x1] = terrainId;
}

/**
 * Checks BFS reachability between all starting city coordinates on z=0.
 */
export function verifyMapConnectivity(surfaceGrid, points) {
  if (points.length <= 1) return true;
  const h = surfaceGrid.length;
  const w = surfaceGrid[0].length;
  const start = points[0];
  const visited = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (!TERRAIN[surfaceGrid[ny][nx]]?.passable) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return points.every((p) => visited.has(`${p.x},${p.y}`));
}

export function generateAdventureMap({
  size = 36,
  seed = 1001,
  playerCount = 2,
  hasUnderground = true,
  factionIds = ['asterion', 'mortis'],
} = {}) {
  const width = MAP_SIZES.includes(size) ? size : 36;
  const height = width;
  const rng = createPrng(seed);

  const biomePool = ['plains', 'forest', 'desert', 'snow', 'swamp', 'volcanic'];
  const surface = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const r = rng();
      if (r < 0.08) return 'mountain';
      if (r < 0.12) return 'water';
      const quad = (y < height / 2 ? 0 : 2) + (x < width / 2 ? 0 : 1);
      if (r < 0.48) return biomePool[quad % biomePool.length];
      return r < 0.72 ? 'plains' : 'forest';
    })
  );

  const underground = hasUnderground
    ? Array.from({ length: height }, () =>
        Array.from({ length: width }, () => (rng() < 0.22 ? 'mountain' : 'subterranean'))
      )
    : null;

  const objects = [];
  const cityCoords = [];
  const margin = Math.max(4, Math.floor(width * 0.12));
  const center = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  surface[center.y][center.x] = 'road';

  const count = Math.max(2, Math.min(8, playerCount));
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const radius = Math.floor((width / 2 - margin) * 0.85);
    const cx = Math.max(2, Math.min(width - 3, Math.round(center.x + Math.cos(angle) * radius)));
    const cy = Math.max(2, Math.min(height - 3, Math.round(center.y + Math.sin(angle) * radius)));
    cityCoords.push({ x: cx, y: cy, seat: i, factionId: factionIds[i % factionIds.length] });

    // Clear 3x3 area around starting town
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        surface[cy + dy][cx + dx] = 'plains';
      }
    }
    carvePath(surface, cx, cy, center.x, center.y, 'road');
    objects.push({
      id: `city_${i}`,
      z: 0,
      x: cx,
      y: cy,
      type: 'city',
      subtype: factionIds[i % factionIds.length],
      ownerSeat: i,
    });

    // Place nearby wood & stone mines for each player
    const mineTypes = ['wood', 'stone', 'gold'];
    mineTypes.forEach((resId, mIdx) => {
      const mx = Math.max(1, Math.min(width - 2, cx + (mIdx === 0 ? 2 : mIdx === 1 ? -2 : 0)));
      const my = Math.max(1, Math.min(height - 2, cy + (mIdx === 2 ? (cy < center.y ? 2 : -2) : 0)));
      surface[my][mx] = 'plains';
      objects.push({ id: `mine_${i}_${resId}`, z: 0, x: mx, y: my, type: 'mine', subtype: resId, ownerSeat: null });
    });
  }

  // Place treasures, neutral guards, artifacts, teleports, and underground stairs
  const lootCount = Math.floor((width * height) / 45);
  const resList = ['gold', 'wood', 'iron', 'stone', 'mercury', 'crystals', 'aether'];
  const artList = ['iron_blade', 'oak_shield', 'steel_helm', 'wind_boots', 'ruby_ring', 'sapphire_amulet'];
  for (let k = 0; k < lootCount; k++) {
    const lx = 1 + Math.floor(rng() * (width - 2));
    const ly = 1 + Math.floor(rng() * (height - 2));
    if (!TERRAIN[surface[ly][lx]].passable) continue;
    if (objects.some((o) => o.z === 0 && o.x === lx && o.y === ly)) continue;
    const roll = rng();
    if (roll < 0.45) {
      objects.push({
        id: `res_${k}`, z: 0, x: lx, y: ly, type: 'resource',
        subtype: resList[k % resList.length],
        amount: resList[k % resList.length] === 'gold' ? 750 : 4,
      });
    } else if (roll < 0.72) {
      objects.push({
        id: `neutral_${k}`, z: 0, x: lx, y: ly, type: 'neutral',
        subtype: 'asterion_t1_base', count: 8 + Math.floor(rng() * 14),
      });
    } else if (roll < 0.90) {
      objects.push({
        id: `art_${k}`, z: 0, x: lx, y: ly, type: 'artifact',
        subtype: artList[k % artList.length],
      });
    } else {
      objects.push({ id: `shrine_${k}`, z: 0, x: lx, y: ly, type: 'shrine', subtype: 'mana_spring' });
    }
  }

  // Pair of teleports & underground gate
  const tpA = { x: Math.max(2, center.x - 4), y: center.y };
  const tpB = { x: Math.min(width - 3, center.x + 4), y: center.y };
  surface[tpA.y][tpA.x] = 'plains';
  surface[tpB.y][tpB.x] = 'plains';
  objects.push({ id: 'tp_1', z: 0, x: tpA.x, y: tpA.y, type: 'teleport', subtype: 'azure', target: { z: 0, x: tpB.x, y: tpB.y } });
  objects.push({ id: 'tp_2', z: 0, x: tpB.x, y: tpB.y, type: 'teleport', subtype: 'azure', target: { z: 0, x: tpA.x, y: tpA.y } });

  if (hasUnderground && underground) {
    const gx = center.x;
    const gy = Math.max(2, center.y - 3);
    surface[gy][gx] = 'plains';
    underground[gy][gx] = 'subterranean';
    objects.push({ id: 'gate_down', z: 0, x: gx, y: gy, type: 'portal_gate', target: { z: 1, x: gx, y: gy } });
    objects.push({ id: 'gate_up', z: 1, x: gx, y: gy, type: 'portal_gate', target: { z: 0, x: gx, y: gy } });
  }

  return {
    width,
    height,
    hasUnderground,
    seed,
    layers: hasUnderground ? [surface, underground] : [surface],
    objects,
    connected: verifyMapConnectivity(surface, cityCoords),
  };
}
