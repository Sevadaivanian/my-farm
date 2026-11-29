// Cloudflare Worker backend for "Моя ферма" (Farm Empire) Telegram Mini App
import {
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  BUILDINGS_CONFIG,
  CROPS_CONFIG,
  CROP_ORDER,
  INITIAL_ECONOMY,
  LEVEL_XP_TABLE,
  PLOT_UNLOCK_COSTS,
  PRESTIGE_XP_STEP,
  PRODUCTION_RECIPES_CONFIG,
  XP_REWARDS,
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

  return {
    serverTime: now,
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
  };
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
      });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'D1 database binding "DB" is not configured' }, 500);
    }

    // GET /api/leaderboard
    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT telegram_id, name, username, level, coins FROM players ORDER BY level DESC, coins DESC LIMIT 20'
      ).all();
      return jsonResponse({ ok: true, players: results || [] });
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
      await ensureNormalizedFarm(env.DB, verified, now);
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

      for (const p of readyPlots) {
        const cfg = CROPS_CONFIG[p.crop_id];
        const y = cfg?.yieldAmount || 3;
        totalYield += y;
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

      const state = await buildFarmStateResponse(env.DB, tgId, now);
      return jsonResponse({ ok: true, leveledUp: prog.leveledUp, ...state });
    }

    // POST /api/sync (legacy compatibility for extended client features)
    if (url.pathname === '/api/sync' && request.method === 'POST') {
      const bodySync = body;
      const name = verified.user.first_name || verified.user.username || 'Фермер';
      const username = verified.user.username || '';

      const existing = await env.DB.prepare('SELECT * FROM players WHERE telegram_id = ?').bind(tgId).first();
      if (bodySync.mode === 'load') {
        return jsonResponse({ ok: true, state: existing ? JSON.parse(existing.state_json) : null });
      }

      const state = bodySync.state;
      if (!state || typeof state !== 'object') {
        return jsonResponse({ ok: false, error: 'Missing state' }, 400);
      }

      const level = Math.max(1, Number(state.level) || 1);
      const xp = Math.max(0, Number(state.xp) || 0);
      const coins = Math.max(0, Number(state.coins) || 0);
      const rawRef = (verified.startParam || '').replace(/^ref_/, '');
      const referrerId = existing?.referrer_id || (rawRef && rawRef !== tgId ? rawRef : '');

      let referralBonus = 0;
      if (!existing && referrerId) {
        const refPlayer = await env.DB.prepare('SELECT coins, state_json FROM players WHERE telegram_id = ?')
          .bind(referrerId)
          .first();
        if (refPlayer) {
          const refState = JSON.parse(refPlayer.state_json || '{}');
          refState.coins = (Number(refState.coins) || 0) + 150;
          await env.DB.prepare('UPDATE players SET coins = ?, state_json = ?, updated_at = ? WHERE telegram_id = ?')
            .bind(refState.coins, JSON.stringify(refState), now, referrerId)
            .run();
        }
        referralBonus = 100;
        state.coins = (Number(state.coins) || 0) + referralBonus;
      }

      await env.DB.prepare(
        `INSERT INTO players (telegram_id, name, username, level, xp, coins, state_json, referrer_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(telegram_id) DO UPDATE SET
           name = excluded.name,
           username = excluded.username,
           level = excluded.level,
           xp = excluded.xp,
           coins = excluded.coins,
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      ).bind(tgId, name, username, level, xp, coins, JSON.stringify(state), referrerId, now).run();

      return jsonResponse({ ok: true, referralBonus });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
