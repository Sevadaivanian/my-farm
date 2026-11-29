-- Migration 0002: Stage 1 Core Empire normalized tables (additive & non-destructive)

CREATE TABLE IF NOT EXISTS farms (
  player_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Моя ферма',
  gems INTEGER NOT NULL DEFAULT 10,
  barn_capacity INTEGER NOT NULL DEFAULT 60,
  prestige_level INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS farm_plots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  plot_index INTEGER NOT NULL,
  unlocked INTEGER NOT NULL DEFAULT 1,
  crop_id TEXT DEFAULT NULL,
  start_time INTEGER NOT NULL DEFAULT 0,
  ready_time INTEGER NOT NULL DEFAULT 0,
  watered INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'empty',
  UNIQUE (player_id, plot_index),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_farm_plots_player
  ON farm_plots (player_id, plot_index);

CREATE TABLE IF NOT EXISTS inventory (
  player_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_type TEXT NOT NULL, -- 'seed' | 'produce' | 'product'
  quantity INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, item_id, item_type),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'coins',
  amount INTEGER NOT NULL DEFAULT 0,
  balance_after INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT DEFAULT '{}',
  request_id TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency
  ON transactions (player_id, request_id)
  WHERE request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_player_time
  ON transactions (player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  player_id TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
