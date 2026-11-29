# API_DOCUMENTATION.md — API Cloudflare Worker (`small-block-af75`)

Базовый URL: `https://small-block-af75.sevadaivanian.workers.dev`  
Авторизация: заголовок `X-Telegram-Init-Data` (проверка HMAC-SHA256 через `BOT_TOKEN`).

---

## Публичные маршруты
- `GET /api/health` — статус сервиса.
- `GET /api/config` — единая конфигурация экономики (культуры, цены, XP-таблица на 50 уровней, стоимость грядок).
- `GET /api/leaderboard` — топ-20 игроков по уровню и монетам.

## Защищённые маршруты (требуют `X-Telegram-Init-Data`)
- `GET /api/farm/state` — возвращает нормализованное состояние игрока, фермы, грядок (с серверным расчётом `status` по UTC) и склада. Автоматически мигрирует старое сохранение из `players.state_json`.
- `POST /api/crops/buy-seed` — `{ cropId, amount, requestId }` — покупка семян.
- `POST /api/crops/plant` — `{ plotIndex, cropId, buyIfMissing, requestId }` — посадка культуры (запускает серверный `start_time` и `ready_time`, начисляет `+1 XP`).
- `POST /api/crops/water` — `{ plotIndex, requestId }` — полив растущей грядки (`×2` ускорение остатка).
- `POST /api/crops/harvest` — `{ plotIndex, requestId }` — сбор созревшего урожая (проверка `now >= ready_time` и вместимости склада, `+2 XP`).
- `POST /api/inventory/sell` — `{ itemId, amount, sellAll, requestId }` — продажа урожая со склада по серверным ценам.
- `POST /api/farm/unlock-plot` — `{ requestId }` — покупка следующей грядки.
- `GET /api/referrals` — статистика приглашённых друзей.
- `POST /api/sync` — legacy-синхронизация расширенных полей (животные, заказы, коллекции и т.д.).


---

## Этап 2 — Животноводство и Производство
- `POST /api/animals/buy` — `{ animalType, requestId }` — покупка животного (`chicken`, `cow`, `sheep`, `pig`).
- `POST /api/animals/feed` — `{ animalId, requestId }` — кормление животного (запуск UTC-таймера).
- `POST /api/animals/collect` — `{ animalId, requestId }` — сбор продукции (`+2 XP`, проверка вместимости амбара).
- `POST /api/animals/upgrade-house` — `{ houseId, requestId }` — расширение загона (`+2` места).
- `POST /api/buildings/build` — `{ buildingId, requestId }` — постройка здания (`cheese_dairy`, `juice_press`, `textile_mill`).
- `POST /api/production/start` — `{ recipeId, requestId }` — запуск рецепта в очередь производства.
- `POST /api/production/collect` — `{ jobId, requestId }` — сбор готового товара (`+3 XP`).


---

## Этапы 3–6 — Территории, Заказы, Социалка, Рейтинги, Декор и Престиж
- `POST /api/farm/expand-territory`, `POST /api/barn/upgrade`, `POST /api/orders/fulfill`, `POST /api/orders/refresh`
- `GET /api/friends/search?q=...`, `GET /api/friends/list`, `POST /api/friends/request`, `POST /api/friends/accept`, `POST /api/friends/remove`
- `GET /api/visits/:hostId`, `POST /api/visits/help`, `POST /api/gifts/send`, `POST /api/gifts/claim`
- `GET /api/leaderboards?type=xp|wealth|production|animals|design`, `GET /api/competitions/current`
- `GET /api/season`, `POST /api/decor/buy`, `POST /api/prestige/activate`


---

## Великие Проекты, Общий Мир и Безопасность
- `POST /api/projects/claim-task` — `{ projectId, taskId, requestId }` — однократная выдача награды за выполненное задание проекта.
- `POST /api/projects/claim-project` — `{ projectId, requestId }` — завершение Великого Проекта, выдача монет, кристаллов, декора, звания и открытие следующего проекта.
- `POST /api/global/contribute` — `{ itemId, amount, requestId }` — вклад ресурсов со склада в общий мировой проект (`+1.2×` монет и `+2 XP` за единицу).
- `POST /api/sync` (усилен) — больше не принимает от клиента `coins`, `xp`, `level`, `inventory`, `plots`; сохраняет только безопасные настройки интерфейса (`soundEnabled`, `onboardingStep`).
