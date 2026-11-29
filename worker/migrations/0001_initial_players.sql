-- Migration 0001: Existing players table (safe no-op if already present)
CREATE TABLE IF NOT EXISTS players (
  telegram_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Фермер',
  username TEXT DEFAULT '',
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 1000,
  state_json TEXT NOT NULL,
  referrer_id TEXT DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_players_rank
  ON players (level DESC, coins DESC);
