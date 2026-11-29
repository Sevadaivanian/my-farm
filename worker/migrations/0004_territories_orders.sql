-- Migration 0004: Stage 3 Farm Territories & 3-Tier Orders

CREATE TABLE IF NOT EXISTS farm_expansions (
  player_id TEXT NOT NULL,
  zone_id TEXT NOT NULL,
  unlocked INTEGER NOT NULL DEFAULT 1,
  purchased_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, zone_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'normal', -- 'normal' | 'large' | 'special'
  customer_name TEXT NOT NULL,
  requirements_json TEXT NOT NULL,
  reward_coins INTEGER NOT NULL,
  reward_xp INTEGER NOT NULL,
  reward_gems INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'expired'
  created_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_player_status
  ON orders (player_id, status);
