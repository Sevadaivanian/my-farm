-- Migration 0003: Stage 2 Animals, Animal Houses, Production Buildings & Production Queue

CREATE TABLE IF NOT EXISTS animal_houses (
  player_id TEXT NOT NULL,
  house_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  capacity INTEGER NOT NULL DEFAULT 2,
  PRIMARY KEY (player_id, house_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS animals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  house_id TEXT NOT NULL,
  animal_type TEXT NOT NULL,
  start_time INTEGER NOT NULL DEFAULT 0,
  ready_time INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'hungry', -- 'hungry' | 'producing' | 'ready'
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_animals_player
  ON animals (player_id, animal_type);

CREATE TABLE IF NOT EXISTS buildings (
  player_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  unlocked INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (player_id, building_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS production_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  output_id TEXT NOT NULL,
  output_amount INTEGER NOT NULL DEFAULT 1,
  start_time INTEGER NOT NULL,
  ready_time INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'producing', -- 'producing' | 'ready' | 'collected'
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_production_player
  ON production_queue (player_id, status);
