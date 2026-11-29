-- Migration 0007: Grand Projects, Task Engine, Player Statistics & Global World Projects

CREATE TABLE IF NOT EXISTS player_statistics (
  player_id TEXT PRIMARY KEY,
  crops_planted INTEGER NOT NULL DEFAULT 0,
  crops_collected INTEGER NOT NULL DEFAULT 0,
  vegetables_collected INTEGER NOT NULL DEFAULT 0,
  strawberry_collected INTEGER NOT NULL DEFAULT 0,
  animals_fed INTEGER NOT NULL DEFAULT 0,
  eggs_collected INTEGER NOT NULL DEFAULT 0,
  milk_collected INTEGER NOT NULL DEFAULT 0,
  wool_collected INTEGER NOT NULL DEFAULT 0,
  bacon_collected INTEGER NOT NULL DEFAULT 0,
  flour_produced INTEGER NOT NULL DEFAULT 0,
  bread_produced INTEGER NOT NULL DEFAULT 0,
  items_produced INTEGER NOT NULL DEFAULT 0,
  orders_completed INTEGER NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  farms_visited INTEGER NOT NULL DEFAULT 0,
  players_helped INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS player_projects (
  player_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress', -- 'in_progress' | 'completed' | 'reward_claimed'
  completed_at INTEGER DEFAULT 0,
  PRIMARY KEY (player_id, project_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS player_task_progress (
  player_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  reward_claimed INTEGER NOT NULL DEFAULT 0,
  claimed_at INTEGER DEFAULT 0,
  PRIMARY KEY (player_id, project_id, task_id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE TABLE IF NOT EXISTS global_projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  target_amount INTEGER NOT NULL,
  current_amount INTEGER NOT NULL DEFAULT 0,
  reward_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed'
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS global_project_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  global_project_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (global_project_id) REFERENCES global_projects(id),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_global_contrib_player
  ON global_project_contributions (global_project_id, player_id);

CREATE TABLE IF NOT EXISTS player_titles (
  player_id TEXT NOT NULL,
  title TEXT NOT NULL,
  earned_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, title),
  FOREIGN KEY (player_id) REFERENCES players(telegram_id)
);
