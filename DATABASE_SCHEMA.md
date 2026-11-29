# DATABASE_SCHEMA.md — Схема базы данных Cloudflare D1 (`my-farm-db`)

Все миграции хранятся в `worker/migrations/` и применяются аддитивно без удаления пользовательских данных.

## Таблицы (Этап 1)

1. **`players`** (существующая таблица)
   - `telegram_id` (TEXT PK), `name`, `username`, `level`, `xp`, `coins`, `state_json` (legacy/расширения), `referrer_id`, `updated_at`.
   - Индекс: `idx_players_rank (level DESC, coins DESC)`.

2. **`farms`** (данные фермы игрока)
   - `player_id` (TEXT PK → `players.telegram_id`), `name`, `gems`, `barn_capacity`, `prestige_level`, `created_at`, `updated_at`.

3. **`farm_plots`** (грядки с серверными UTC-таймерами)
   - `id` (PK), `player_id`, `plot_index`, `unlocked`, `crop_id`, `start_time` (UTC ms), `ready_time` (UTC ms), `watered`, `status` (`empty` | `growing` | `ready`).
   - Уникальный ключ: `(player_id, plot_index)`.

4. **`inventory`** (склад семян, урожая и товаров)
   - `player_id`, `item_id`, `item_type` (`seed` | `produce` | `product`), `quantity`.
   - Составной PK: `(player_id, item_id, item_type)`.

5. **`transactions`** (журнал экономических операций и защита от дублей)
   - `id` (PK), `player_id`, `action_type`, `currency`, `amount`, `balance_after`, `meta_json`, `request_id`, `created_at`.
   - Уникальный индекс идемпотентности: `(player_id, request_id)`.

6. **`rate_limits`** (защита от флуда запросами)
   - `player_id` (PK), `window_start`, `request_count`.
