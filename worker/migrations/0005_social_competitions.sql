-- Migration 0005: Stage 4 & 5 Social System, 5 Leaderboards & Weekly Competitions

CREATE TABLE IF NOT EXISTS friends (
  player_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted'
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, friend_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  gift_type TEXT NOT NULL DEFAULT 'coins',
  amount INTEGER NOT NULL DEFAULT 25,
  claimed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (sender_id) REFERENCES players(telegram_id),
  FOREIGN KEY (receiver_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS neighbor_visits (
  visitor_id TEXT NOT NULL,
  host_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  action_type TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (visitor_id, host_id, visit_date)
);

CREATE TABLE IF NOT EXISTS competition_scores (
  week_key TEXT NOT NULL,
  player_id TEXT NOT NULL,
  league TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (week_key, player_id)
);

CREATE TABLE IF NOT EXISTS player_metrics (
  player_id TEXT PRIMARY KEY,
  net_worth INTEGER NOT NULL DEFAULT 1000,
  production_count INTEGER NOT NULL DEFAULT 0,
  animal_score INTEGER NOT NULL DEFAULT 0,
  design_score INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);
