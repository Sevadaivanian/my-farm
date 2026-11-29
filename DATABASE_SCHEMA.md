# DATABASE SCHEMA — TRADE EMPIRE (Cloudflare D1)

Миграция: [worker/migrations/0009_trade_empire.sql](worker/migrations/0009_trade_empire.sql).

## Принцип сохранности данных

Миграция **строго аддитивная**: все существующие таблицы и записи старой игры остаются нетронутыми. TRADE EMPIRE использует изолированное пространство имён с префиксом `te_`.

## Таблицы (16)

1. `te_players` — профиль игрока (`telegram_id` PK, `name`, `username`, `level`, `xp`, `coins`, `gems`, `warehouse_capacity`, `transport_slots`, `total_turnover`, `contracts_done`, `title`, `created_at`, `updated_at`).
2. `te_inventory` — остатки ресурсов (`player_id`, `item_id`, `quantity`, UNIQUE `(player_id, item_id)`).
3. `te_enterprises` — построенные предприятия и их уровни (`player_id`, `enterprise_id`, `level`, `unlocked`).
4. `te_production_queue` — активные и завершённые производственные циклы (`id`, `player_id`, `enterprise_id`, `recipe_id`, `output_id`, `output_amount`, `started_at`, `completes_at`, `status`).
5. `te_territories` — открытые территории поселения (`player_id`, `zone_id`, `unlocked_at`).
6. `te_contracts` — персональные торговые контракты (`id`, `player_id`, `tier`, `client_name`, `requirements_json`, `reward_coins`, `reward_xp`, `reward_gems`, `expires_at`, `status`, `created_at`).
7. `te_trade_routes` — активные караваны на торговых маршрутах (`id`, `player_id`, `route_id`, `item_id`, `amount`, `expected_coins`, `xp_reward`, `started_at`, `completes_at`, `status`).
8. `te_stats` — накопительная статистика для заданий (`player_id`, `planks_produced`, `goods_sold`, `contracts_done`, `routes_done`, `buildings_count`, `regional_contributed`).
9. `te_tasks_claimed` — учёт полученных наград за задания (`player_id`, `task_id`, `claimed_at`).
10. `te_friends` — социальные связи / приглашения (`player_id`, `friend_id`, `created_at`).
11. `te_alliances` — союзы предпринимателей (`id`, `name`, `owner_id`, `level`, `total_contrib`, `created_at`).
12. `te_alliance_members` — участники союзов и их личный вклад (`alliance_id`, `player_id`, `role`, `contribution`, `joined_at`).
13. `te_regional_projects` — глобальные региональные мегапроекты (`id`, `title`, `description`, `target_amount`, `current_amount`, `reward_text`, `status`, `created_at`).
14. `te_regional_contributions` — журнал вкладов игроков в региональные проекты (`id`, `project_id`, `player_id`, `item_id`, `amount`, `created_at`).
15. `te_transactions` — аудит экономических операций и защита от повторного выполнения по `request_id` (`id`, `player_id`, `action_type`, `currency`, `amount`, `balance_after`, `meta_json`, `request_id`, `created_at`).
16. `te_rate_limits` — серверный счётчик запросов в минутном окне (`player_id`, `window_start`, `request_count`).
