import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import worker from '../worker/src/index.js';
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
} from '../shared/trade_economy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOT_TOKEN = '123456:TEST_BOT_TOKEN_TRADE_EMPIRE';

// --- D1 Adapter over node:sqlite ---
class D1Statement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new D1Statement(this.db, this.sql, params);
  }
  async first() {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params);
    return row ?? null;
  }
  async all() {
    const stmt = this.db.prepare(this.sql);
    const results = stmt.all(...this.params);
    return { results, success: true };
  }
  async run() {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return { success: true, meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid || 0) } };
  }
}

class D1Mock {
  constructor(migrationSql) {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(migrationSql);
  }
  prepare(sql) {
    return new D1Statement(this.db, sql);
  }
  async batch(statements) {
    this.db.exec('BEGIN');
    try {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      this.db.exec('COMMIT');
      return results;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}

async function signInitData(userObj, botToken = BOT_TOKEN, startParam = '') {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(userObj));
  if (startParam) params.set('start_param', startParam);

  const entries = [];
  for (const [k, v] of params.entries()) {
    entries.push(`${k}=${v}`);
  }
  entries.sort();

  const enc = new TextEncoder();
  const webAppKey = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const secretBytes = await crypto.subtle.sign('HMAC', webAppKey, enc.encode(botToken));
  const secretKey = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBytes = await crypto.subtle.sign('HMAC', secretKey, enc.encode(entries.join('\n')));
  const hash = Array.from(new Uint8Array(sigBytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
  params.set('hash', hash);
  return params.toString();
}

async function callApi(env, method, apiPath, { initData = '', body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (initData) headers['X-Telegram-Init-Data'] = initData;
  const req = new Request(`https://trade-empire.test${apiPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(req, env);
  const data = await res.json();
  return { status: res.status, data };
}

// --- 1. Economy Audit ---
test('Economy config integrity and balance invariants', () => {
  assert.equal(RESOURCE_ORDER.length, 11);
  for (const id of RESOURCE_ORDER) {
    const res = RESOURCES[id];
    assert.ok(res, `Resource ${id} exists`);
    assert.ok(res.basePrice > 0, `${id} basePrice > 0`);
    assert.ok(res.weight > 0, `${id} weight > 0`);
  }

  assert.equal(Object.keys(ENTERPRISES).length, 8);
  for (const [id, ent] of Object.entries(ENTERPRISES)) {
    assert.ok(ent.buildCost >= 0, `${id} buildCost >= 0`);
    assert.ok(ent.upgradeBaseCoins > 0, `${id} upgradeBaseCoins > 0`);
    assert.ok(ent.maxLevel >= 1, `${id} maxLevel >= 1`);
  }

  for (const rec of RECIPES) {
    assert.ok(ENTERPRISES[rec.enterpriseId], `Recipe ${rec.id} enterprise exists`);
    assert.ok(rec.durationSec > 0, `Recipe ${rec.id} durationSec > 0`);
    assert.ok(rec.xp > 0, `Recipe ${rec.id} xp > 0`);
    assert.ok(RESOURCES[rec.outputId], `Output ${rec.outputId} exists`);
    assert.ok(rec.outputAmount > 0, `Output qty > 0`);
    const outputValue = RESOURCES[rec.outputId].basePrice * rec.outputAmount;
    let inputValue = 0;
    for (const [inId, qty] of Object.entries(rec.inputs)) {
      assert.ok(RESOURCES[inId], `Input ${inId} exists`);
      assert.ok(qty > 0, `Input qty > 0`);
      inputValue += RESOURCES[inId].basePrice * qty;
    }
    assert.ok(outputValue > inputValue, `Recipe ${rec.id} creates positive value (${outputValue} > ${inputValue})`);
  }

  assert.equal(TERRITORIES.length, 4);
  assert.equal(TRADE_ROUTES.length, 4);
  assert.equal(Object.keys(CONTRACT_TIERS).length, 4);
  assert.ok(TASKS_CONFIG.length >= 5);
  assert.ok(REGIONAL_PROJECT_CONFIG.targetAmount > 0);
  assert.ok(getXpForLevel(1) > 0);
  assert.ok(getWarehouseUpgradeCost(INITIAL_SETTLEMENT.warehouseCapacity).coins > 0);
  const marketInfo = getMarketDemand(Date.now());
  assert.equal(Object.keys(marketInfo.demand).length, 11);
});

// --- 2. DOM ID consistency ---
test('DOM IDs referenced in js/main.js exist in index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const idsInMain = new Set();
  for (const m of mainJs.matchAll(/getElementById\(['"]([a-zA-Z0-9_-]+)['"]\)/g)) {
    idsInMain.add(m[1]);
  }
  assert.ok(idsInMain.size > 0, 'Found getElementById calls in main.js');
  for (const id of idsInMain) {
    assert.ok(
      html.includes(`id="${id}"`) || html.includes(`id='${id}'`),
      `Element #${id} referenced in js/main.js must exist in index.html`,
    );
  }
});

// --- 3. Full Server-Authoritative Integration Tests ---
test('Worker API full gameplay lifecycle, security, and edge cases', async () => {
  const migrationSql = fs.readFileSync(path.join(ROOT, 'worker/migrations/0009_trade_empire.sql'), 'utf8');
  const d1 = new D1Mock(migrationSql);
  const env = { DB: d1, BOT_TOKEN };

  const user = { id: 9001001, username: 'empire_founder', first_name: 'Sevada' };
  const initData = await signInitData(user);

  // Health & Config
  const health = await callApi(env, 'GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const cfg = await callApi(env, 'GET', '/api/config');
  assert.equal(cfg.status, 200);
  assert.ok(cfg.data.resources.wood);

  // Security: unauthorized & forged initData
  const unauth = await callApi(env, 'GET', '/api/state');
  assert.equal(unauth.status, 401);

  const forged = await callApi(env, 'GET', '/api/state', { initData: initData.replace(/hash=[a-f0-9]+/, 'hash=deadbeef') });
  assert.equal(forged.status, 401);

  // Auto-registration & initial state
  const stateRes = await callApi(env, 'GET', '/api/state', { initData });
  assert.equal(stateRes.status, 200);
  assert.equal(stateRes.data.player.coins, INITIAL_SETTLEMENT.coins);
  assert.equal(stateRes.data.player.warehouseCapacity, INITIAL_SETTLEMENT.warehouseCapacity);
  assert.equal(stateRes.data.enterprises.length, 1);
  assert.equal(stateRes.data.enterprises[0].enterprise_id, 'sawmill');
  assert.equal(stateRes.data.inventory.wood, 6);
  assert.equal(stateRes.data.contracts.length, 3);

  // Negative balance protection (workshop requires level 3 & 1400 coins)
  const failBuild = await callApi(env, 'POST', '/api/enterprise/build', {
    initData,
    body: { enterpriseId: 'workshop', requestId: 'req-fail-build' },
  });
  assert.equal(failBuild.status, 400);

  // Build mill (buildCost 260, buildMaterials { wood: 4 })
  const buildMill = await callApi(env, 'POST', '/api/enterprise/build', {
    initData,
    body: { enterpriseId: 'mill', requestId: 'req-build-mill' },
  });
  assert.equal(buildMill.status, 200);
  assert.equal(buildMill.data.player.coins, INITIAL_SETTLEMENT.coins - ENTERPRISES.mill.buildCost);
  assert.ok(buildMill.data.enterprises.some((e) => e.enterprise_id === 'mill' && e.level === 1));

  // Upgrade sawmill
  const upSaw = await callApi(env, 'POST', '/api/enterprise/upgrade', {
    initData,
    body: { enterpriseId: 'sawmill', requestId: 'req-up-saw' },
  });
  assert.equal(upSaw.status, 200);
  assert.equal(upSaw.data.enterprises.find((e) => e.enterprise_id === 'sawmill').level, 2);

  // Start production (extract_wood) & early collect rejection
  const startProd = await callApi(env, 'POST', '/api/production/start', {
    initData,
    body: { recipeId: 'extract_wood', requestId: 'req-prod-1' },
  });
  assert.equal(startProd.status, 200);
  assert.equal(startProd.data.productionQueue.length, 1);
  const jobId = startProd.data.productionQueue[0].id;

  const earlyCollect = await callApi(env, 'POST', '/api/production/collect', {
    initData,
    body: { jobId, requestId: 'req-collect-early' },
  });
  assert.equal(earlyCollect.status, 400);

  // Simulate offline completion by backdating completes_at in SQLite
  d1.db.prepare('UPDATE te_production_queue SET completes_at = ? WHERE id = ?').run(Date.now() - 1000, jobId);

  const collectOk = await callApi(env, 'POST', '/api/production/collect', {
    initData,
    body: { jobId, requestId: 'req-collect-ok' },
  });
  assert.equal(collectOk.status, 200);
  assert.equal(collectOk.data.productionQueue.length, 0);
  assert.ok(collectOk.data.inventory.wood > 2);

  // Warehouse overflow guard:
  // 1) Start production while warehouse has space, then fill warehouse to 48/50 before collect
  const startOverflow = await callApi(env, 'POST', '/api/production/start', {
    initData,
    body: { recipeId: 'extract_wood', requestId: 'req-prod-ovf' },
  });
  assert.equal(startOverflow.status, 200);
  const ovfJobId = startOverflow.data.productionQueue[0].id;
  d1.db.prepare('UPDATE te_production_queue SET completes_at = ? WHERE id = ?').run(Date.now() - 1000, ovfJobId);
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'wood', 48);

  // Starting another job when full should also be rejected (400)
  const startWhenFull = await callApi(env, 'POST', '/api/production/start', {
    initData,
    body: { recipeId: 'extract_wood', requestId: 'req-prod-full' },
  });
  assert.equal(startWhenFull.status, 400);

  const collectOverflow = await callApi(env, 'POST', '/api/production/collect', {
    initData,
    body: { jobId: ovfJobId, requestId: 'req-collect-ovf' },
  });
  assert.equal(collectOverflow.status, 400);

  // Upgrade warehouse (needs coins + planks + stone) & retry collect
  d1.db.prepare('UPDATE te_players SET coins = 2000 WHERE telegram_id = ?').run(String(user.id));
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'planks', 5);
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'stone', 5);
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'wood', 15);
  const upWh = await callApi(env, 'POST', '/api/warehouse/upgrade', {
    initData,
    body: { requestId: 'req-up-wh' },
  });
  assert.equal(upWh.status, 200);
  assert.ok(upWh.data.player.warehouseCapacity > INITIAL_SETTLEMENT.warehouseCapacity);

  const collectAfterWh = await callApi(env, 'POST', '/api/production/collect', {
    initData,
    body: { jobId: ovfJobId, requestId: 'req-collect-after-wh' },
  });
  assert.equal(collectAfterWh.status, 200);

  // Sell goods + idempotency check
  const coinsBeforeSell = collectAfterWh.data.player.coins;
  const sell1 = await callApi(env, 'POST', '/api/market/sell', {
    initData,
    body: { itemId: 'wood', amount: 10, requestId: 'req-sell-1' },
  });
  assert.equal(sell1.status, 200);
  assert.ok(sell1.data.player.coins > coinsBeforeSell);

  // Repeat with same requestId -> should not double-sell
  const sellDup = await callApi(env, 'POST', '/api/market/sell', {
    initData,
    body: { itemId: 'wood', amount: 10, requestId: 'req-sell-1' },
  });
  assert.equal(sellDup.status, 200);
  assert.equal(sellDup.data.player.coins, sell1.data.player.coins);
  assert.equal(sellDup.data.inventory.wood, sell1.data.inventory.wood);

  // Complete a contract
  const contract = sellDup.data.contracts[0];
  const reqs = JSON.parse(contract.requirements_json);
  for (const [resId, qty] of Object.entries(reqs)) {
    d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), resId, qty + 10);
  }
  const compContract = await callApi(env, 'POST', '/api/contracts/complete', {
    initData,
    body: { contractId: contract.id, requestId: 'req-contract-1' },
  });
  assert.equal(compContract.status, 200);
  assert.ok(compContract.data.contracts.length >= 1);

  // Trade route launch + collect
  const firstRouteId = TRADE_ROUTES[0].id;
  d1.db.prepare('UPDATE te_players SET level = 5, coins = 5000 WHERE telegram_id = ?').run(String(user.id));
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'wood', 30);
  const launchTrade = await callApi(env, 'POST', '/api/trade/launch', {
    initData,
    body: { routeId: firstRouteId, itemId: 'wood', amount: 10, requestId: 'req-trade-launch' },
  });
  assert.equal(launchTrade.status, 200);
  const tradeId = launchTrade.data.tradeRoutes[0].id;

  const earlyTradeCollect = await callApi(env, 'POST', '/api/trade/collect', {
    initData,
    body: { tradeId, requestId: 'req-trade-early' },
  });
  assert.equal(earlyTradeCollect.status, 400);

  d1.db.prepare('UPDATE te_trade_routes SET completes_at = ? WHERE id = ?').run(Date.now() - 1000, tradeId);
  const tradeCollectOk = await callApi(env, 'POST', '/api/trade/collect', {
    initData,
    body: { tradeId, requestId: 'req-trade-ok' },
  });
  assert.equal(tradeCollectOk.status, 200);
  assert.equal(tradeCollectOk.data.tradeRoutes.length, 0);

  // Expand territory
  const nextZoneId = TERRITORIES.find((z) => z.id !== 'core').id;
  const expandTerr = await callApi(env, 'POST', '/api/territory/expand', {
    initData,
    body: { zoneId: nextZoneId, requestId: 'req-expand-1' },
  });
  assert.equal(expandTerr.status, 200);
  assert.ok(expandTerr.data.territories.includes(nextZoneId));

  // Sell 15 more wood so t_sell (25 goods sold) completes, then claim task + duplicate claim block
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'wood', 30);
  const sellMore = await callApi(env, 'POST', '/api/market/sell', {
    initData,
    body: { itemId: 'wood', amount: 15, requestId: 'req-sell-more' },
  });
  assert.equal(sellMore.status, 200);

  const completedTask = sellMore.data.tasks.find((t) => t.status === 'completed');
  assert.ok(completedTask, 't_sell should be completed after selling 25 goods');
  const claimTask = await callApi(env, 'POST', '/api/tasks/claim', {
    initData,
    body: { taskId: completedTask.id, requestId: 'req-task-1' },
  });
  assert.equal(claimTask.status, 200);
  assert.equal(claimTask.data.tasks.find((t) => t.id === completedTask.id).status, 'claimed');

  const claimTaskDup = await callApi(env, 'POST', '/api/tasks/claim', {
    initData,
    body: { taskId: completedTask.id, requestId: 'req-task-1-dup' },
  });
  assert.equal(claimTaskDup.status, 400);

  // Regional contribution
  d1.db.prepare('INSERT OR REPLACE INTO te_inventory (player_id, item_id, quantity) VALUES (?, ?, ?)').run(String(user.id), 'wood', 30);
  const regContrib = await callApi(env, 'POST', '/api/regional/contribute', {
    initData,
    body: { itemId: 'wood', amount: 10, requestId: 'req-reg-1' },
  });
  assert.equal(regContrib.status, 200);
  assert.ok(regContrib.data.regionalProject.current_amount >= 10);

  // Alliance create + list
  const createAll = await callApi(env, 'POST', '/api/alliance/create', {
    initData,
    body: { name: 'Hansa Guild', requestId: 'req-all-1' },
  });
  assert.equal(createAll.status, 200);
  assert.ok(createAll.data.alliance);

  const listAll = await callApi(env, 'GET', '/api/alliance/list', { initData });
  assert.equal(listAll.status, 200);
  assert.ok(listAll.data.alliances.some((a) => a.name === 'Hansa Guild'));

  // Leaderboards (5 categories)
  for (const lbType of ['capital', 'turnover', 'contracts', 'level', 'alliances']) {
    const lb = await callApi(env, 'GET', `/api/leaderboards?type=${lbType}`);
    assert.equal(lb.status, 200);
  }
});
