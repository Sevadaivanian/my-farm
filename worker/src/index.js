// Cloudflare Worker backend for "Моя ферма" (Farm Empire) Telegram Mini App
import {
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  BUILDINGS_CONFIG,
  CROPS_CONFIG,
  CROP_ORDER,
  DECORATIONS_CONFIG,
  GLOBAL_WORLD_PROJECT,
  GRAND_PROJECTS_CONFIG,
  INITIAL_ECONOMY,
  LEVEL_XP_TABLE,
  ORDER_CATEGORIES,
  PLOT_UNLOCK_COSTS,
  PRESTIGE_XP_STEP,
  PRODUCTION_RECIPES_CONFIG,
  TERRITORIES_CONFIG,
  XP_REWARDS,
  getBarnUpgradeCost,
  getCompetitionWeekKey,
  getCurrentSeason,
  getLeagueForLevel,
  getXpForLevel,
} from '../../shared/economy.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  const entries = [];
  for (const [k, v] of params.entries()) {
    if (k !== 'hash') entries.push(`${k}=${v}`);
  }
  entries.sort();
  const dataCheckString = entries.join('\n');

  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const computed = toHex(await hmacSha256(secretKey, dataCheckString));
  if (computed !== hash) return null;

  const userRaw = params.get('user');
  if (!userRaw) return null;
  return {
    user: JSON.parse(userRaw),
    startParam: params.get('start_param') || '',
  };
}

async function checkRateLimit(db, playerId, now) {
  const windowMs = 60 * 1000;
  const maxRequests = 90;
  const row = await db.prepare('SELECT window_start, request_count FROM rate_limits WHERE player_id = ?')
    .bind(playerId)
    .first()
    .catch(() => null);

  if (!row || now - row.window_start >= windowMs) {
    await db.prepare(
      `INSERT INTO rate_limits (player_id, window_start, request_count)
       VALUES (?, ?, 1)
       ON CONFLICT(player_id) DO UPDATE SET window_start = ?, request_count = 1`
    )
      .bind(playerId, now, now)
      .run()
      .catch(() => {});
    return true;
  }

  if (row.request_count >= maxRequests) return false;

  await db.prepare('UPDATE rate_limits SET request_count = request_count + 1 WHERE player_id = ?')
    .bind(playerId)
    .run()
    .catch(() => {});
  return true;
}

async function isDuplicateRequest(db, playerId, requestId) {
  if (!requestId) return false;
  const existing = await db.prepare('SELECT id FROM transactions WHERE player_id = ? AND request_id = ?')
    .bind(playerId, String(requestId))
    .first()
    .catch(() => null);
  return Boolean(existing);
}

function applyXpAndLevel(player, xpGain) {
  let level = Math.max(1, Number(player.level) || 1);
  let xp = Math.max(0, Number(player.xp) || 0) + xpGain;
  let coins = Math.max(0, Number(player.coins) || 0);
  let gemBonus = 0;
  let leveledUp = false;

  while (xp >= getXpForLevel(level)) {
    xp -= getXpForLevel(level);
    level += 1;
    coins += 100 * level;
    gemBonus += 3;
    leveledUp = true;
  }
  return { level, xp, coins, gemBonus, leveledUp };
}

async function ensureNormalizedFarm(db, verified, now) {
  const tgId = String(verified.user.id);
  const name = verified.user.first_name || verified.user.username || 'Фермер';
  const username = verified.user.username || '';

  let player = await db.prepare('SELECT * FROM players WHERE telegram_id = ?').bind(tgId).first();
  if (!player) {
    const rawRef = (verified.startParam || '').replace(/^ref_/, '');
    const referrerId = rawRef && rawRef !== tgId ? rawRef : '';
    const startCoins = INITIAL_ECONOMY.coins + (referrerId ? 100 : 0);

    if (referrerId) {
      const refPlayer = await db.prepare('SELECT coins, state_json FROM players WHERE telegram_id = ?')
        .bind(referrerId)
        .first();
      if (refPlayer) {
        const refState = JSON.parse(refPlayer.state_json || '{}');
        refState.coins = (Number(refState.coins) || 0) + 150;
        await db.prepare('UPDATE players SET coins = ?, state_json = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(refState.coins, JSON.stringify(refState), now, referrerId)
          .run();
      }
    }

    await db.prepare(
      `INSERT INTO players (telegram_id, name, username, level, xp, coins, state_json, referrer_id, updated_at)
       VALUES (?, ?, ?, 1, 0, ?, '{}', ?, ?)`
    )
      .bind(tgId, name, username, startCoins, referrerId, now)
      .run();

    player = await db.prepare('SELECT * FROM players WHERE telegram_id = ?').bind(tgId).first();
  }

  let farm = await db.prepare('SELECT * FROM farms WHERE player_id = ?').bind(tgId).first();
  if (!farm) {
    // Safely migrate any legacy JSON state into normalized tables
    let legacy = {};
    try {
      legacy = JSON.parse(player.state_json || '{}');
    } catch {
      legacy = {};
    }

    const gems = legacy.gems ?? INITIAL_ECONOMY.gems;
    const barnCapacity = legacy.barnCapacity ?? INITIAL_ECONOMY.barnCapacity;

    await db.prepare(
      `INSERT INTO farms (player_id, name, gems, barn_capacity, prestige_level, created_at, updated_at)
       VALUES (?, 'Моя ферма', ?, ?, 0, ?, ?)`
    )
      .bind(tgId, gems, barnCapacity, now, now)
      .run();

    const legacyPlots = Array.isArray(legacy.plots) && legacy.plots.length >= 2
      ? legacy.plots
      : [
          { unlocked: true, cropId: 'carrot', plantedAt: now, durationMs: CROPS_CONFIG.carrot.growSeconds * 1000, watered: false },
          { unlocked: true, cropId: null, plantedAt: 0, durationMs: 0, watered: false },
        ];

    for (let i = 0; i < legacyPlots.length; i++) {
      const p = legacyPlots[i];
      const startTime = p.plantedAt || 0;
      const readyTime = p.cropId ? startTime + (p.durationMs || 0) : 0;
      const status = !p.cropId ? 'empty' : now >= readyTime ? 'ready' : 'growing';
      await db.prepare(
        `INSERT OR IGNORE INTO farm_plots (player_id, plot_index, unlocked, crop_id, start_time, ready_time, watered, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(tgId, i, p.unlocked ? 1 : 0, p.cropId || null, startTime, readyTime, p.watered ? 1 : 0, status)
        .run();
    }

    for (const cropId of CROP_ORDER) {
      const cfg = CROPS_CONFIG[cropId];
      const seedQty = legacy.seeds?.[cropId] ?? cfg.initialSeeds;
      const prodQty = legacy.inventory?.[cropId] ?? cfg.initialHarvest;
      if (seedQty > 0) {
        await db.prepare(
          `INSERT OR IGNORE INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'seed', ?)`
        ).bind(tgId, cropId, seedQty).run();
      }
      if (prodQty > 0) {
        await db.prepare(
          `INSERT OR IGNORE INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'produce', ?)`
        ).bind(tgId, cropId, prodQty).run();
      }
    }

    farm = await db.prepare('SELECT * FROM farms WHERE player_id = ?').bind(tgId).first();
  }

  // Ensure Stage 2 starter animal house (coop + 1 chicken) and starter buildings (mill, bakery)
  const coopRow = await db.prepare('SELECT house_id FROM animal_houses WHERE player_id = ? AND house_id = ?')
    .bind(tgId, 'coop')
    .first()
    .catch(() => null);
  if (!coopRow) {
    await db.prepare(
      `INSERT OR IGNORE INTO animal_houses (player_id, house_id, level, capacity) VALUES (?, 'coop', 1, 2)`
    ).bind(tgId).run().catch(() => {});
    await db.prepare(
      `INSERT INTO animals (player_id, house_id, animal_type, start_time, ready_time, status) VALUES (?, 'coop', 'chicken', 0, 0, 'hungry')`
    ).bind(tgId).run().catch(() => {});
    await db.prepare(
      `INSERT OR IGNORE INTO buildings (player_id, building_id, level, unlocked) VALUES (?, 'mill', 1, 1), (?, 'bakery', 1, 1)`
    ).bind(tgId, tgId).run().catch(() => {});
  }

  await db.prepare(`INSERT OR IGNORE INTO player_statistics (player_id) VALUES (?)`).bind(tgId).run().catch(() => {});
  await db.prepare(
    `INSERT OR IGNORE INTO global_projects (id, title, description, target_amount, current_amount, reward_text, status, created_at)
     VALUES (?, ?, ?, ?, 0, ?, 'active', ?)`
  ).bind(
    GLOBAL_WORLD_PROJECT.id,
    GLOBAL_WORLD_PROJECT.title,
    GLOBAL_WORLD_PROJECT.description,
    GLOBAL_WORLD_PROJECT.targetAmount,
    GLOBAL_WORLD_PROJECT.rewardText,
    now
  ).run().catch(() => {});

  return { player, farm };
}

async function buildFarmStateResponse(db, tgId, now) {
  const player = await db.prepare('SELECT telegram_id, name, username, level, xp, coins FROM players WHERE telegram_id = ?')
    .bind(tgId)
    .first();
  const farm = await db.prepare('SELECT gems, barn_capacity, prestige_level FROM farms WHERE player_id = ?')
    .bind(tgId)
    .first();
  const { results: plotRows } = await db.prepare(
    'SELECT plot_index, unlocked, crop_id, start_time, ready_time, watered FROM farm_plots WHERE player_id = ? ORDER BY plot_index ASC'
  )
    .bind(tgId)
    .all();
  const { results: invRows } = await db.prepare(
    'SELECT item_id, item_type, quantity FROM inventory WHERE player_id = ? AND quantity > 0'
  )
    .bind(tgId)
    .all();

  const plots = (plotRows || []).map((r) => {
    const status = !r.crop_id ? 'empty' : now >= r.ready_time ? 'ready' : 'growing';
    return {
      plotIndex: r.plot_index,
      unlocked: Boolean(r.unlocked),
      cropId: r.crop_id,
      startTime: r.start_time,
      readyTime: r.ready_time,
      watered: Boolean(r.watered),
      status,
    };
  });

  const seeds = {};
  const inventory = {};
  for (const r of invRows || []) {
    if (r.item_type === 'seed') seeds[r.item_id] = r.quantity;
    else inventory[r.item_id] = (inventory[r.item_id] || 0) + r.quantity;
  }

  const { results: houseRows } = await db.prepare(
    'SELECT house_id, level, capacity FROM animal_houses WHERE player_id = ?'
  ).bind(tgId).all().catch(() => ({ results: [] }));
  const { results: animalRows } = await db.prepare(
    'SELECT id, house_id, animal_type, start_time, ready_time, status FROM animals WHERE player_id = ? ORDER BY id ASC'
  ).bind(tgId).all().catch(() => ({ results: [] }));
  const { results: buildingRows } = await db.prepare(
    'SELECT building_id, level, unlocked FROM buildings WHERE player_id = ?'
  ).bind(tgId).all().catch(() => ({ results: [] }));
  const { results: prodRows } = await db.prepare(
    `SELECT id, building_id, recipe_id, output_id, output_amount, start_time, ready_time, status
     FROM production_queue WHERE player_id = ? AND status != 'collected' ORDER BY id ASC`
  ).bind(tgId).all().catch(() => ({ results: [] }));

  const animals = (animalRows || []).map((a) => ({
    id: a.id,
    houseId: a.house_id,
    animalType: a.animal_type,
    startTime: a.start_time,
    readyTime: a.ready_time,
    status: !a.start_time ? 'hungry' : now >= a.ready_time ? 'ready' : 'producing',
  }));

  const productionQueue = (prodRows || []).map((j) => ({
    id: j.id,
    buildingId: j.building_id,
    recipeId: j.recipe_id,
    outputId: j.output_id,
    outputAmount: j.output_amount,
    startTime: j.start_time,
    readyTime: j.ready_time,
    status: now >= j.ready_time ? 'ready' : 'producing',
  }));

  const expansions = (await db.prepare('SELECT zone_id, purchased_at FROM farm_expansions WHERE player_id = ?').bind(tgId).all().catch(() => ({ results: [] }))).results || [];
  const orders = (await db.prepare("SELECT id, category, customer_name, requirements_json, reward_coins, reward_xp, reward_gems, expires_at FROM orders WHERE player_id = ? AND status = 'active' ORDER BY id ASC").bind(tgId).all().catch(() => ({ results: [] }))).results || [];
  const decorations = (await db.prepare('SELECT id, decor_id, x, y FROM farm_decorations WHERE player_id = ? ORDER BY id ASC').bind(tgId).all().catch(() => ({ results: [] }))).results || [];
  const metrics = (await db.prepare('SELECT net_worth, production_count, animal_score, design_score FROM player_metrics WHERE player_id = ?').bind(tgId).first().catch(() => null)) || { net_worth: player.coins, production_count: 0, animal_score: animals.length * 10, design_score: 0 };
  const stats = (await db.prepare('SELECT * FROM player_statistics WHERE player_id = ?').bind(tgId).first().catch(() => null)) || {};
  const grandProjects = await buildGrandProjectsState(db, tgId, { player, plots, animals, buildings: buildingRows || [], expansions, stats });
  const globalProject = await getGlobalProjectState(db, tgId);

  return {
    serverTime: now,
    season: getCurrentSeason(now),
    player: {
      id: player.telegram_id,
      name: player.name,
      username: player.username,
      level: player.level,
      xp: player.xp,
      coins: player.coins,
      gems: farm.gems,
      barnCapacity: farm.barn_capacity,
      prestigeLevel: farm.prestige_level,
    },
    plots,
    seeds,
    inventory,
    animalHouses: houseRows || [],
    animals,
    buildings: buildingRows || [],
    productionQueue,
    expansions,
    orders,
    decorations,
    metrics,
    stats,
    grandProjects,
    globalProject,
  };
}

async function incrementStats(db, tgId, deltas) {
  const allowed = [
    'crops_planted', 'crops_collected', 'vegetables_collected', 'strawberry_collected',
    'animals_fed', 'eggs_collected', 'milk_collected', 'wool_collected', 'bacon_collected',
    'flour_produced', 'bread_produced', 'items_produced', 'orders_completed',
    'coins_earned', 'farms_visited', 'players_helped',
  ];
  const sets = [];
  const vals = [];
  for (const [k, v] of Object.entries(deltas)) {
    if (allowed.includes(k) && Number(v) > 0) {
      sets.push(`${k} = ${k} + ?`);
      vals.push(Number(v));
    }
  }
  if (sets.length === 0) return;
  await db.prepare(`UPDATE player_statistics SET ${sets.join(', ')} WHERE player_id = ?`)
    .bind(...vals, tgId).run().catch(() => {});
}

function evaluateTaskProgress(task, ctx) {
  const s = ctx.stats || {};
  switch (task.type) {
    case 'OWN_PLOTS':
      return ctx.plots.filter((p) => p.unlocked).length;
    case 'COLLECT_CROP':
      if (task.filter === 'vegetables') return Number(s.vegetables_collected || 0);
      if (task.filter === 'strawberry') return Number(s.strawberry_collected || 0);
      return Number(s.crops_collected || 0);
    case 'PLANT_CROP':
      return Number(s.crops_planted || 0);
    case 'OWN_ANIMAL':
      if (task.filter) return ctx.animals.filter((a) => a.animalType === task.filter).length;
      return ctx.animals.length;
    case 'FEED_ANIMAL':
      return Number(s.animals_fed || 0);
    case 'COLLECT_ANIMAL_PRODUCT':
      if (task.filter === 'egg') return Number(s.eggs_collected || 0);
      if (task.filter === 'milk') return Number(s.milk_collected || 0);
      if (task.filter === 'wool') return Number(s.wool_collected || 0);
      return Number(s.eggs_collected || 0) + Number(s.milk_collected || 0) + Number(s.wool_collected || 0) + Number(s.bacon_collected || 0);
    case 'BUILD_STRUCTURE':
      if (task.filter) return ctx.buildings.some((b) => b.building_id === task.filter && b.unlocked) ? 1 : 0;
      return ctx.buildings.filter((b) => b.unlocked).length;
    case 'PRODUCE_ITEM':
      if (task.filter === 'flour') return Number(s.flour_produced || 0);
      if (task.filter === 'bread') return Number(s.bread_produced || 0);
      return Number(s.items_produced || 0);
    case 'COMPLETE_ORDER':
      return Number(s.orders_completed || 0);
    case 'EARN_COINS':
      return Number(s.coins_earned || 0);
    case 'EXPAND_LAND':
      return ctx.expansions.length;
    case 'VISIT_FARM':
      return Number(s.farms_visited || 0);
    case 'HELP_PLAYER':
      return Number(s.players_helped || 0);
    case 'REACH_LEVEL':
      return Number(ctx.player.level || 1);
    default:
      return 0;
  }
}

async function buildGrandProjectsState(db, tgId, ctx) {
  const { results: projRows } = await db.prepare('SELECT project_id, status FROM player_projects WHERE player_id = ?')
    .bind(tgId).all().catch(() => ({ results: [] }));
  const { results: taskRows } = await db.prepare('SELECT project_id, task_id, reward_claimed FROM player_task_progress WHERE player_id = ?')
    .bind(tgId).all().catch(() => ({ results: [] }));

  const projMap = Object.fromEntries((projRows || []).map((r) => [r.project_id, r.status]));
  const taskClaimedSet = new Set((taskRows || []).filter((r) => r.reward_claimed).map((r) => `${r.project_id}:${r.task_id}`));

  let activeProject = null;
  const projects = GRAND_PROJECTS_CONFIG.map((cfg, idx) => {
    const prevDone = idx === 0 || projMap[GRAND_PROJECTS_CONFIG[idx - 1].id] === 'reward_claimed';
    const isClaimed = projMap[cfg.id] === 'reward_claimed';

    const tasks = cfg.tasks.map((t) => {
      const progress = Math.min(t.target, evaluateTaskProgress(t, ctx));
      const claimed = taskClaimedSet.has(`${cfg.id}:${t.id}`);
      const status = !prevDone
        ? 'Locked'
        : claimed
          ? 'Reward Claimed'
          : progress >= t.target
            ? 'Completed'
            : 'In Progress';
      return { ...t, progress, status };
    });

    const completedCount = tasks.filter((t) => t.progress >= t.target).length;
    const allDone = completedCount === tasks.length;
    const status = !prevDone ? 'Locked' : isClaimed ? 'Reward Claimed' : allDone ? 'Completed' : 'In Progress';

    const projObj = { ...cfg, status, completedCount, totalTasks: tasks.length, tasks };
    if (!activeProject && prevDone && !isClaimed) activeProject = projObj;
    return projObj;
  });

  if (!activeProject) activeProject = projects[projects.length - 1];
  return { activeProject, projects };
}

async function getGlobalProjectState(db, tgId) {
  const gp = await db.prepare('SELECT * FROM global_projects WHERE id = ?').bind(GLOBAL_WORLD_PROJECT.id).first().catch(() => null);
  const myRow = await db.prepare(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM global_project_contributions WHERE global_project_id = ? AND player_id = ?'
  ).bind(GLOBAL_WORLD_PROJECT.id, tgId).first().catch(() => null);
  return {
    id: gp?.id || GLOBAL_WORLD_PROJECT.id,
    title: gp?.title || GLOBAL_WORLD_PROJECT.title,
    description: gp?.description || GLOBAL_WORLD_PROJECT.description,
    targetAmount: gp?.target_amount || GLOBAL_WORLD_PROJECT.targetAmount,
    currentAmount: gp?.current_amount || 0,
    rewardText: gp?.reward_text || GLOBAL_WORLD_PROJECT.rewardText,
    status: gp?.status || 'active',
    myContribution: Number(myRow?.total || 0),
  };
}

const ORDER_CUSTOMERS = ['Бабушка Аня', 'Пекарь Макс', 'Шеф Оливия', 'Сосед Иван', 'Купец Лео'];

function getServerItemSellPrice(id) {
  if (CROPS_CONFIG[id]) return CROPS_CONFIG[id].sellPrice;
  const rec = PRODUCTION_RECIPES_CONFIG.find((r) => r.outputId === id);
  if (rec) return rec.sellPrice;
  const animalProd = Object.values(ANIMALS_CONFIG).find((a) => a.productId === id);
  if (animalProd) return 75;
  return 40;
}

function buildOrderPayload(level, categoryId, idx, now) {
  const cat = ORDER_CATEGORIES[categoryId] || ORDER_CATEGORIES.normal;
  const unlockedCrops = CROP_ORDER.filter((c) => CROPS_CONFIG[c].unlockLevel <= level);
  const pool = categoryId === 'normal'
    ? [...unlockedCrops, 'egg']
    : categoryId === 'large'
      ? [...unlockedCrops, 'flour', 'bread', 'milk', 'cheese']
      : ['pie', 'cheese', 'juice', 'fabric', ...unlockedCrops];

  const first = pool[Math.floor(Math.random() * pool.length)];
  const second = pool[(pool.indexOf(first) + 1) % pool.length];
  const req = {};
  req[first] = categoryId === 'normal' ? 2 + (idx % 2) : categoryId === 'large' ? 3 + (idx % 3) : 2;
  if (second && second !== first && categoryId !== 'normal') {
    req[second] = 1 + (idx % 2);
  }
  let base = 0;
  for (const [k, q] of Object.entries(req)) base += getServerItemSellPrice(k) * q;
  return {
    category: cat.id,
    customerName: ORDER_CUSTOMERS[(idx + Math.floor(Math.random() * ORDER_CUSTOMERS.length)) % ORDER_CUSTOMERS.length],
    requirementsJson: JSON.stringify(req),
    rewardCoins: Math.round(base * cat.mult),
    rewardXp: cat.xp,
    rewardGems: cat.gems,
    expiresAt: now + 6 * 60 * 60 * 1000,
  };
}

async function ensureActiveOrders(db, tgId, level, now) {
  const { results } = await db.prepare("SELECT id FROM orders WHERE player_id = ? AND status = 'active' AND expires_at > ?")
    .bind(tgId, now)
    .all()
    .catch(() => ({ results: [] }));
  if ((results || []).length >= 3) return;
  const cats = ['normal', level >= 2 ? 'large' : 'normal', level >= 3 ? 'special' : 'normal'];
  for (let i = (results || []).length; i < 3; i++) {
    const o = buildOrderPayload(level, cats[i], i, now);
    await db.prepare(
      `INSERT INTO orders (player_id, category, customer_name, requirements_json, reward_coins, reward_xp, reward_gems, expires_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).bind(tgId, o.category, o.customerName, o.requirementsJson, o.rewardCoins, o.rewardXp, o.rewardGems, o.expiresAt, now).run().catch(() => {});
  }
}

async function bumpCompetitionAndMetrics(db, tgId, level, coins, points, prodInc, now) {
  const weekKey = getCompetitionWeekKey(now);
  const league = getLeagueForLevel(level).id;
  await db.batch([
    db.prepare(
      `INSERT INTO competition_scores (week_key, player_id, league, score, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(week_key, player_id) DO UPDATE SET score = score + ?, updated_at = ?`
    ).bind(weekKey, tgId, league, points, now, points, now),
    db.prepare(
      `INSERT INTO player_metrics (player_id, net_worth, production_count, animal_score, design_score)
       VALUES (?, ?, ?, 0, 0)
       ON CONFLICT(player_id) DO UPDATE SET net_worth = ?, production_count = production_count + ?`
    ).bind(tgId, coins, prodInc, coins, prodInc),
  ]).catch(() => {});
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const now = Date.now();

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'my-farm-api', serverTime: now });
    }

    if (url.pathname === '/api/config' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        initial: INITIAL_ECONOMY,
        xpRewards: XP_REWARDS,
        levelXpTable: LEVEL_XP_TABLE,
        prestigeXpStep: PRESTIGE_XP_STEP,
        plotUnlockCosts: PLOT_UNLOCK_COSTS,
        crops: CROPS_CONFIG,
        animalHouses: ANIMAL_HOUSES_CONFIG,
        animals: ANIMALS_CONFIG,
        buildings: BUILDINGS_CONFIG,
        recipes: PRODUCTION_RECIPES_CONFIG,
        territories: TERRITORIES_CONFIG,
        orderCategories: ORDER_CATEGORIES,
        decorations: DECORATIONS_CONFIG,
        grandProjects: GRAND_PROJECTS_CONFIG,
        globalProject: GLOBAL_WORLD_PROJECT,
        season: getCurrentSeason(now),
      });
    }

    if (url.pathname === '/api/season' && request.method === 'GET') {
      return jsonResponse({ ok: true, season: getCurrentSeason(now) });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'D1 database binding "DB" is not configured' }, 500);
    }

    // GET /api/leaderboards?type=xp|wealth|production|animals|design (5 separate rankings)
    if ((url.pathname === '/api/leaderboard' || url.pathname === '/api/leaderboards') && request.method === 'GET') {
      const type = url.searchParams.get('type') || 'xp';
      let sql = 'SELECT telegram_id, name, username, level, xp, coins FROM players ORDER BY level DESC, xp DESC, coins DESC LIMIT 20';
      if (type === 'wealth') {
        sql = `SELECT p.telegram_id, p.name, p.username, p.level, p.coins, COALESCE(m.net_worth, p.coins) AS metric
               FROM players p LEFT JOIN player_metrics m ON p.telegram_id = m.player_id
               ORDER BY metric DESC, p.coins DESC LIMIT 20`;
      } else if (type === 'production') {
        sql = `SELECT p.telegram_id, p.name, p.username, p.level, p.coins, COALESCE(m.production_count, 0) AS metric
               FROM players p LEFT JOIN player_metrics m ON p.telegram_id = m.player_id
               ORDER BY metric DESC, p.level DESC LIMIT 20`;
      } else if (type === 'animals') {
        sql = `SELECT p.telegram_id, p.name, p.username, p.level, p.coins, COALESCE(m.animal_score, 0) AS metric
               FROM players p LEFT JOIN player_metrics m ON p.telegram_id = m.player_id
               ORDER BY metric DESC, p.level DESC LIMIT 20`;
      } else if (type === 'design') {
        sql = `SELECT p.telegram_id, p.name, p.username, p.level, p.coins, COALESCE(m.design_score, 0) AS metric
               FROM players p LEFT JOIN player_metrics m ON p.telegram_id = m.player_id
               ORDER BY metric DESC, p.level DESC LIMIT 20`;
      }
      const { results } = await env.DB.prepare(sql).all().catch(() => ({ results: [] }));
      return jsonResponse({ ok: true, type, players: results || [] });
    }

    // Authenticated endpoints
    const initData = request.headers.get('X-Telegram-Init-Data') || '';
    const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);

    if (!verified) {
      return jsonResponse({ ok: false, error: 'Invalid Telegram initData' }, 401);
    }

    const tgId = String(verified.user.id);
    const allowed = await checkRateLimit(env.DB, tgId, now);
    if (!allowed) {
      return jsonResponse({ ok: false, error: 'Too many requests' }, 429);
    }

    // GET /api/referrals
    if (url.pathname === '/api/referrals' && request.method === 'GET') {
      const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM players WHERE referrer_id = ?')
        .bind(tgId)
        .first();
      return jsonResponse({ ok: true, telegramId: tgId, referralCount: Number(countRow?.cnt || 0) });
    }

    // GET /api/farm/state
    if (url.pathname === '/api/farm/state' && request.method === 'GET') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      await ensureActiveOrders(env.DB, tgId, player.level, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const requestId = body.requestId ? String(body.requestId) : null;

    if (requestId && (await isDuplicateRequest(env.DB, tgId, requestId))) {
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, duplicate: true, ...state });
    }

    // POST /api/crops/buy-seed
    if (url.pathname === '/api/crops/buy-seed' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const crop = CROPS_CONFIG[body.cropId];
      const amount = Math.max(1, Math.min(50, Math.floor(Number(body.amount) || 1)));
      if (!crop) return jsonResponse({ ok: false, error: 'Неизвестная культура' }, 400);
      if (player.level < crop.unlockLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${crop.unlockLevel} уровень` }, 400);
      }
      const cost = crop.seedPrice * amount;
      if (player.coins < cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - cost;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'seed', ?)
           ON CONFLICT(player_id, item_id, item_type) DO UPDATE SET quantity = quantity + ?`
        ).bind(tgId, crop.id, amount, amount),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'buy_seed', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost, newCoins, JSON.stringify({ cropId: crop.id, amount }), requestId, now),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/crops/plant
    if (url.pathname === '/api/crops/plant' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const plotIndex = Number(body.plotIndex);
      const crop = CROPS_CONFIG[body.cropId];
      const buyIfMissing = Boolean(body.buyIfMissing);

      if (!crop) return jsonResponse({ ok: false, error: 'Неизвестная культура' }, 400);
      if (player.level < crop.unlockLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${crop.unlockLevel} уровень` }, 400);
      }

      const plot = await env.DB.prepare('SELECT * FROM farm_plots WHERE player_id = ? AND plot_index = ?')
        .bind(tgId, plotIndex)
        .first();
      if (!plot || !plot.unlocked) return jsonResponse({ ok: false, error: 'Грядка недоступна' }, 400);
      if (plot.crop_id) return jsonResponse({ ok: false, error: 'Грядка уже занята' }, 400);

      const seedRow = await env.DB.prepare(
        `SELECT quantity FROM inventory WHERE player_id = ? AND item_id = ? AND item_type = 'seed'`
      ).bind(tgId, crop.id).first();
      const seedQty = seedRow?.quantity || 0;

      const statements = [];
      let coinsAfter = player.coins;

      if (seedQty <= 0) {
        if (!buyIfMissing) return jsonResponse({ ok: false, error: 'Нет семян' }, 400);
        if (player.coins < crop.seedPrice) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);
        coinsAfter -= crop.seedPrice;
      } else {
        statements.push(
          env.DB.prepare(
            `UPDATE inventory SET quantity = quantity - 1 WHERE player_id = ? AND item_id = ? AND item_type = 'seed'`
          ).bind(tgId, crop.id)
        );
      }

      const prog = applyXpAndLevel({ ...player, coins: coinsAfter }, XP_REWARDS.plant);
      const readyTime = now + crop.growSeconds * 1000;

      statements.push(
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(
          `UPDATE farm_plots SET crop_id = ?, start_time = ?, ready_time = ?, watered = 0, status = 'growing'
           WHERE player_id = ? AND plot_index = ?`
        ).bind(crop.id, now, readyTime, tgId, plotIndex),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'plant', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, coinsAfter - player.coins, prog.coins, JSON.stringify({ plotIndex, cropId: crop.id }), requestId, now)
      );

      if (prog.gemBonus > 0) {
        statements.push(
          env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?')
            .bind(prog.gemBonus, now, tgId)
        );
      }

      await env.DB.batch(statements);
      await incrementStats(env.DB, tgId, { crops_planted: 1 });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, leveledUp: prog.leveledUp, ...state });
    }

    // POST /api/crops/water
    if (url.pathname === '/api/crops/water' && request.method === 'POST') {
      await ensureNormalizedFarm(env.DB, verified, now);
      const plotIndex = Number(body.plotIndex);
      const plot = await env.DB.prepare('SELECT * FROM farm_plots WHERE player_id = ? AND plot_index = ?')
        .bind(tgId, plotIndex)
        .first();
      if (!plot || !plot.crop_id || now >= plot.ready_time) {
        return jsonResponse({ ok: false, error: 'Нечего поливать' }, 400);
      }
      if (plot.watered) return jsonResponse({ ok: false, error: 'Уже полито' }, 400);

      const newReady = now + Math.ceil((plot.ready_time - now) * 0.5);
      await env.DB.prepare('UPDATE farm_plots SET ready_time = ?, watered = 1 WHERE player_id = ? AND plot_index = ?')
        .bind(newReady, tgId, plotIndex)
        .run();

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/crops/harvest
    if (url.pathname === '/api/crops/harvest' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      const harvestAll = Boolean(body.harvestAll);
      const plotIndex = Number(body.plotIndex);

      const { results: readyPlots } = harvestAll
        ? await env.DB.prepare(
            'SELECT * FROM farm_plots WHERE player_id = ? AND crop_id IS NOT NULL AND ready_time <= ?'
          ).bind(tgId, now).all()
        : await env.DB.prepare(
            'SELECT * FROM farm_plots WHERE player_id = ? AND plot_index = ? AND crop_id IS NOT NULL AND ready_time <= ?'
          ).bind(tgId, plotIndex, now).all();

      if (!readyPlots || readyPlots.length === 0) {
        return jsonResponse({ ok: false, error: 'Нет готового урожая' }, 400);
      }

      const usedRow = await env.DB.prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory WHERE player_id = ? AND item_type != 'seed'`
      ).bind(tgId).first();
      const used = Number(usedRow?.total || 0);

      let totalYield = 0;
      let totalXp = 0;
      const statements = [];

      let vegYield = 0;
      let berryYield = 0;
      for (const p of readyPlots) {
        const cfg = CROPS_CONFIG[p.crop_id];
        const y = cfg?.yieldAmount || 3;
        totalYield += y;
        if (cfg?.category === 'vegetables') vegYield += y;
        if (p.crop_id === 'strawberry') berryYield += y;
        totalXp += XP_REWARDS.harvest;
        statements.push(
          env.DB.prepare(
            `INSERT INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'produce', ?)
             ON CONFLICT(player_id, item_id, item_type) DO UPDATE SET quantity = quantity + ?`
          ).bind(tgId, p.crop_id, y, y),
          env.DB.prepare(
            `UPDATE farm_plots SET crop_id = NULL, start_time = 0, ready_time = 0, watered = 0, status = 'empty'
             WHERE player_id = ? AND plot_index = ?`
          ).bind(tgId, p.plot_index)
        );
      }

      if (used + totalYield > farm.barn_capacity) {
        return jsonResponse({ ok: false, error: 'Склад переполнен! Продайте урожай или расширьте амбар.' }, 400);
      }

      const prog = applyXpAndLevel(player, totalXp);
      statements.push(
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'harvest', 'xp', ?, ?, ?, ?, ?)`
        ).bind(tgId, totalXp, prog.coins, JSON.stringify({ plots: readyPlots.length, totalYield }), requestId, now)
      );
      if (prog.gemBonus > 0) {
        statements.push(
          env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?')
            .bind(prog.gemBonus, now, tgId)
        );
      }

      await env.DB.batch(statements);
      await incrementStats(env.DB, tgId, {
        crops_collected: totalYield,
        vegetables_collected: vegYield,
        strawberry_collected: berryYield,
      });
      await bumpCompetitionAndMetrics(env.DB, tgId, prog.level, prog.coins, totalYield, 0, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, totalYield, xpEarned: totalXp, leveledUp: prog.leveledUp, ...state });
    }

    // POST /api/inventory/sell
    if (url.pathname === '/api/inventory/sell' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const sellAll = Boolean(body.sellAll);
      const itemId = body.itemId;
      const amount = Math.max(1, Math.floor(Number(body.amount) || 1));

      let earned = 0;
      const statements = [];

      if (sellAll) {
        const { results: items } = await env.DB.prepare(
          `SELECT item_id, quantity FROM inventory WHERE player_id = ? AND item_type = 'produce' AND quantity > 0`
        ).bind(tgId).all();
        for (const it of items || []) {
          const price = CROPS_CONFIG[it.item_id]?.sellPrice || 0;
          if (price > 0) {
            earned += it.quantity * price;
            statements.push(
              env.DB.prepare(
                `UPDATE inventory SET quantity = 0 WHERE player_id = ? AND item_id = ? AND item_type = 'produce'`
              ).bind(tgId, it.item_id)
            );
          }
        }
      } else {
        const price = CROPS_CONFIG[itemId]?.sellPrice || 0;
        if (!price) return jsonResponse({ ok: false, error: 'Неизвестный товар' }, 400);
        const row = await env.DB.prepare(
          `SELECT quantity FROM inventory WHERE player_id = ? AND item_id = ? AND item_type = 'produce'`
        ).bind(tgId, itemId).first();
        const owned = row?.quantity || 0;
        if (owned <= 0) return jsonResponse({ ok: false, error: 'Нет на складе' }, 400);
        const qty = Math.min(owned, amount);
        earned = qty * price;
        statements.push(
          env.DB.prepare(
            `UPDATE inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ? AND item_type = 'produce'`
          ).bind(qty, tgId, itemId)
        );
      }

      if (earned <= 0) return jsonResponse({ ok: false, error: 'Нечего продавать' }, 400);

      const newCoins = player.coins + earned;
      statements.push(
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'sell', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, earned, newCoins, JSON.stringify({ sellAll, itemId }), requestId, now)
      );

      await env.DB.batch(statements);
      await incrementStats(env.DB, tgId, { coins_earned: earned });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, earned, ...state });
    }

    // POST /api/farm/unlock-plot
    if (url.pathname === '/api/farm/unlock-plot' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM farm_plots WHERE player_id = ?')
        .bind(tgId)
        .first();
      const plotCount = Number(countRow?.cnt || 0);
      if (plotCount >= PLOT_UNLOCK_COSTS.length) {
        return jsonResponse({ ok: false, error: 'Открыты все грядки' }, 400);
      }
      const cost = PLOT_UNLOCK_COSTS[plotCount];
      if (player.coins < cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - cost;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO farm_plots (player_id, plot_index, unlocked, crop_id, start_time, ready_time, watered, status)
           VALUES (?, ?, 1, NULL, 0, 0, 0, 'empty')`
        ).bind(tgId, plotCount),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'unlock_plot', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost, newCoins, JSON.stringify({ plotIndex: plotCount }), requestId, now),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/animals/buy
    if (url.pathname === '/api/animals/buy' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const cfg = ANIMALS_CONFIG[body.animalType];
      if (!cfg) return jsonResponse({ ok: false, error: 'Неизвестное животное' }, 400);
      if (player.level < cfg.minLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${cfg.minLevel} уровень` }, 400);
      }
      if (player.coins < cfg.buyPrice) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const houseCfg = ANIMAL_HOUSES_CONFIG[cfg.houseId];
      let house = await env.DB.prepare('SELECT * FROM animal_houses WHERE player_id = ? AND house_id = ?')
        .bind(tgId, cfg.houseId)
        .first();
      if (!house) {
        await env.DB.prepare(
          'INSERT INTO animal_houses (player_id, house_id, level, capacity) VALUES (?, ?, 1, ?)'
        ).bind(tgId, cfg.houseId, houseCfg.baseCapacity).run();
        house = { capacity: houseCfg.baseCapacity };
      }

      const cntRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM animals WHERE player_id = ? AND house_id = ?')
        .bind(tgId, cfg.houseId)
        .first();
      if (Number(cntRow?.cnt || 0) >= house.capacity) {
        return jsonResponse({ ok: false, error: `Загон «${houseCfg.name}» заполнен! Улучшите помещение.` }, 400);
      }

      const newCoins = player.coins - cfg.buyPrice;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO animals (player_id, house_id, animal_type, start_time, ready_time, status) VALUES (?, ?, ?, 0, 0, 'hungry')`
        ).bind(tgId, cfg.houseId, cfg.id),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'buy_animal', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cfg.buyPrice, newCoins, JSON.stringify({ animalType: cfg.id }), requestId, now),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/animals/feed
    if (url.pathname === '/api/animals/feed' && request.method === 'POST') {
      await ensureNormalizedFarm(env.DB, verified, now);
      const animalId = Number(body.animalId);
      const animal = await env.DB.prepare('SELECT * FROM animals WHERE id = ? AND player_id = ?')
        .bind(animalId, tgId)
        .first();
      if (!animal) return jsonResponse({ ok: false, error: 'Животное не найдено' }, 404);
      if (animal.start_time > 0) return jsonResponse({ ok: false, error: 'Животное уже накормлено' }, 400);

      const cfg = ANIMALS_CONFIG[animal.animal_type];
      const invRow = await env.DB.prepare(
        `SELECT SUM(quantity) AS qty FROM inventory WHERE player_id = ? AND item_id = ? AND item_type != 'seed'`
      ).bind(tgId, cfg.feedId).first();
      if (Number(invRow?.qty || 0) < cfg.feedAmount) {
        return jsonResponse({ ok: false, error: `Недостаточно корма (${cfg.feedId})` }, 400);
      }

      const readyTime = now + cfg.intervalSeconds * 1000;
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ? AND item_type = 'produce'`
        ).bind(cfg.feedAmount, tgId, cfg.feedId),
        env.DB.prepare(
          `UPDATE animals SET start_time = ?, ready_time = ?, status = 'producing' WHERE id = ? AND player_id = ?`
        ).bind(now, readyTime, animalId, tgId),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/animals/collect
    if (url.pathname === '/api/animals/collect' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      const animalId = Number(body.animalId);
      const animal = await env.DB.prepare('SELECT * FROM animals WHERE id = ? AND player_id = ?')
        .bind(animalId, tgId)
        .first();
      if (!animal || !animal.start_time || now < animal.ready_time) {
        return jsonResponse({ ok: false, error: 'Продукция ещё не готова' }, 400);
      }

      const cfg = ANIMALS_CONFIG[animal.animal_type];
      const usedRow = await env.DB.prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory WHERE player_id = ? AND item_type != 'seed'`
      ).bind(tgId).first();
      if (Number(usedRow?.total || 0) + cfg.productAmount > farm.barn_capacity) {
        return jsonResponse({ ok: false, error: 'Амбар переполнен!' }, 400);
      }

      const prog = applyXpAndLevel(player, XP_REWARDS.animalProduce);
      const statements = [
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(
          `INSERT INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'produce', ?)
           ON CONFLICT(player_id, item_id, item_type) DO UPDATE SET quantity = quantity + ?`
        ).bind(tgId, cfg.productId, cfg.productAmount, cfg.productAmount),
        env.DB.prepare(
          `UPDATE animals SET start_time = 0, ready_time = 0, status = 'hungry' WHERE id = ? AND player_id = ?`
        ).bind(animalId, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'collect_animal', 'xp', ?, ?, ?, ?, ?)`
        ).bind(tgId, XP_REWARDS.animalProduce, prog.coins, JSON.stringify({ animalId, productId: cfg.productId }), requestId, now),
      ];
      if (prog.gemBonus > 0) {
        statements.push(
          env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?').bind(prog.gemBonus, now, tgId)
        );
      }
      await env.DB.batch(statements);
      const statKey =
        cfg.productId === 'egg' ? 'eggs_collected'
          : cfg.productId === 'milk' ? 'milk_collected'
            : cfg.productId === 'wool' ? 'wool_collected' : 'bacon_collected';
      await incrementStats(env.DB, tgId, { [statKey]: cfg.productAmount });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, leveledUp: prog.leveledUp, ...state });
    }

    // POST /api/animals/upgrade-house
    if (url.pathname === '/api/animals/upgrade-house' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const houseCfg = ANIMAL_HOUSES_CONFIG[body.houseId];
      if (!houseCfg) return jsonResponse({ ok: false, error: 'Неизвестное помещение' }, 400);
      if (player.level < houseCfg.minLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${houseCfg.minLevel} уровень` }, 400);
      }

      const house = await env.DB.prepare('SELECT * FROM animal_houses WHERE player_id = ? AND house_id = ?')
        .bind(tgId, houseCfg.id)
        .first();
      const curLevel = house?.level || 0;
      if (curLevel >= houseCfg.maxLevel) {
        return jsonResponse({ ok: false, error: 'Максимальный уровень помещения' }, 400);
      }
      const cost = houseCfg.upgradeBaseCost * (curLevel + 1);
      if (player.coins < cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - cost;
      const newCap = (house?.capacity || houseCfg.baseCapacity) + 2;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO animal_houses (player_id, house_id, level, capacity) VALUES (?, ?, 1, ?)
           ON CONFLICT(player_id, house_id) DO UPDATE SET level = level + 1, capacity = ?`
        ).bind(tgId, houseCfg.id, houseCfg.baseCapacity, newCap),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'upgrade_house', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost, newCoins, JSON.stringify({ houseId: houseCfg.id }), requestId, now),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/buildings/build
    if (url.pathname === '/api/buildings/build' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const bCfg = BUILDINGS_CONFIG[body.buildingId];
      if (!bCfg) return jsonResponse({ ok: false, error: 'Неизвестное здание' }, 400);
      if (player.level < bCfg.minLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${bCfg.minLevel} уровень` }, 400);
      }
      const existingB = await env.DB.prepare('SELECT * FROM buildings WHERE player_id = ? AND building_id = ?')
        .bind(tgId, bCfg.id)
        .first();
      if (existingB?.unlocked) return jsonResponse({ ok: false, error: 'Здание уже построено' }, 400);
      if (player.coins < bCfg.buildCost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - bCfg.buildCost;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO buildings (player_id, building_id, level, unlocked) VALUES (?, ?, 1, 1)
           ON CONFLICT(player_id, building_id) DO UPDATE SET unlocked = 1`
        ).bind(tgId, bCfg.id),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'build', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -bCfg.buildCost, newCoins, JSON.stringify({ buildingId: bCfg.id }), requestId, now),
      ]);

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/production/start
    if (url.pathname === '/api/production/start' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const recipe = PRODUCTION_RECIPES_CONFIG.find((r) => r.id === body.recipeId);
      if (!recipe) return jsonResponse({ ok: false, error: 'Рецепт не найден' }, 400);
      if (player.level < recipe.minLevel) {
        return jsonResponse({ ok: false, error: `Нужен ${recipe.minLevel} уровень` }, 400);
      }

      const bRow = await env.DB.prepare('SELECT unlocked FROM buildings WHERE player_id = ? AND building_id = ?')
        .bind(tgId, recipe.buildingId)
        .first();
      if (!bRow?.unlocked) {
        return jsonResponse({ ok: false, error: 'Сначала постройте здание!' }, 400);
      }

      const statements = [];
      for (const [itemId, qty] of Object.entries(recipe.ingredients)) {
        const invRow = await env.DB.prepare(
          `SELECT quantity, item_type FROM inventory WHERE player_id = ? AND item_id = ? AND item_type != 'seed' AND quantity >= ?`
        ).bind(tgId, itemId, qty).first();
        if (!invRow) {
          return jsonResponse({ ok: false, error: `Недостаточно: ${itemId}` }, 400);
        }
        statements.push(
          env.DB.prepare(
            `UPDATE inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ? AND item_type = ?`
          ).bind(qty, tgId, itemId, invRow.item_type)
        );
      }

      const readyTime = now + recipe.durationSeconds * 1000;
      statements.push(
        env.DB.prepare(
          `INSERT INTO production_queue (player_id, building_id, recipe_id, output_id, output_amount, start_time, ready_time, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'producing')`
        ).bind(tgId, recipe.buildingId, recipe.id, recipe.outputId, recipe.outputAmount, now, readyTime)
      );

      await env.DB.batch(statements);
      await incrementStats(env.DB, tgId, { crops_planted: 1 });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    // POST /api/production/collect
    if (url.pathname === '/api/production/collect' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      const jobId = Number(body.jobId);
      const job = await env.DB.prepare(
        `SELECT * FROM production_queue WHERE id = ? AND player_id = ? AND status != 'collected' AND ready_time <= ?`
      ).bind(jobId, tgId, now).first();
      if (!job) return jsonResponse({ ok: false, error: 'Товар ещё не готов' }, 400);

      const usedRow = await env.DB.prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory WHERE player_id = ? AND item_type != 'seed'`
      ).bind(tgId).first();
      if (Number(usedRow?.total || 0) + job.output_amount > farm.barn_capacity) {
        return jsonResponse({ ok: false, error: 'Амбар переполнен!' }, 400);
      }

      const prog = applyXpAndLevel(player, XP_REWARDS.production);
      const statements = [
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(
          `INSERT INTO inventory (player_id, item_id, item_type, quantity) VALUES (?, ?, 'product', ?)
           ON CONFLICT(player_id, item_id, item_type) DO UPDATE SET quantity = quantity + ?`
        ).bind(tgId, job.output_id, job.output_amount, job.output_amount),
        env.DB.prepare(`UPDATE production_queue SET status = 'collected' WHERE id = ? AND player_id = ?`)
          .bind(jobId, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'collect_production', 'xp', ?, ?, ?, ?, ?)`
        ).bind(tgId, XP_REWARDS.production, prog.coins, JSON.stringify({ jobId, outputId: job.output_id }), requestId, now),
      ];
      if (prog.gemBonus > 0) {
        statements.push(
          env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?').bind(prog.gemBonus, now, tgId)
        );
      }
      await env.DB.batch(statements);
      const prodStats = { items_produced: job.output_amount };
      if (job.output_id === 'flour') prodStats.flour_produced = job.output_amount;
      if (job.output_id === 'bread') prodStats.bread_produced = job.output_amount;
      await incrementStats(env.DB, tgId, prodStats);
      await bumpCompetitionAndMetrics(env.DB, tgId, prog.level, prog.coins, 5, 1, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, leveledUp: prog.leveledUp, ...state });
    }

    // ==================== STAGE 3: TERRITORIES, BARN, ORDERS ====================
    if (url.pathname === '/api/farm/expand-territory' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const zone = TERRITORIES_CONFIG.find((z) => z.id === body.zoneId);
      if (!zone) return jsonResponse({ ok: false, error: 'Территория не найдена' }, 400);
      if (player.level < zone.minLevel) return jsonResponse({ ok: false, error: `Нужен ${zone.minLevel} уровень` }, 400);
      const exists = await env.DB.prepare('SELECT unlocked FROM farm_expansions WHERE player_id = ? AND zone_id = ?')
        .bind(tgId, zone.id).first();
      if (exists?.unlocked) return jsonResponse({ ok: false, error: 'Территория уже открыта' }, 400);
      if (player.coins < zone.cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - zone.cost;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare('INSERT INTO farm_expansions (player_id, zone_id, unlocked, purchased_at) VALUES (?, ?, 1, ?)')
          .bind(tgId, zone.id, now),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'expand_territory', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -zone.cost, newCoins, JSON.stringify({ zoneId: zone.id }), requestId, now),
      ]);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    if (url.pathname === '/api/barn/upgrade' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      const cost = getBarnUpgradeCost(farm.barn_capacity);
      if (player.coins < cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);
      const newCoins = player.coins - cost;
      const newCap = farm.barn_capacity + 30;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare('UPDATE farms SET barn_capacity = ?, updated_at = ? WHERE player_id = ?').bind(newCap, now, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'upgrade_barn', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost, newCoins, JSON.stringify({ barnCapacity: newCap }), requestId, now),
      ]);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    if (url.pathname === '/api/orders/refresh' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      await env.DB.prepare("UPDATE orders SET status = 'expired' WHERE player_id = ? AND status = 'active'").bind(tgId).run();
      await ensureActiveOrders(env.DB, tgId, player.level, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    if (url.pathname === '/api/orders/fulfill' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const orderId = Number(body.orderId);
      const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND player_id = ? AND status = 'active'")
        .bind(orderId, tgId).first();
      if (!order) return jsonResponse({ ok: false, error: 'Заказ не найден' }, 404);

      const reqs = JSON.parse(order.requirements_json || '{}');
      const statements = [];
      for (const [itemId, qty] of Object.entries(reqs)) {
        const invRow = await env.DB.prepare(
          `SELECT item_type, quantity FROM inventory WHERE player_id = ? AND item_id = ? AND item_type != 'seed' AND quantity >= ?`
        ).bind(tgId, itemId, qty).first();
        if (!invRow) return jsonResponse({ ok: false, error: `Не хватает: ${itemId}` }, 400);
        statements.push(
          env.DB.prepare(
            `UPDATE inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ? AND item_type = ?`
          ).bind(qty, tgId, itemId, invRow.item_type)
        );
      }

      const prog = applyXpAndLevel({ ...player, coins: player.coins + order.reward_coins }, order.reward_xp);
      statements.push(
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare("UPDATE orders SET status = 'completed' WHERE id = ? AND player_id = ?").bind(orderId, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'order_fulfill', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, order.reward_coins, prog.coins, JSON.stringify({ orderId, category: order.category }), requestId, now)
      );
      const totalGems = (order.reward_gems || 0) + prog.gemBonus;
      if (totalGems > 0) {
        statements.push(
          env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?').bind(totalGems, now, tgId)
        );
      }
      await env.DB.batch(statements);
      await ensureActiveOrders(env.DB, tgId, prog.level, now);
      await incrementStats(env.DB, tgId, { orders_completed: 1, coins_earned: order.reward_coins });
      await bumpCompetitionAndMetrics(env.DB, tgId, prog.level, prog.coins, 10, 0, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, rewardCoins: order.reward_coins, rewardXp: order.reward_xp, leveledUp: prog.leveledUp, ...state });
    }

    // ==================== STAGE 4: SOCIAL SYSTEM ====================
    if (url.pathname === '/api/friends/search' && request.method === 'GET') {
      const q = `%${(url.searchParams.get('q') || '').trim()}%`;
      const { results } = await env.DB.prepare(
        `SELECT telegram_id, name, username, level FROM players
         WHERE telegram_id != ? AND (name LIKE ? OR username LIKE ?)
         ORDER BY level DESC LIMIT 15`
      ).bind(tgId, q, q).all();
      return jsonResponse({ ok: true, players: results || [] });
    }

    if (url.pathname === '/api/friends/list' && request.method === 'GET') {
      const { results: friends } = await env.DB.prepare(
        `SELECT f.friend_id, f.status, p.name, p.username, p.level, p.coins
         FROM friends f JOIN players p ON f.friend_id = p.telegram_id
         WHERE f.player_id = ? ORDER BY f.status ASC, p.level DESC`
      ).bind(tgId).all();
      const { results: incoming } = await env.DB.prepare(
        `SELECT f.player_id AS friend_id, p.name, p.username, p.level
         FROM friends f JOIN players p ON f.player_id = p.telegram_id
         WHERE f.friend_id = ? AND f.status = 'pending'`
      ).bind(tgId).all();
      const { results: gifts } = await env.DB.prepare(
        `SELECT g.id, g.sender_id, g.gift_type, g.amount, p.name AS sender_name
         FROM gifts g JOIN players p ON g.sender_id = p.telegram_id
         WHERE g.receiver_id = ? AND g.claimed = 0 ORDER BY g.id DESC LIMIT 20`
      ).bind(tgId).all();
      return jsonResponse({ ok: true, friends: friends || [], incoming: incoming || [], gifts: gifts || [] });
    }

    if (url.pathname === '/api/friends/request' && request.method === 'POST') {
      const targetId = String(body.targetId || '');
      if (!targetId || targetId === tgId) return jsonResponse({ ok: false, error: 'Некорректный ID' }, 400);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO friends (player_id, friend_id, status, created_at) VALUES (?, ?, 'pending', ?)`
      ).bind(tgId, targetId, now).run();
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/api/friends/accept' && request.method === 'POST') {
      const friendId = String(body.friendId || '');
      await env.DB.batch([
        env.DB.prepare("UPDATE friends SET status = 'accepted' WHERE player_id = ? AND friend_id = ?").bind(friendId, tgId),
        env.DB.prepare(
          `INSERT INTO friends (player_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)
           ON CONFLICT(player_id, friend_id) DO UPDATE SET status = 'accepted'`
        ).bind(tgId, friendId, now),
      ]);
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/api/friends/remove' && request.method === 'POST') {
      const friendId = String(body.friendId || '');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM friends WHERE player_id = ? AND friend_id = ?').bind(tgId, friendId),
        env.DB.prepare('DELETE FROM friends WHERE player_id = ? AND friend_id = ?').bind(friendId, tgId),
      ]);
      return jsonResponse({ ok: true });
    }

    if (url.pathname.startsWith('/api/visits/') && request.method === 'GET') {
      const hostId = url.pathname.replace('/api/visits/', '');
      const host = await env.DB.prepare('SELECT telegram_id, name, username, level FROM players WHERE telegram_id = ?')
        .bind(hostId).first();
      if (!host) return jsonResponse({ ok: false, error: 'Ферма не найдена' }, 404);
      const { results: plots } = await env.DB.prepare(
        'SELECT plot_index, crop_id, ready_time, watered FROM farm_plots WHERE player_id = ? ORDER BY plot_index ASC'
      ).bind(hostId).all();
      const { results: animals } = await env.DB.prepare(
        'SELECT animal_type FROM animals WHERE player_id = ?'
      ).bind(hostId).all();
      const { results: decor } = await env.DB.prepare(
        'SELECT decor_id FROM farm_decorations WHERE player_id = ?'
      ).bind(hostId).all();
      const todayKey = new Date(now).toISOString().slice(0, 10);
      const visited = await env.DB.prepare(
        'SELECT 1 FROM neighbor_visits WHERE visitor_id = ? AND host_id = ? AND visit_date = ?'
      ).bind(tgId, hostId, todayKey).first();
      return jsonResponse({
        ok: true,
        host,
        plots: (plots || []).map((p) => ({ ...p, status: !p.crop_id ? 'empty' : now >= p.ready_time ? 'ready' : 'growing' })),
        animals: animals || [],
        decor: decor || [],
        alreadyHelpedToday: Boolean(visited),
      });
    }

    if (url.pathname === '/api/visits/help' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const hostId = String(body.hostId || '');
      if (!hostId || hostId === tgId) return jsonResponse({ ok: false, error: 'Нельзя помочь себе' }, 400);
      const todayKey = new Date(now).toISOString().slice(0, 10);
      const visited = await env.DB.prepare(
        'SELECT 1 FROM neighbor_visits WHERE visitor_id = ? AND host_id = ? AND visit_date = ?'
      ).bind(tgId, hostId, todayKey).first();
      if (visited) return jsonResponse({ ok: false, error: 'Вы уже помогли этому игроку сегодня' }, 400);

      const hostPlot = await env.DB.prepare(
        'SELECT plot_index, ready_time FROM farm_plots WHERE player_id = ? AND crop_id IS NOT NULL AND watered = 0 AND ready_time > ? LIMIT 1'
      ).bind(hostId, now).first();

      const prog = applyXpAndLevel({ ...player, coins: player.coins + 15 }, 5);
      const stmts = [
        env.DB.prepare('INSERT INTO neighbor_visits (visitor_id, host_id, visit_date, action_type, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(tgId, hostId, todayKey, 'water', now),
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
      ];
      if (hostPlot) {
        const newReady = now + Math.ceil((hostPlot.ready_time - now) * 0.5);
        stmts.push(
          env.DB.prepare('UPDATE farm_plots SET ready_time = ?, watered = 1 WHERE player_id = ? AND plot_index = ?')
            .bind(newReady, hostId, hostPlot.plot_index)
        );
      }
      await env.DB.batch(stmts);
      await incrementStats(env.DB, tgId, { players_helped: 1, coins_earned: 15 });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, rewardCoins: 15, rewardXp: 5, ...state });
    }

    if (url.pathname === '/api/gifts/send' && request.method === 'POST') {
      const receiverId = String(body.receiverId || '');
      if (!receiverId || receiverId === tgId) return jsonResponse({ ok: false, error: 'Некорректный получатель' }, 400);
      await env.DB.prepare(
        `INSERT INTO gifts (sender_id, receiver_id, gift_type, amount, claimed, created_at) VALUES (?, ?, 'coins', 25, 0, ?)`
      ).bind(tgId, receiverId, now).run();
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/api/gifts/claim' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const giftId = Number(body.giftId);
      const gift = await env.DB.prepare('SELECT * FROM gifts WHERE id = ? AND receiver_id = ? AND claimed = 0')
        .bind(giftId, tgId).first();
      if (!gift) return jsonResponse({ ok: false, error: 'Подарок не найден' }, 404);
      const newCoins = player.coins + gift.amount;
      await env.DB.batch([
        env.DB.prepare('UPDATE gifts SET claimed = 1 WHERE id = ? AND receiver_id = ?').bind(giftId, tgId),
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
      ]);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, amount: gift.amount, ...state });
    }

    // ==================== STAGE 5: WEEKLY COMPETITIONS ====================
    if (url.pathname === '/api/competitions/current' && request.method === 'GET') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const weekKey = getCompetitionWeekKey(now);
      const league = getLeagueForLevel(player.level);
      const { results } = await env.DB.prepare(
        `SELECT cs.player_id, cs.score, p.name, p.level
         FROM competition_scores cs JOIN players p ON cs.player_id = p.telegram_id
         WHERE cs.week_key = ? AND cs.league = ?
         ORDER BY cs.score DESC LIMIT 15`
      ).bind(weekKey, league.id).all();
      return jsonResponse({ ok: true, weekKey, league, title: 'Еженедельный чемпионат фермеров', entries: results || [] });
    }

    // ==================== STAGE 6: DECORATIONS & PRESTIGE ====================
    if (url.pathname === '/api/decor/buy' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      const cfg = DECORATIONS_CONFIG.find((d) => d.id === body.decorId);
      if (!cfg) return jsonResponse({ ok: false, error: 'Декорация не найдена' }, 400);
      if (player.coins < cfg.costCoins) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);
      if (farm.gems < cfg.costGems) return jsonResponse({ ok: false, error: 'Недостаточно кристаллов (💎)' }, 400);

      const newCoins = player.coins - cfg.costCoins;
      const newGems = farm.gems - cfg.costGems;
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare('UPDATE farms SET gems = ?, updated_at = ? WHERE player_id = ?').bind(newGems, now, tgId),
        env.DB.prepare('INSERT INTO farm_decorations (player_id, decor_id, x, y, created_at) VALUES (?, ?, 0, 0, ?)')
          .bind(tgId, cfg.id, now),
        env.DB.prepare(
          `INSERT INTO player_metrics (player_id, net_worth, production_count, animal_score, design_score)
           VALUES (?, ?, 0, 0, ?)
           ON CONFLICT(player_id) DO UPDATE SET design_score = design_score + ?, net_worth = ?`
        ).bind(tgId, newCoins, cfg.beauty, cfg.beauty, newCoins),
      ]);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, ...state });
    }

    if (url.pathname === '/api/prestige/activate' && request.method === 'POST') {
      const { player, farm } = await ensureNormalizedFarm(env.DB, verified, now);
      if (player.level < 50) return jsonResponse({ ok: false, error: 'Престиж доступен с 50 уровня' }, 400);
      const nextPrestige = (farm.prestige_level || 0) + 1;
      await env.DB.prepare('UPDATE farms SET prestige_level = ?, updated_at = ? WHERE player_id = ?')
        .bind(nextPrestige, now, tgId).run();
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, prestigeLevel: nextPrestige, ...state });
    }

    // ==================== GRAND PROJECTS & GLOBAL WORLD ====================
    if (url.pathname === '/api/projects/claim-task' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const projectId = String(body.projectId || '');
      const taskId = String(body.taskId || '');
      const fullState = await buildFarmStateResponse(env.DB, tgId, now);
      const proj = fullState.grandProjects.projects.find((p) => p.id === projectId);
      if (!proj || proj.status === 'Locked') return jsonResponse({ ok: false, error: 'Проект ещё не открыт' }, 400);
      const task = proj.tasks.find((t) => t.id === taskId);
      if (!task) return jsonResponse({ ok: false, error: 'Задание не найдено' }, 404);
      if (task.status === 'Reward Claimed') return jsonResponse({ ok: false, error: 'Награда уже получена' }, 400);
      if (task.progress < task.target) return jsonResponse({ ok: false, error: 'Задание ещё не выполнено' }, 400);

      const newCoins = player.coins + (task.rewardCoins || 0);
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO player_task_progress (player_id, project_id, task_id, reward_claimed, claimed_at)
           VALUES (?, ?, ?, 1, ?)
           ON CONFLICT(player_id, project_id, task_id) DO UPDATE SET reward_claimed = 1, claimed_at = ?`
        ).bind(tgId, projectId, taskId, now, now),
        env.DB.prepare('UPDATE players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'project_task_reward', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, task.rewardCoins || 0, newCoins, JSON.stringify({ projectId, taskId }), requestId, now),
      ]);
      await incrementStats(env.DB, tgId, { coins_earned: task.rewardCoins || 0 });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, rewardCoins: task.rewardCoins || 0, ...state });
    }

    if (url.pathname === '/api/projects/claim-project' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const projectId = String(body.projectId || '');
      const fullState = await buildFarmStateResponse(env.DB, tgId, now);
      const proj = fullState.grandProjects.projects.find((p) => p.id === projectId);
      if (!proj) return jsonResponse({ ok: false, error: 'Проект не найден' }, 404);
      if (proj.status === 'Reward Claimed') return jsonResponse({ ok: false, error: 'Награда уже получена' }, 400);
      if (proj.completedCount < proj.totalTasks) return jsonResponse({ ok: false, error: 'Выполните все задания проекта' }, 400);

      const r = proj.reward;
      const prog = applyXpAndLevel({ ...player, coins: player.coins + (r.coins || 0) }, r.xp || 0);
      const totalGems = (r.gems || 0) + prog.gemBonus;
      const stmts = [
        env.DB.prepare(
          `INSERT INTO player_projects (player_id, project_id, status, completed_at)
           VALUES (?, ?, 'reward_claimed', ?)
           ON CONFLICT(player_id, project_id) DO UPDATE SET status = 'reward_claimed', completed_at = ?`
        ).bind(tgId, projectId, now, now),
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'grand_project_reward', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, r.coins || 0, prog.coins, JSON.stringify({ projectId }), requestId, now),
      ];
      if (totalGems > 0) {
        stmts.push(env.DB.prepare('UPDATE farms SET gems = gems + ?, updated_at = ? WHERE player_id = ?').bind(totalGems, now, tgId));
      }
      if (r.title) {
        stmts.push(env.DB.prepare('INSERT OR IGNORE INTO player_titles (player_id, title, earned_at) VALUES (?, ?, ?)').bind(tgId, r.title, now));
      }
      if (r.decorId) {
        stmts.push(env.DB.prepare('INSERT INTO farm_decorations (player_id, decor_id, x, y, created_at) VALUES (?, ?, 0, 0, ?)').bind(tgId, r.decorId, now));
      }
      await env.DB.batch(stmts);
      await incrementStats(env.DB, tgId, { coins_earned: r.coins || 0 });
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, reward: r, leveledUp: prog.leveledUp, ...state });
    }

    if (url.pathname === '/api/global/contribute' && request.method === 'POST') {
      const { player } = await ensureNormalizedFarm(env.DB, verified, now);
      const itemId = String(body.itemId || '');
      const amount = Math.max(1, Math.min(100, Math.floor(Number(body.amount) || 1)));
      const invRow = await env.DB.prepare(
        `SELECT item_type, quantity FROM inventory WHERE player_id = ? AND item_id = ? AND item_type != 'seed' AND quantity >= ?`
      ).bind(tgId, itemId, amount).first();
      if (!invRow) return jsonResponse({ ok: false, error: 'Недостаточно ресурсов на складе' }, 400);

      const coinReward = Math.round(getServerItemSellPrice(itemId) * amount * 1.2);
      const xpReward = amount * 2;
      const prog = applyXpAndLevel({ ...player, coins: player.coins + coinReward }, xpReward);

      const stmts = [
        env.DB.prepare(`UPDATE inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ? AND item_type = ?`)
          .bind(amount, tgId, itemId, invRow.item_type),
        env.DB.prepare('UPDATE players SET level = ?, xp = ?, coins = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, now, tgId),
        env.DB.prepare(`UPDATE global_projects SET current_amount = current_amount + ? WHERE id = ?`)
          .bind(amount, GLOBAL_WORLD_PROJECT.id),
        env.DB.prepare(
          `INSERT INTO global_project_contributions (global_project_id, player_id, amount, created_at) VALUES (?, ?, ?, ?)`
        ).bind(GLOBAL_WORLD_PROJECT.id, tgId, amount, now),
        env.DB.prepare(
          `INSERT INTO transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'global_contribute', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, coinReward, prog.coins, JSON.stringify({ itemId, amount }), requestId, now),
      ];
      await env.DB.batch(stmts);
      await incrementStats(env.DB, tgId, { coins_earned: coinReward });
      await bumpCompetitionAndMetrics(env.DB, tgId, prog.level, prog.coins, amount * 2, 0, now);
      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, coinReward, xpReward, ...state });
    }

    // POST /api/sync (HARDENED: only stores safe UI preferences, never overwrites coins/xp/level/inventory!)
    if (url.pathname === '/api/sync' && request.method === 'POST') {
      await ensureNormalizedFarm(env.DB, verified, now);
      const bodySync = body;
      const existing = await env.DB.prepare('SELECT state_json FROM players WHERE telegram_id = ?').bind(tgId).first();
      if (bodySync.mode === 'load') {
        return jsonResponse({ ok: true, state: existing ? JSON.parse(existing.state_json || '{}') : null });
      }

      const incoming = bodySync.state && typeof bodySync.state === 'object' ? bodySync.state : {};
      let current = {};
      try {
        current = JSON.parse(existing?.state_json || '{}');
      } catch {
        current = {};
      }
      const safePrefs = {
        ...current,
        soundEnabled: incoming.soundEnabled !== undefined ? Boolean(incoming.soundEnabled) : current.soundEnabled,
        onboardingStep: incoming.onboardingStep !== undefined ? Math.min(4, Math.max(0, Number(incoming.onboardingStep) || 0)) : current.onboardingStep,
      };

      await env.DB.prepare('UPDATE players SET state_json = ?, updated_at = ? WHERE telegram_id = ?')
        .bind(JSON.stringify(safePrefs), now, tgId).run();

      return jsonResponse({ ok: true, referralBonus: 0 });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
