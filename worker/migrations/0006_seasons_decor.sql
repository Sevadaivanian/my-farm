-- Migration 0006: Stage 6 Decorations & Farm Objects

CREATE TABLE IF NOT EXISTS farm_decorations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  decor_id TEXT NOT NULL,
  x INTEGER NOT NULL DEFAULT 0,
  y INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_farm_decorations_player
  ON farm_decorations (player_id);
