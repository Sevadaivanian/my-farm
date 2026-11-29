// Cloudflare Worker backend for TRADE EMPIRE (Server-Authoritative)
import {
  CONTRACT_TIERS,
  ENTERPRISES,
  INITIAL_SETTLEMENT,
  RECIPES,
  REGIONAL_PROJECT_CONFIG,
  RESOURCES,
  RESOURCE_ORDER,
  TASKS_CONFIG,
  TERRITORIES,
  TRADE_ROUTES,
  getMarketDemand,
  getWarehouseUpgradeCost,
  getXpForLevel,
} from '../../shared/trade_economy.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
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
  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const computed = toHex(await hmacSha256(secretKey, entries.join('\n')));
  if (computed !== hash) return null;
  const userRaw = params.get('user');
  if (!userRaw) return null;
  return { user: JSON.parse(userRaw), startParam: params.get('start_param') || '' };
}

async function checkRateLimit(db, playerId, now) {
  const row = await db.prepare('SELECT window_start, request_count FROM te_rate_limits WHERE player_id = ?')
    .bind(playerId).first().catch(() => null);
  if (!row || now - row.window_start >= 60000) {
    await db.prepare(
      `INSERT INTO te_rate_limits (player_id, window_start, request_count) VALUES (?, ?, 1)
       ON CONFLICT(player_id) DO UPDATE SET window_start = ?, request_count = 1`
    ).bind(playerId, now, now).run().catch(() => {});
    return true;
  }
  if (row.request_count >= 120) return false;
  await db.prepare('UPDATE te_rate_limits SET request_count = request_count + 1 WHERE player_id = ?')
    .bind(playerId).run().catch(() => {});
  return true;
}

async function isDuplicateRequest(db, playerId, requestId) {
  if (!requestId) return false;
  const row = await db.prepare('SELECT id FROM te_transactions WHERE player_id = ? AND request_id = ?')
    .bind(playerId, String(requestId)).first().catch(() => null);
  return Boolean(row);
}

function applyXp(player, xpGain) {
  let level = Math.max(1, Number(player.level) || 1);
  let xp = Math.max(0, Number(player.xp) || 0) + xpGain;
  let coins = Math.max(0, Number(player.coins) || 0);
  let gems = Math.max(0, Number(player.gems) || 0);
  let leveledUp = false;
  while (xp >= getXpForLevel(level)) {
    xp -= getXpForLevel(level);
    level += 1;
    coins += 150 * level;
    gems += 2;
    leveledUp = true;
  }
  return { level, xp, coins, gems, leveledUp };
}

function getInventoryWeight(inventory) {
  let w = 0;
  for (const [id, qty] of Object.entries(inventory)) {
    w += (RESOURCES[id]?.weight || 1) * (qty || 0);
  }
  return w;
}

const CONTRACT_CLIENTS = ['Северный торговец', 'Гильдия строителей', 'Городской порт', 'Купеческий дом', 'Столичная артель'];

function generateContractPayload(level, idx, now) {
  const tierIds = ['small', level >= 2 ? 'medium' : 'small', level >= 3 ? 'large' : 'small'];
  const tier = CONTRACT_TIERS[tierIds[idx % tierIds.length]];
  const available = RESOURCE_ORDER.filter((id) => RESOURCES[id].minLevel <= level);
  const first = available[(idx * 2 + Math.floor(Math.random() * available.length)) % available.length];
  const second = available[(available.indexOf(first) + 1) % available.length];

  const req = {};
  req[first] = tier.id === 'small' ? 3 : tier.id === 'medium' ? 4 : 5;
  if (second && second !== first && tier.id !== 'small') req[second] = 2;

  let baseVal = 0;
  for (const [k, q] of Object.entries(req)) baseVal += RESOURCES[k].basePrice * q;
  return {
    tier: tier.id,
    clientName: CONTRACT_CLIENTS[(idx + Math.floor(Math.random() * CONTRACT_CLIENTS.length)) % CONTRACT_CLIENTS.length],
    requirementsJson: JSON.stringify(req),
    rewardCoins: Math.round(baseVal * tier.mult),
    rewardXp: tier.xp,
    rewardGems: tier.gems,
    expiresAt: now + 6 * 3600 * 1000,
  };
}

async function ensureSettlement(db, verified, now) {
  const tgId = String(verified.user.id);
  const name = verified.user.first_name || verified.user.username || 'Предприниматель';
  const username = verified.user.username || '';

  let player = await db.prepare('SELECT * FROM te_players WHERE telegram_id = ?').bind(tgId).first();
  if (!player) {
    await db.prepare(
      `INSERT INTO te_players (telegram_id, name, username, level, xp, coins, gems, warehouse_capacity, transport_slots, created_at, updated_at)
       VALUES (?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?)`
    ).bind(
      tgId, name, username,
      INITIAL_SETTLEMENT.coins, INITIAL_SETTLEMENT.gems,
      INITIAL_SETTLEMENT.warehouseCapacity, INITIAL_SETTLEMENT.transportSlots,
      now, now
    ).run();

    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO te_enterprises (player_id, enterprise_id, level, unlocked) VALUES (?, 'sawmill', 1, 1)`).bind(tgId),
      db.prepare(`INSERT OR IGNORE INTO te_territories (player_id, zone_id, unlocked_at) VALUES (?, 'core', ?)`).bind(tgId, now),
      db.prepare(`INSERT OR IGNORE INTO te_inventory (player_id, item_id, quantity) VALUES (?, 'wood', 6), (?, 'grain', 2)`).bind(tgId, tgId),
      db.prepare(`INSERT OR IGNORE INTO te_stats (player_id, buildings_count) VALUES (?, 1)`).bind(tgId),
    ]);

    player = await db.prepare('SELECT * FROM te_players WHERE telegram_id = ?').bind(tgId).first();
  }

  await db.prepare(
    `INSERT OR IGNORE INTO te_regional_projects (id, title, description, target_amount, current_amount, reward_text, status, created_at)
     VALUES (?, ?, ?, ?, 0, ?, 'active', ?)`
  ).bind(
    REGIONAL_PROJECT_CONFIG.id, REGIONAL_PROJECT_CONFIG.title,
    REGIONAL_PROJECT_CONFIG.description, REGIONAL_PROJECT_CONFIG.targetAmount,
    REGIONAL_PROJECT_CONFIG.rewardText, now
  ).run().catch(() => {});

  const { results: activeContracts } = await db.prepare(
    `SELECT id FROM te_contracts WHERE player_id = ? AND status = 'active' AND expires_at > ?`
  ).bind(tgId, now).all().catch(() => ({ results: [] }));
  for (let i = (activeContracts || []).length; i < 3; i++) {
    const c = generateContractPayload(player.level, i, now);
    await db.prepare(
      `INSERT INTO te_contracts (player_id, tier, client_name, requirements_json, reward_coins, reward_xp, reward_gems, expires_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).bind(tgId, c.tier, c.clientName, c.requirementsJson, c.rewardCoins, c.rewardXp, c.rewardGems, c.expiresAt, now).run();
  }

  return player;
}

async function buildStateResponse(db, tgId, now) {
  const player = await db.prepare('SELECT * FROM te_players WHERE telegram_id = ?').bind(tgId).first();
  const { results: invRows } = await db.prepare('SELECT item_id, quantity FROM te_inventory WHERE player_id = ? AND quantity > 0')
    .bind(tgId).all();
  const { results: entRows } = await db.prepare('SELECT enterprise_id, level, unlocked FROM te_enterprises WHERE player_id = ?')
    .bind(tgId).all();
  const { results: prodRows } = await db.prepare(
    `SELECT id, enterprise_id, recipe_id, output_id, output_amount, started_at, completes_at, status
     FROM te_production_queue WHERE player_id = ? AND status = 'producing' ORDER BY id ASC`
  ).bind(tgId).all();
  const { results: terRows } = await db.prepare('SELECT zone_id, unlocked_at FROM te_territories WHERE player_id = ?')
    .bind(tgId).all();
  const { results: contractRows } = await db.prepare(
    `SELECT id, tier, client_name, requirements_json, reward_coins, reward_xp, reward_gems, expires_at
     FROM te_contracts WHERE player_id = ? AND status = 'active' ORDER BY id ASC`
  ).bind(tgId).all();
  const { results: routeRows } = await db.prepare(
    `SELECT id, route_id, item_id, amount, expected_coins, xp_reward, started_at, completes_at, status
     FROM te_trade_routes WHERE player_id = ? AND status = 'in_transit' ORDER BY id ASC`
  ).bind(tgId).all();

  const stats = (await db.prepare('SELECT * FROM te_stats WHERE player_id = ?').bind(tgId).first()) || {};
  const { results: claimedRows } = await db.prepare('SELECT task_id FROM te_tasks_claimed WHERE player_id = ?')
    .bind(tgId).all();
  const claimedSet = new Set((claimedRows || []).map((r) => r.task_id));

  const reg = await db.prepare('SELECT * FROM te_regional_projects WHERE id = ?').bind(REGIONAL_PROJECT_CONFIG.id).first();
  const myRegRow = await db.prepare(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM te_regional_contributions WHERE project_id = ? AND player_id = ?'
  ).bind(REGIONAL_PROJECT_CONFIG.id, tgId).first();

  const allianceRow = await db.prepare(
    `SELECT a.id, a.name, a.level, a.total_contrib, m.contribution
     FROM te_alliance_members m JOIN te_alliances a ON m.alliance_id = a.id
     WHERE m.player_id = ?`
  ).bind(tgId).first().catch(() => null);

  const inventory = {};
  for (const r of invRows || []) inventory[r.item_id] = r.quantity;

  const tasks = TASKS_CONFIG.map((t) => {
    const progress = Math.min(t.target, Number(stats[t.stat] || 0));
    const claimed = claimedSet.has(t.id);
    const status = claimed ? 'claimed' : progress >= t.target ? 'completed' : 'in_progress';
    return { ...t, progress, status };
  });

  return {
    serverTime: now,
    market: getMarketDemand(now),
    player: {
      id: player.telegram_id,
      name: player.name,
      username: player.username,
      level: player.level,
      xp: player.xp,
      coins: player.coins,
      gems: player.gems,
      warehouseCapacity: player.warehouse_capacity,
      warehouseUsed: getInventoryWeight(inventory),
      transportSlots: player.transport_slots,
      totalTurnover: player.total_turnover,
      contractsDone: player.contracts_done,
      title: player.title,
    },
    inventory,
    enterprises: entRows || [],
    productionQueue: (prodRows || []).map((j) => ({ ...j, ready: now >= j.completes_at })),
    territories: (terRows || []).map((t) => t.zone_id),
    contracts: (contractRows || []).map((c) => ({ ...c, requirements: JSON.parse(c.requirements_json || '{}') })),
    tradeRoutes: (routeRows || []).map((r) => ({ ...r, ready: now >= r.completes_at })),
    tasks,
    regionalProject: {
      ...(reg || REGIONAL_PROJECT_CONFIG),
      targetAmount: reg?.target_amount || REGIONAL_PROJECT_CONFIG.targetAmount,
      currentAmount: reg?.current_amount || 0,
      myContribution: Number(myRegRow?.total || 0),
    },
    alliance: allianceRow || null,
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(request.url);
    const now = Date.now();

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'trade-empire-api', serverTime: now });
    }

    if (url.pathname === '/api/config' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        initial: INITIAL_SETTLEMENT,
        resources: RESOURCES,
        resourceOrder: RESOURCE_ORDER,
        enterprises: ENTERPRISES,
        recipes: RECIPES,
        territories: TERRITORIES,
        tradeRoutes: TRADE_ROUTES,
        contractTiers: CONTRACT_TIERS,
        tasks: TASKS_CONFIG,
        regionalProject: REGIONAL_PROJECT_CONFIG,
        market: getMarketDemand(now),
      });
    }

    if (!env.DB) return jsonResponse({ ok: false, error: 'DB not configured' }, 500);

    // Public 5 Leaderboards
    if (url.pathname === '/api/leaderboards' && request.method === 'GET') {
      const type = url.searchParams.get('type') || 'capital';
      let sql = 'SELECT telegram_id, name, level, coins, total_turnover, contracts_done, coins AS metric FROM te_players ORDER BY coins DESC LIMIT 20';
      if (type === 'level') {
        sql = 'SELECT telegram_id, name, level, coins, total_turnover, contracts_done, level AS metric FROM te_players ORDER BY level DESC, xp DESC LIMIT 20';
      } else if (type === 'turnover') {
        sql = 'SELECT telegram_id, name, level, coins, total_turnover, contracts_done, total_turnover AS metric FROM te_players ORDER BY total_turnover DESC LIMIT 20';
      } else if (type === 'contracts') {
        sql = 'SELECT telegram_id, name, level, coins, total_turnover, contracts_done, contracts_done AS metric FROM te_players ORDER BY contracts_done DESC LIMIT 20';
      } else if (type === 'alliance') {
        const { results } = await env.DB.prepare(
          'SELECT id AS telegram_id, name, level, total_contrib AS metric FROM te_alliances ORDER BY total_contrib DESC LIMIT 20'
        ).all().catch(() => ({ results: [] }));
        return jsonResponse({ ok: true, type, players: results || [] });
      }
      const { results } = await env.DB.prepare(sql).all().catch(() => ({ results: [] }));
      return jsonResponse({ ok: true, type, players: results || [] });
    }

    // Authenticated Telegram Mini App routes
    const initData = request.headers.get('X-Telegram-Init-Data') || '';
    const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
    if (!verified) return jsonResponse({ ok: false, error: 'Unauthorized: invalid Telegram initData' }, 401);

    const tgId = String(verified.user.id);
    if (!(await checkRateLimit(env.DB, tgId, now))) {
      return jsonResponse({ ok: false, error: 'Too many requests' }, 429);
    }

    if (url.pathname === '/api/state' && request.method === 'GET') {
      await ensureSettlement(env.DB, verified, now);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const requestId = body.requestId ? String(body.requestId) : null;
    if (requestId && (await isDuplicateRequest(env.DB, tgId, requestId))) {
      return jsonResponse({ ok: true, duplicate: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Build Enterprise
    if (url.pathname === '/api/enterprise/build' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const cfg = ENTERPRISES[body.enterpriseId];
      if (!cfg) return jsonResponse({ ok: false, error: 'Неизвестное предприятие' }, 400);
      if (player.level < cfg.minLevel) return jsonResponse({ ok: false, error: `Нужен ${cfg.minLevel} уровень` }, 400);

      const ter = await env.DB.prepare('SELECT 1 FROM te_territories WHERE player_id = ? AND zone_id = ?')
        .bind(tgId, cfg.zone).first();
      if (!ter) return jsonResponse({ ok: false, error: 'Сначала откройте нужную территорию' }, 400);

      const exists = await env.DB.prepare('SELECT 1 FROM te_enterprises WHERE player_id = ? AND enterprise_id = ?')
        .bind(tgId, cfg.id).first();
      if (exists) return jsonResponse({ ok: false, error: 'Уже построено' }, 400);
      if (player.coins < cfg.buildCost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const stmts = [];
      for (const [matId, qty] of Object.entries(cfg.buildMaterials || {})) {
        const inv = await env.DB.prepare('SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = ?')
          .bind(tgId, matId).first();
        if ((inv?.quantity || 0) < qty) return jsonResponse({ ok: false, error: `Не хватает материала: ${RESOURCES[matId]?.name || matId}` }, 400);
        stmts.push(env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(qty, tgId, matId));
      }

      const prog = applyXp({ ...player, coins: player.coins - cfg.buildCost }, 25);
      stmts.push(
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, now, tgId),
        env.DB.prepare('INSERT INTO te_enterprises (player_id, enterprise_id, level, unlocked) VALUES (?, ?, 1, 1)')
          .bind(tgId, cfg.id),
        env.DB.prepare('UPDATE te_stats SET buildings_count = buildings_count + 1 WHERE player_id = ?').bind(tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'build_enterprise', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cfg.buildCost, prog.coins, JSON.stringify({ enterpriseId: cfg.id }), requestId, now)
      );
      await env.DB.batch(stmts);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Upgrade Enterprise
    if (url.pathname === '/api/enterprise/upgrade' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const cfg = ENTERPRISES[body.enterpriseId];
      if (!cfg) return jsonResponse({ ok: false, error: 'Неизвестное предприятие' }, 400);
      const ent = await env.DB.prepare('SELECT level FROM te_enterprises WHERE player_id = ? AND enterprise_id = ?')
        .bind(tgId, cfg.id).first();
      if (!ent) return jsonResponse({ ok: false, error: 'Предприятие не построено' }, 400);
      if (ent.level >= cfg.maxLevel) return jsonResponse({ ok: false, error: 'Максимальный уровень' }, 400);

      const cost = cfg.upgradeBaseCoins * ent.level;
      if (player.coins < cost) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);
      const newCoins = player.coins - cost;

      await env.DB.batch([
        env.DB.prepare('UPDATE te_players SET coins = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, now, tgId),
        env.DB.prepare('UPDATE te_enterprises SET level = level + 1 WHERE player_id = ? AND enterprise_id = ?').bind(tgId, cfg.id),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'upgrade_enterprise', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost, newCoins, JSON.stringify({ enterpriseId: cfg.id }), requestId, now),
      ]);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Start Production
    if (url.pathname === '/api/production/start' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const recipe = RECIPES.find((r) => r.id === body.recipeId);
      if (!recipe) return jsonResponse({ ok: false, error: 'Рецепт не найден' }, 400);
      if (player.level < recipe.minLevel) return jsonResponse({ ok: false, error: `Нужен ${recipe.minLevel} уровень` }, 400);

      const ent = await env.DB.prepare('SELECT level FROM te_enterprises WHERE player_id = ? AND enterprise_id = ?')
        .bind(tgId, recipe.enterpriseId).first();
      if (!ent) return jsonResponse({ ok: false, error: 'Предприятие не построено' }, 400);

      const qRow = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM te_production_queue WHERE player_id = ? AND enterprise_id = ? AND status = 'producing'`
      ).bind(tgId, recipe.enterpriseId).first();
      if (Number(qRow?.cnt || 0) >= ent.level) {
        return jsonResponse({ ok: false, error: 'Очередь предприятия заполнена! Улучшите здание.' }, 400);
      }

      const { results: invRows } = await env.DB.prepare('SELECT item_id, quantity FROM te_inventory WHERE player_id = ?').bind(tgId).all();
      const invMap = Object.fromEntries((invRows || []).map((r) => [r.item_id, r.quantity]));

      const stmts = [];
      let inputWeight = 0;
      for (const [inId, qty] of Object.entries(recipe.inputs)) {
        if ((invMap[inId] || 0) < qty) return jsonResponse({ ok: false, error: `Не хватает: ${RESOURCES[inId]?.name || inId}` }, 400);
        inputWeight += (RESOURCES[inId]?.weight || 1) * qty;
        stmts.push(env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(qty, tgId, inId));
      }

      const currentWeight = getInventoryWeight(invMap);
      const outputWeight = (RESOURCES[recipe.outputId]?.weight || 1) * recipe.outputAmount;
      if (currentWeight - inputWeight + outputWeight > player.warehouse_capacity) {
        return jsonResponse({ ok: false, error: 'Недостаточно места на складе! Расширьте склад или продайте товары.' }, 400);
      }

      const speedFactor = Math.max(0.55, 1 - (ent.level - 1) * 0.1);
      const completesAt = now + Math.round(recipe.durationSec * 1000 * speedFactor);
      stmts.push(
        env.DB.prepare(
          `INSERT INTO te_production_queue (player_id, enterprise_id, recipe_id, output_id, output_amount, started_at, completes_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'producing')`
        ).bind(tgId, recipe.enterpriseId, recipe.id, recipe.outputId, recipe.outputAmount, now, completesAt),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'start_production', 'none', 0, ?, ?, ?, ?)`
        ).bind(tgId, player.coins, JSON.stringify({ recipeId: recipe.id }), requestId, now)
      );
      await env.DB.batch(stmts);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Collect Production
    if (url.pathname === '/api/production/collect' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const job = await env.DB.prepare(
        `SELECT * FROM te_production_queue WHERE id = ? AND player_id = ? AND status = 'producing' AND completes_at <= ?`
      ).bind(Number(body.jobId), tgId, now).first();
      if (!job) return jsonResponse({ ok: false, error: 'Продукция ещё не готова' }, 400);

      const { results: invRows } = await env.DB.prepare('SELECT item_id, quantity FROM te_inventory WHERE player_id = ?').bind(tgId).all();
      const invMap = Object.fromEntries((invRows || []).map((r) => [r.item_id, r.quantity]));
      const addWeight = (RESOURCES[job.output_id]?.weight || 1) * job.output_amount;
      if (getInventoryWeight(invMap) + addWeight > player.warehouse_capacity) {
        return jsonResponse({ ok: false, error: 'Склад переполнен!' }, 400);
      }

      const recipe = RECIPES.find((r) => r.id === job.recipe_id);
      const prog = applyXp(player, recipe?.xp || 5);
      const stmts = [
        env.DB.prepare(`UPDATE te_production_queue SET status = 'collected' WHERE id = ? AND player_id = ?`).bind(job.id, tgId),
        env.DB.prepare(
          `INSERT INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)
           ON CONFLICT(player_id, item_id) DO UPDATE SET quantity = quantity + ?`
        ).bind(tgId, job.output_id, job.output_amount, job.output_amount),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, now, tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'collect_production', 'xp', ?, ?, ?, ?, ?)`
        ).bind(tgId, recipe?.xp || 5, prog.coins, JSON.stringify({ jobId: job.id, outputId: job.output_id }), requestId, now),
      ];
      if (job.output_id === 'planks') {
        stmts.push(env.DB.prepare('UPDATE te_stats SET planks_produced = planks_produced + ? WHERE player_id = ?').bind(job.output_amount, tgId));
      }
      await env.DB.batch(stmts);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Upgrade Warehouse
    if (url.pathname === '/api/warehouse/upgrade' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const cost = getWarehouseUpgradeCost(player.warehouse_capacity);
      if (player.coins < cost.coins) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);
      const plRow = await env.DB.prepare(`SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = 'planks'`).bind(tgId).first();
      const stRow = await env.DB.prepare(`SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = 'stone'`).bind(tgId).first();
      if ((plRow?.quantity || 0) < cost.planks || (stRow?.quantity || 0) < cost.stone) {
        return jsonResponse({ ok: false, error: `Нужно ${cost.planks} досок и ${cost.stone} камня` }, 400);
      }

      const newCoins = player.coins - cost.coins;
      const newCap = player.warehouse_capacity + 25;
      await env.DB.batch([
        env.DB.prepare('UPDATE te_players SET coins = ?, warehouse_capacity = ?, updated_at = ? WHERE telegram_id = ?').bind(newCoins, newCap, now, tgId),
        env.DB.prepare(`UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = 'planks'`).bind(cost.planks, tgId),
        env.DB.prepare(`UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = 'stone'`).bind(cost.stone, tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'upgrade_warehouse', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -cost.coins, newCoins, JSON.stringify({ capacity: newCap }), requestId, now),
      ]);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Market Sell
    if (url.pathname === '/api/market/sell' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const itemId = String(body.itemId || '');
      const resCfg = RESOURCES[itemId];
      if (!resCfg) return jsonResponse({ ok: false, error: 'Неизвестный товар' }, 400);
      const row = await env.DB.prepare('SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = ?').bind(tgId, itemId).first();
      const owned = row?.quantity || 0;
      const qty = Math.min(owned, Math.max(1, Math.floor(Number(body.amount) || 1)));
      if (owned <= 0) return jsonResponse({ ok: false, error: 'Нет товара на складе' }, 400);

      const { demand } = getMarketDemand(now);
      const unitPrice = Math.round(resCfg.basePrice * (demand[itemId]?.mult || 1));
      const earned = unitPrice * qty;
      const xpGain = Math.max(1, Math.floor(qty / 2));
      const prog = applyXp({ ...player, coins: player.coins + earned }, xpGain);

      await env.DB.batch([
        env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(qty, tgId, itemId),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, total_turnover = total_turnover + ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, earned, now, tgId),
        env.DB.prepare('UPDATE te_stats SET goods_sold = goods_sold + ? WHERE player_id = ?').bind(qty, tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'sell_goods', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, earned, prog.coins, JSON.stringify({ itemId, qty }), requestId, now),
      ]);
      return jsonResponse({ ok: true, earned, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Complete Contract
    if (url.pathname === '/api/contracts/complete' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const contract = await env.DB.prepare(
        `SELECT * FROM te_contracts WHERE id = ? AND player_id = ? AND status = 'active' AND expires_at > ?`
      ).bind(Number(body.contractId), tgId, now).first();
      if (!contract) return jsonResponse({ ok: false, error: 'Контракт не найден или истёк' }, 400);

      const reqs = JSON.parse(contract.requirements_json || '{}');
      const stmts = [];
      for (const [id, qty] of Object.entries(reqs)) {
        const inv = await env.DB.prepare('SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = ?').bind(tgId, id).first();
        if ((inv?.quantity || 0) < qty) return jsonResponse({ ok: false, error: `Не хватает: ${RESOURCES[id]?.name || id}` }, 400);
        stmts.push(env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(qty, tgId, id));
      }

      const prog = applyXp({ ...player, coins: player.coins + contract.reward_coins, gems: player.gems + (contract.reward_gems || 0) }, contract.reward_xp);
      stmts.push(
        env.DB.prepare(`UPDATE te_contracts SET status = 'completed' WHERE id = ? AND player_id = ?`).bind(contract.id, tgId),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, total_turnover = total_turnover + ?, contracts_done = contracts_done + 1, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, contract.reward_coins, now, tgId),
        env.DB.prepare('UPDATE te_stats SET contracts_done = contracts_done + 1 WHERE player_id = ?').bind(tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'complete_contract', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, contract.reward_coins, prog.coins, JSON.stringify({ contractId: contract.id }), requestId, now)
      );
      await env.DB.batch(stmts);
      await ensureSettlement(env.DB, verified, now);
      return jsonResponse({ ok: true, rewardCoins: contract.reward_coins, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Launch Trade Route
    if (url.pathname === '/api/trade/launch' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const route = TRADE_ROUTES.find((r) => r.id === body.routeId);
      const item = RESOURCES[body.itemId];
      const amount = Math.max(1, Math.min(20, Math.floor(Number(body.amount) || 1)));
      if (!route || !item) return jsonResponse({ ok: false, error: 'Некорректный маршрут или товар' }, 400);
      if (player.level < route.minLevel) return jsonResponse({ ok: false, error: `Нужен ${route.minLevel} уровень` }, 400);

      const activeRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM te_trade_routes WHERE player_id = ? AND status = 'in_transit'`)
        .bind(tgId).first();
      if (Number(activeRow?.cnt || 0) >= player.transport_slots) {
        return jsonResponse({ ok: false, error: 'Все торговые маршруты заняты!' }, 400);
      }

      const inv = await env.DB.prepare('SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = ?').bind(tgId, item.id).first();
      if ((inv?.quantity || 0) < amount) return jsonResponse({ ok: false, error: 'Недостаточно товара на складе' }, 400);

      const expectedCoins = Math.round(item.basePrice * amount * route.profitMult);
      const completesAt = now + route.durationSec * 1000;
      await env.DB.batch([
        env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(amount, tgId, item.id),
        env.DB.prepare(
          `INSERT INTO te_trade_routes (player_id, route_id, item_id, amount, expected_coins, xp_reward, started_at, completes_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_transit')`
        ).bind(tgId, route.id, item.id, amount, expectedCoins, route.xp, now, completesAt),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'launch_trade', 'none', 0, ?, ?, ?, ?)`
        ).bind(tgId, player.coins, JSON.stringify({ routeId: route.id, itemId: item.id, amount }), requestId, now),
      ]);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Collect Trade Route
    if (url.pathname === '/api/trade/collect' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const tr = await env.DB.prepare(
        `SELECT * FROM te_trade_routes WHERE id = ? AND player_id = ? AND status = 'in_transit' AND completes_at <= ?`
      ).bind(Number(body.tradeId), tgId, now).first();
      if (!tr) return jsonResponse({ ok: false, error: 'Караван ещё в пути' }, 400);

      const prog = applyXp({ ...player, coins: player.coins + tr.expected_coins }, tr.xp_reward);
      await env.DB.batch([
        env.DB.prepare(`UPDATE te_trade_routes SET status = 'collected' WHERE id = ? AND player_id = ?`).bind(tr.id, tgId),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, total_turnover = total_turnover + ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, tr.expected_coins, now, tgId),
        env.DB.prepare('UPDATE te_stats SET routes_done = routes_done + 1 WHERE player_id = ?').bind(tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'collect_trade', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, tr.expected_coins, prog.coins, JSON.stringify({ tradeId: tr.id }), requestId, now),
      ]);
      return jsonResponse({ ok: true, earned: tr.expected_coins, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Expand Territory
    if (url.pathname === '/api/territory/expand' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const zone = TERRITORIES.find((z) => z.id === body.zoneId);
      if (!zone) return jsonResponse({ ok: false, error: 'Территория не найдена' }, 400);
      if (player.level < zone.minLevel) return jsonResponse({ ok: false, error: `Нужен ${zone.minLevel} уровень` }, 400);
      const exists = await env.DB.prepare('SELECT 1 FROM te_territories WHERE player_id = ? AND zone_id = ?').bind(tgId, zone.id).first();
      if (exists) return jsonResponse({ ok: false, error: 'Уже открыто' }, 400);
      if (player.coins < zone.costCoins) return jsonResponse({ ok: false, error: 'Недостаточно монет' }, 400);

      const newCoins = player.coins - zone.costCoins;
      const extraSlot = zone.id === 'deep_harbor' ? 1 : 0;
      await env.DB.batch([
        env.DB.prepare('UPDATE te_players SET coins = ?, transport_slots = transport_slots + ?, updated_at = ? WHERE telegram_id = ?')
          .bind(newCoins, extraSlot, now, tgId),
        env.DB.prepare('INSERT INTO te_territories (player_id, zone_id, unlocked_at) VALUES (?, ?, ?)').bind(tgId, zone.id, now),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'expand_land', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, -zone.costCoins, newCoins, JSON.stringify({ zoneId: zone.id }), requestId, now),
      ]);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Claim Task Reward
    if (url.pathname === '/api/tasks/claim' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const task = TASKS_CONFIG.find((t) => t.id === body.taskId);
      if (!task) return jsonResponse({ ok: false, error: 'Задание не найдено' }, 404);
      const claimed = await env.DB.prepare('SELECT 1 FROM te_tasks_claimed WHERE player_id = ? AND task_id = ?').bind(tgId, task.id).first();
      if (claimed) return jsonResponse({ ok: false, error: 'Награда уже получена' }, 400);
      const stats = await env.DB.prepare('SELECT * FROM te_stats WHERE player_id = ?').bind(tgId).first();
      if (Number(stats?.[task.stat] || 0) < task.target) return jsonResponse({ ok: false, error: 'Задание не выполнено' }, 400);

      const prog = applyXp({ ...player, coins: player.coins + task.rewardCoins }, task.rewardXp);
      await env.DB.batch([
        env.DB.prepare('INSERT INTO te_tasks_claimed (player_id, task_id, claimed_at) VALUES (?, ?, ?)').bind(tgId, task.id, now),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, now, tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'claim_reward', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, task.rewardCoins, prog.coins, JSON.stringify({ taskId: task.id }), requestId, now),
      ]);
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Regional Project Contribute
    if (url.pathname === '/api/regional/contribute' && request.method === 'POST') {
      const player = await ensureSettlement(env.DB, verified, now);
      const item = RESOURCES[body.itemId];
      const amount = Math.max(1, Math.min(100, Math.floor(Number(body.amount) || 1)));
      if (!item) return jsonResponse({ ok: false, error: 'Неизвестный товар' }, 400);
      const inv = await env.DB.prepare('SELECT quantity FROM te_inventory WHERE player_id = ? AND item_id = ?').bind(tgId, item.id).first();
      if ((inv?.quantity || 0) < amount) return jsonResponse({ ok: false, error: 'Недостаточно товара' }, 400);

      const coinReward = Math.round(item.basePrice * amount * 1.25);
      const prog = applyXp({ ...player, coins: player.coins + coinReward }, amount * 2);
      await env.DB.batch([
        env.DB.prepare('UPDATE te_inventory SET quantity = quantity - ? WHERE player_id = ? AND item_id = ?').bind(amount, tgId, item.id),
        env.DB.prepare('UPDATE te_players SET level = ?, xp = ?, coins = ?, gems = ?, total_turnover = total_turnover + ?, updated_at = ? WHERE telegram_id = ?')
          .bind(prog.level, prog.xp, prog.coins, prog.gems, coinReward, now, tgId),
        env.DB.prepare('UPDATE te_regional_projects SET current_amount = current_amount + ? WHERE id = ?').bind(amount, REGIONAL_PROJECT_CONFIG.id),
        env.DB.prepare('INSERT INTO te_regional_contributions (project_id, player_id, amount, created_at) VALUES (?, ?, ?, ?)')
          .bind(REGIONAL_PROJECT_CONFIG.id, tgId, amount, now),
        env.DB.prepare('UPDATE te_stats SET regional_contributed = regional_contributed + ? WHERE player_id = ?').bind(amount, tgId),
        env.DB.prepare('UPDATE te_alliance_members SET contribution = contribution + ? WHERE player_id = ?').bind(amount, tgId),
        env.DB.prepare(
          `INSERT INTO te_transactions (player_id, action_type, currency, amount, balance_after, meta_json, request_id, created_at)
           VALUES (?, 'regional_contribute', 'coins', ?, ?, ?, ?, ?)`
        ).bind(tgId, coinReward, prog.coins, JSON.stringify({ itemId: item.id, amount }), requestId, now),
      ]);
      return jsonResponse({ ok: true, coinReward, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    // Alliances
    if (url.pathname === '/api/alliance/list' && request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, name, level, total_contrib FROM te_alliances ORDER BY total_contrib DESC LIMIT 20').all();
      return jsonResponse({ ok: true, alliances: results || [] });
    }

    if (url.pathname === '/api/alliance/create' && request.method === 'POST') {
      await ensureSettlement(env.DB, verified, now);
      const aName = String(body.name || '').trim().slice(0, 28);
      if (aName.length < 3) return jsonResponse({ ok: false, error: 'Название минимум 3 символа' }, 400);
      const res = await env.DB.prepare('INSERT INTO te_alliances (name, owner_id, level, total_contrib, created_at) VALUES (?, ?, 1, 0, ?)')
        .bind(aName, tgId, now).run().catch(() => null);
      if (!res) return jsonResponse({ ok: false, error: 'Такой союз уже существует' }, 400);
      const aId = res.meta?.last_row_id;
      await env.DB.prepare(
        `INSERT INTO te_alliance_members (alliance_id, player_id, contribution, joined_at) VALUES (?, ?, 0, ?)
         ON CONFLICT(player_id) DO UPDATE SET alliance_id = ?`
      ).bind(aId, tgId, now, aId).run();
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    if (url.pathname === '/api/alliance/join' && request.method === 'POST') {
      await ensureSettlement(env.DB, verified, now);
      const aId = Number(body.allianceId);
      const exists = await env.DB.prepare('SELECT id FROM te_alliances WHERE id = ?').bind(aId).first();
      if (!exists) return jsonResponse({ ok: false, error: 'Союз не найден' }, 404);
      await env.DB.prepare(
        `INSERT INTO te_alliance_members (alliance_id, player_id, contribution, joined_at) VALUES (?, ?, 0, ?)
         ON CONFLICT(player_id) DO UPDATE SET alliance_id = ?`
      ).bind(aId, tgId, now, aId).run();
      return jsonResponse({ ok: true, ...(await buildStateResponse(env.DB, tgId, now)) });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
