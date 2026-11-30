# DATABASE SCHEMA — CROWN OF REALMS (Cloudflare D1)

Миграция: `worker/migrations/0010_crown_of_realms.sql` (аддитивная, не затрагивает таблицы прошлых версий).

## 1. Пользователи и сессии
- `users` (`id`, `telegram_id` UNIQUE, `username`, `display_name`, `created_at`, `last_seen_at`)
- `user_sessions` (`token_hash` PK, `user_id` FK, `expires_at`, `created_at`)

## 2. Статические игровые справочники (версионированные/сидируемые)
- `factions` (`id` PK, `name`, `theme_color`, `lore`, `hero_class_1`, `hero_class_2`)
- `creatures` (`id` PK, `faction_id`, `tier`, `is_upgraded`, `name`, `attack`, `defense`, `hp`, `min_dmg`, `max_dmg`, `speed`, `initiative`, `growth`, `cost_gold`, `special_res`, `special_cost`, `shots`, `asset_key`, `description`)
- `creature_abilities` (`id` PK, `creature_id`, `ability_key`, `name`, `params_json`)
- `buildings` (`id` PK, `faction_id`, `name`, `category`, `cost_json`, `requires_json`, `effect_json`, `asset_key`)
- `resources` (`id` PK, `name`, `base_rate`)
- `spells` (`id` PK, `school`, `level`, `name`, `mana_cost`, `target_type`, `area`, `effect_json`)
- `artifacts` (`id` PK, `slot`, `rarity`, `name`, `bonus_json`, `combo_id`, `asset_key`)
- `scenarios` (`id` PK, `title`, `size`, `max_players`, `victory_type`, `config_json`)
- `campaigns` (`id` PK, `title`, `description`, `missions_json`)

## 3. Состояние партий и игровых сущностей
- `games` (`id` PK, `mode`, `scenario_id`, `map_id`, `status`, `current_day`, `current_turn_seat`, `version`, `winner_seat`, `created_at`, `updated_at`)
- `game_players` (`id` PK, `game_id`, `seat`, `user_id`, `is_ai`, `ai_difficulty`, `faction_id`, `status`, `eliminated_at`)
- `maps` (`id` PK, `name`, `width`, `height`, `has_underground`, `seed`, `generator_version`)
- `map_tiles` (`map_id`, `z`, `y`, `row_data_blob`) — компактное хранение строк карты (по 1 строке на `(map_id, z, y)` вместо миллионов строк в D1)
- `map_objects` (`id` PK, `map_id`, `z`, `x`, `y`, `object_type`, `subtype`, `owner_seat`, `payload_json`)
- `cities` (`id` PK, `game_id`, `map_object_id`, `faction_id`, `owner_seat`, `name`, `built_today`, `fort_level`, `mage_guild_level`)
- `city_buildings` (`city_id`, `building_id`, `built_at_day`, PRIMARY KEY `(city_id, building_id)`)
- `player_resources` (`game_id`, `seat`, `gold`, `wood`, `iron`, `stone`, `mercury`, `crystals`, `aether`, PRIMARY KEY `(game_id, seat)`)
- `heroes` (`id` PK, `game_id`, `owner_seat`, `template_id`, `name`, `hero_class`, `level`, `xp`, `attack`, `defense`, `spell_power`, `knowledge`, `mana`, `max_mana`, `move_points`, `max_move_points`, `x`, `y`, `z`, `specialty_json`)
- `hero_skills` (`hero_id`, `skill_id`, `rank`, PRIMARY KEY `(hero_id, skill_id)`)
- `armies` (`id` PK, `game_id`, `owner_type`, `owner_id`)
- `army_stacks` (`army_id`, `slot`, `creature_id`, `count`, PRIMARY KEY `(army_id, slot)`)
- `game_state` (`game_id` PK, `version`, `state_json`, `checksum`, `updated_at`)
- `game_events` (`id` PK, `game_id`, `version`, `actor_seat`, `event_type`, `payload_json`, `request_id`, `created_at`)
- `game_turns` (`id` PK, `game_id`, `day`, `seat`, `started_at`, `ended_at`)
- `achievements` (`user_id`, `achievement_id`, `unlocked_at`, PRIMARY KEY `(user_id, achievement_id)`)

## 4. Индексы
- `idx_games_status` на `games(status, updated_at)`
- `idx_game_players_user` на `game_players(user_id, game_id)`
- `idx_game_events_game_ver` на `game_events(game_id, version)`
- `idx_game_events_req` на `game_events(game_id, request_id)`
- `idx_heroes_game_seat` на `heroes(game_id, owner_seat)`
- `idx_cities_game_seat` на `cities(game_id, owner_seat)`
