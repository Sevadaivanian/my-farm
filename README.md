# Моя Ферма (Farm Empire) — Telegram Mini App

Экономическая фермерская игра для Telegram Mini App на базе **GitHub Pages + Cloudflare Workers + Cloudflare D1**.

## Структура проекта
- `index.html`, `styles.css`, `js/` — статический frontend для GitHub Pages.
- `shared/economy.js` — единый конфиг экономики (культуры, 50 уровней XP, цены).
- `worker/` — Cloudflare Worker API и SQL-миграции D1 (`worker/migrations/`).

## Локальный запуск
```bash
npm start
```
Откройте `http://localhost:3000`.

## Применение миграций D1 (Cloudflare)
```bash
cd worker
npx wrangler d1 migrations apply my-farm-db --remote
npx wrangler deploy
```

## Документация
- [PROJECT_AUDIT.md](PROJECT_AUDIT.md)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- [ECONOMY_BALANCE.md](ECONOMY_BALANCE.md)
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md)
- [GAME_DESIGN_DOCUMENT.md](GAME_DESIGN_DOCUMENT.md)

## Автоматические тесты
```bash
node tests/empire.test.mjs
```
Проверяет экономику, все 73 DOM ID, защиту `/api/projects/claim-task` и `/api/global/contribute`, а также полный цикл Великих Проектов и Общего Мира.
