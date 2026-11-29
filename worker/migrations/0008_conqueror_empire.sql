-- Migration 0008: World Conqueror ("Покоритель мира")

CREATE TABLE IF NOT EXISTS empire_players (
  telegram_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Правитель',
  username TEXT DEFAULT '',
  country_id TEXT NOT NULL,
  provinces_count INTEGER NOT NULL DEFAULT 1,
  army_power INTEGER NOT NULL DEFAULT 50,
  coins INTEGER NOT NULL DEFAULT 500,
  state_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_empire_rank
  ON empire_players (provinces_count DESC, army_power DESC, coins DESC);
