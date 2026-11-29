# TRADE EMPIRE — Экономическая стратегия для Telegram Mini App

> «Начни с небольшого торгового поселения. Построй производственную империю. Контролируй торговлю. Стань крупнейшим предпринимателем региона».

**TRADE EMPIRE** — мобильная экономическая стратегия для Telegram Mini App на стеке **HTML + CSS + ES Modules (GitHub Pages)** и **Cloudflare Workers + Cloudflare D1** с полностью сервер-авторитативной экономикой.

---

## Основные возможности

- **5 экранов (вкладок)**:
  1. **Империя** — интерактивная изометрическая SVG-карта поселения, склад с учётом веса, расширение территорий (`core`, `north_ridge`, `east_quarter`, `deep_harbor`), статус построек.
  2. **Производство** — 8 типов предприятий, 11 производственных рецептов, очереди производства на сервере, улучшение зданий (ускорение и расширение очереди).
  3. **Рынок** — продажа 11 видов товаров с предсказуемыми 10-минутными циклами спроса (`high` ×1.25, `normal` ×1.0, `low` ×0.8) и выполнение контрактов 4 уровней (`small`, `medium`, `large`, `special`).
  4. **Торговля** — 4 торговых маршрута (`local_market`, `neighbor_city`, `coastal_port`, `distant_region`) с серверными UTC-таймерами и оффлайн-завершением.
  5. **Союз** — задания (`TASKS_CONFIG`), региональный мегапроект (`reg_materials_1`), союзы предпринимателей и 5 рейтингов (`capital`, `turnover`, `contracts`, `level`, `alliances`).
- **Безопасность**: проверка `X-Telegram-Init-Data` через HMAC-SHA256 (`WebAppData`), серверные UTC-таймеры, атомарные batch-транзакции в D1, идемпотентность по `requestId` (`te_transactions`), rate limiting (`te_rate_limits`).
- **Безопасный превью-режим**: при открытии вне Telegram (без `initData`) клиент [js/trade_api.js](js/trade_api.js) автоматически использует локальный `LocalPreviewEngine`, а внутри Telegram все запросы идут строго на Cloudflare Worker.

---

## Структура проекта

- [index.html](index.html) — мобильный интерфейс Telegram Mini App (5 вкладок, верхний HUD, SVG-карта поселения).
- [styles.css](styles.css) — мобильная тёмная/янтарно-изумрудная тема TRADE EMPIRE.
- [shared/trade_economy.js](shared/trade_economy.js) — единый источник правды (ресурсы, предприятия, рецепты, маршруты, территории, контракты, задания, формулы).
- [js/trade_api.js](js/trade_api.js) — API-клиент с ретраями и `LocalPreviewEngine`.
- [js/main.js](js/main.js) — рендеринг 5 вкладок, SVG-поселения, живых таймеров и защита от двойного клика.
- [worker/src/index.js](worker/src/index.js) — сервер-авторитативный Cloudflare Worker.
- [worker/migrations/0009_trade_empire.sql](worker/migrations/0009_trade_empire.sql) — неразрушающая миграция D1 (16 таблиц `te_*`).
- [tests/trade_empire.test.mjs](tests/trade_empire.test.mjs) — автоматические тесты экономики, DOM и всех endpoint'ов Worker через `node:sqlite`.

---

## Локальный запуск и тесты

```powershell
# Проверка синтаксиса всех модулей
node --check shared/trade_economy.js
node --check worker/src/index.js
node --check js/trade_api.js
node --check js/main.js

# Запуск полного набора тестов (экономика, DOM, SQLite + Worker API)
node --test tests/trade_empire.test.mjs
```

---

## Документация

- [GAME_DESIGN_DOCUMENT.md](GAME_DESIGN_DOCUMENT.md) — концепция, игровой цикл, прогрессия и социальные механики.
- [ECONOMY_DESIGN.md](ECONOMY_DESIGN.md) — ресурсы, веса, цепочки переработки, баланс и формулы.
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — структура 16 таблиц `te_*` и стратегия миграции.
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — описание всех HTTP endpoint'ов Worker API.
- [TESTING_REPORT.md](TESTING_REPORT.md) — отчёт о выполненных тестах и проверках.
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — пошаговая инструкция по применению миграции, деплою Worker и публикации на GitHub Pages.
