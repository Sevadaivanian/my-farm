-- Migration 0010: Crown of Realms normalized D1 schema (additive, preserves legacy tables)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT 'Commander',
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS factions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  theme_color TEXT NOT NULL,
  lore TEXT NOT NULL,
  hero_class_1 TEXT NOT NULL,
  hero_class_2 TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS creatures (
  id TEXT PRIMARY KEY,
  faction_id TEXT NOT NULL,
  tier INTEGER NOT NULL,
  is_upgraded INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  attack INTEGER NOT NULL,
  defense INTEGER NOT NULL,
  hp INTEGER NOT NULL,
  min_dmg INTEGER NOT NULL,
  max_dmg INTEGER NOT NULL,
  speed INTEGER NOT NULL,
  initiative INTEGER NOT NULL,
  growth INTEGER NOT NULL,
  cost_gold INTEGER NOT NULL,
  special_res TEXT,
  special_cost INTEGER NOT NULL DEFAULT 0,
  shots INTEGER NOT NULL DEFAULT 0,
  asset_key TEXT NOT NULL,
  description TEXT NOT NULL,
  FOREIGN KEY (faction_id) REFERENCES factions(id)
);

CREATE TABLE IF NOT EXISTS creature_abilities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creature_id TEXT NOT NULL,
  ability_key TEXT NOT NULL,
  name TEXT NOT NULL,
  params_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (creature_id) REFERENCES creatures(id)
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  base_value INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS buildings (
  id TEXT NOT NULL,
  faction_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  cost_json TEXT NOT NULL,
  requires_json TEXT NOT NULL,
  effect_json TEXT NOT NULL,
  asset_key TEXT NOT NULL,
  PRIMARY KEY (id, faction_id)
);

CREATE TABLE IF NOT EXISTS spells (
  id TEXT PRIMARY KEY,
  school TEXT NOT NULL,
  level INTEGER NOT NULL,
  name TEXT NOT NULL,
  mana_cost INTEGER NOT NULL,
  target_type TEXT NOT NULL,
  area TEXT NOT NULL,
  effect_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  slot TEXT NOT NULL,
  rarity TEXT NOT NULL,
  name TEXT NOT NULL,
  bonus_json TEXT NOT NULL,
  combo_id TEXT,
  asset_key TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  size INTEGER NOT NULL,
  max_players INTEGER NOT NULL,
  victory_type TEXT NOT NULL,
  config_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  missions_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maps (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  has_underground INTEGER NOT NULL DEFAULT 1,
  seed INTEGER NOT NULL,
  generator_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS map_tiles (
  map_id TEXT NOT NULL,
  z INTEGER NOT NULL DEFAULT 0,
  y INTEGER NOT NULL,
  row_data_blob TEXT NOT NULL,
  PRIMARY KEY (map_id, z, y),
  FOREIGN KEY (map_id) REFERENCES maps(id)
);

CREATE TABLE IF NOT EXISTS map_objects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  map_id TEXT NOT NULL,
  z INTEGER NOT NULL DEFAULT 0,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  object_type TEXT NOT NULL,
  subtype TEXT NOT NULL DEFAULT '',
  owner_seat INTEGER,
  payload_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (map_id) REFERENCES maps(id)
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  scenario_id TEXT,
  map_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby',
  current_day INTEGER NOT NULL DEFAULT 1,
  current_turn_seat INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  winner_seat INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS game_players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  seat INTEGER NOT NULL,
  user_id INTEGER,
  is_ai INTEGER NOT NULL DEFAULT 0,
  ai_difficulty TEXT NOT NULL DEFAULT 'normal',
  faction_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  eliminated_at INTEGER,
  UNIQUE (game_id, seat),
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS player_resources (
  game_id TEXT NOT NULL,
  seat INTEGER NOT NULL,
  gold INTEGER NOT NULL DEFAULT 0,
  wood INTEGER NOT NULL DEFAULT 0,
  iron INTEGER NOT NULL DEFAULT 0,
  stone INTEGER NOT NULL DEFAULT 0,
  mercury INTEGER NOT NULL DEFAULT 0,
  crystals INTEGER NOT NULL DEFAULT 0,
  aether INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (game_id, seat),
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  map_object_id INTEGER,
  faction_id TEXT NOT NULL,
  owner_seat INTEGER,
  name TEXT NOT NULL,
  built_today INTEGER NOT NULL DEFAULT 0,
  fort_level INTEGER NOT NULL DEFAULT 0,
  mage_guild_level INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS city_buildings (
  city_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  built_at_day INTEGER NOT NULL,
  PRIMARY KEY (city_id, building_id),
  FOREIGN KEY (city_id) REFERENCES cities(id)
);

CREATE TABLE IF NOT EXISTS heroes (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  owner_seat INTEGER NOT NULL,
  template_id TEXT NOT NULL,
  name TEXT NOT NULL,
  hero_class TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  attack INTEGER NOT NULL DEFAULT 1,
  defense INTEGER NOT NULL DEFAULT 1,
  spell_power INTEGER NOT NULL DEFAULT 1,
  knowledge INTEGER NOT NULL DEFAULT 1,
  mana INTEGER NOT NULL DEFAULT 10,
  max_mana INTEGER NOT NULL DEFAULT 10,
  move_points INTEGER NOT NULL DEFAULT 1500,
  max_move_points INTEGER NOT NULL DEFAULT 1500,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  z INTEGER NOT NULL DEFAULT 0,
  specialty_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS hero_skills (
  hero_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (hero_id, skill_id),
  FOREIGN KEY (hero_id) REFERENCES heroes(id)
);

CREATE TABLE IF NOT EXISTS armies (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS army_stacks (
  army_id TEXT NOT NULL,
  slot INTEGER NOT NULL,
  creature_id TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (army_id, slot),
  FOREIGN KEY (army_id) REFERENCES armies(id)
);

CREATE TABLE IF NOT EXISTS game_state (
  game_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  state_json TEXT NOT NULL,
  checksum TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS game_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  actor_seat INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  request_id TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS game_turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  seat INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS achievements (
  user_id INTEGER NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, achievement_id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_game_players_user ON game_players(user_id, game_id);
CREATE INDEX IF NOT EXISTS idx_game_events_game_ver ON game_events(game_id, version);
CREATE INDEX IF NOT EXISTS idx_game_events_req ON game_events(game_id, request_id);
CREATE INDEX IF NOT EXISTS idx_heroes_game_seat ON heroes(game_id, owner_seat);
CREATE INDEX IF NOT EXISTS idx_cities_game_seat ON cities(game_id, owner_seat);
