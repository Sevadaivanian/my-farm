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


## Таблицы Этапа 2 (`0003_animals_production.sql`)
7. **`animal_houses`** — загоны (`coop`, `cowshed`, `sheepfold`, `pigsty`), уровень и вместимость.
8. **`animals`** — купленные животные с UTC-таймерами (`start_time`, `ready_time`, `status`).
9. **`buildings`** — построенные производственные здания (`mill`, `bakery`, `cheese_dairy`, `juice_press`, `textile_mill`).
10. **`production_queue`** — очередь переработки товаров с UTC-таймерами.


## Таблицы Этапов 3–6 (`0004`–`0006`)
11. **`farm_expansions`** — открытые территории фермы.
12. **`orders`** — заказы 3 категорий (`normal`, `large`, `special`) с `expires_at`.
13. **`friends`** — двусторонняя система друзей (`pending`, `accepted`).
14. **`gifts`** — подарки между игроками.
15. **`neighbor_visits`** — учёт ежедневной помощи соседям.
16. **`competition_scores`** — очки 7-дневных соревнований по 3 лигам.
17. **`player_metrics`** — метрики для 5 рейтингов (`net_worth`, `production_count`, `animal_score`, `design_score`).
18. **`farm_decorations`** — декорации и оценка оформления.


## Таблицы Великих Проектов и Общего Мира (`0007_grand_projects_global.sql`)
19. **`player_statistics`** — серверные счётчики реальных игровых действий (`crops_planted`, `crops_collected`, `vegetables_collected`, `strawberry_collected`, `eggs_collected`, `milk_collected`, `wool_collected`, `bacon_collected`, `flour_produced`, `bread_produced`, `items_produced`, `orders_completed`, `coins_earned`, `players_helped` и др.).
20. **`player_projects`** — статус выполнения Великих Проектов игрока.
21. **`player_task_progress`** — защита от повторного получения наград за задания проектов.
22. **`global_projects`** — общие мировые цели.
23. **`global_project_contributions`** — журнал вкладов игроков в общий мир.
24. **`player_titles`** — полученные звания игрока.
