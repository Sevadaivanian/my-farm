-- Migration 0009: TRADE EMPIRE normalized schema (non-destructive, separate from legacy tables)

CREATE TABLE IF NOT EXISTS te_players (
  telegram_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Предприниматель',
  username TEXT DEFAULT '',
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 1200,
  gems INTEGER NOT NULL DEFAULT 10,
  warehouse_capacity INTEGER NOT NULL DEFAULT 50,
  transport_slots INTEGER NOT NULL DEFAULT 1,
  total_turnover INTEGER NOT NULL DEFAULT 0,
  contracts_done INTEGER NOT NULL DEFAULT 0,
  title TEXT DEFAULT 'Основатель поселения',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS te_inventory (
  player_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, item_id),
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE TABLE IF NOT EXISTS te_enterprises (
  player_id TEXT NOT NULL,
  enterprise_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  unlocked INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (player_id, enterprise_id),
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE TABLE IF NOT EXISTS te_production_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  enterprise_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  output_id TEXT NOT NULL,
  output_amount INTEGER NOT NULL DEFAULT 1,
  started_at INTEGER NOT NULL,
  completes_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'producing', -- 'producing' | 'collected'
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_te_prod_player
  ON te_production_queue (player_id, status);

CREATE TABLE IF NOT EXISTS te_territories (
  player_id TEXT NOT NULL,
  zone_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, zone_id),
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE TABLE IF NOT EXISTS te_contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  client_name TEXT NOT NULL,
  requirements_json TEXT NOT NULL,
  reward_coins INTEGER NOT NULL,
  reward_xp INTEGER NOT NULL,
  reward_gems INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'expired'
  created_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_te_contracts_player
  ON te_contracts (player_id, status);

CREATE TABLE IF NOT EXISTS te_trade_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  expected_coins INTEGER NOT NULL,
  xp_reward INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  completes_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_transit', -- 'in_transit' | 'collected'
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_te_routes_player
  ON te_trade_routes (player_id, status);

CREATE TABLE IF NOT EXISTS te_stats (
  player_id TEXT PRIMARY KEY,
  planks_produced INTEGER NOT NULL DEFAULT 0,
  goods_sold INTEGER NOT NULL DEFAULT 0,
  contracts_done INTEGER NOT NULL DEFAULT 0,
  routes_done INTEGER NOT NULL DEFAULT 0,
  buildings_count INTEGER NOT NULL DEFAULT 1,
  regional_contributed INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE TABLE IF NOT EXISTS te_tasks_claimed (
  player_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, task_id),
  FOREIGN KEY (player_id) REFERENCES te_players(telegram_id)
);

CREATE TABLE IF NOT EXISTS te_friends (
  player_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'accepted',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, friend_id)
);

CREATE TABLE IF NOT EXISTS te_alliances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  total_contrib INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS te_alliance_members (
  alliance_id INTEGER NOT NULL,
  player_id TEXT PRIMARY KEY,
  contribution INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  FOREIGN KEY (alliance_id) REFERENCES te_alliances(id)
);

CREATE TABLE IF NOT EXISTS te_regional_projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  target_amount INTEGER NOT NULL,
  current_amount INTEGER NOT NULL DEFAULT 0,
  reward_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS te_regional_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS te_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'coins',
  amount INTEGER NOT NULL DEFAULT 0,
  balance_after INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT DEFAULT '{}',
  request_id TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_te_tx_idempotency
  ON te_transactions (player_id, request_id)
  WHERE request_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS te_rate_limits (
  player_id TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
