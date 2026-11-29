# API DOCUMENTATION — TRADE EMPIRE

Реализация: [worker/src/index.js](worker/src/index.js)  
Базовый URL Worker: `https://small-block-af75.sevadaivanian.workers.dev`

## Аутентификация и безопасность

Все игровые `GET`/`POST` endpoint'ы (кроме `/api/health`, `/api/config`, `/api/leaderboards`) требуют заголовок:
- `X-Telegram-Init-Data`: подлинная строка `Telegram.WebApp.initData`, проверяемая сервером через HMAC-SHA256 с ключом `WebAppData` + `env.BOT_TOKEN`.
- При отсутствии или подделке подписи сервер возвращает `401 Unauthorized`.
- Все `POST`-запросы поддерживают `requestId` для идемпотентности (повторный запрос возвращает актуальное состояние без повторного списания/начисления).
- Ограничение частоты: до `120` запросов в минуту на игрока (`te_rate_limits`).

---

## Публичные endpoint'ы

- `GET /api/health` — статус сервиса `{ ok: true, service: 'trade-empire-worker', serverTime }`.
- `GET /api/config` — конфигурация экономики (`resources`, `enterprises`, `recipes`, `territories`, `tradeRoutes`, `contractTiers`, `tasks`, `regionalProject`).
- `GET /api/leaderboards?type=<capital|turnover|contracts|level|alliances>` — 5 рейтингов игроков и союзов.

---

## Игровые endpoint'ы (требуют `X-Telegram-Init-Data`)

- `GET /api/state` — авторегистрация при первом входе и возврат полного состояния игрока (`player`, `inventory`, `enterprises`, `productionQueue`, `territories`, `contracts`, `tradeRoutes`, `tasks`, `regionalProject`, `alliance`, `market`, `serverTime`).
- `POST /api/enterprise/build` — `{ enterpriseId, requestId }`: постройка предприятия (проверка уровня, открытой территории, монет и стройматериалов).
- `POST /api/enterprise/upgrade` — `{ enterpriseId, requestId }`: улучшение предприятия до `level + 1`.
- `POST /api/production/start` — `{ recipeId, requestId }`: запуск производственного цикла (проверка уровня, очереди предприятия, входных ресурсов и вместимости склада).
- `POST /api/production/collect` — `{ jobId, requestId }`: сбор готовой продукции после `now >= completes_at` с повторной проверкой вместимости склада.
- `POST /api/warehouse/upgrade` — `{ requestId }`: увеличение вместимости склада на `+25` за монеты, доски и камень.
- `POST /api/market/sell` — `{ itemId, amount, requestId }`: продажа товаров с учётом текущего множителя спроса `getMarketDemand`.
- `POST /api/contracts/complete` — `{ contractId, requestId }`: списание требуемых ресурсов и начисление награды + генерация нового контракта.
- `POST /api/trade/launch` — `{ routeId, itemId, amount, requestId }`: отправка груза по маршруту с учётом свободных `transportSlots`.
- `POST /api/trade/collect` — `{ tradeId, requestId }`: получение прибыли по завершении маршрута (`now >= completes_at`).
- `POST /api/territory/expand` — `{ zoneId, requestId }`: открытие новой территории (`north_ridge`, `east_quarter`, `deep_harbor`).
- `POST /api/tasks/claim` — `{ taskId, requestId }`: получение награды за выполненное задание (защищено от повторного получения через `te_tasks_claimed`).
- `POST /api/regional/contribute` — `{ itemId, amount, requestId }`: вклад ресурсов в региональный мегапроект.
- `GET /api/alliance/list` — список союзов.
- `POST /api/alliance/create` — `{ name, requestId }`: создание нового союза.
- `POST /api/alliance/join` — `{ allianceId, requestId }`: вступление в союз.
