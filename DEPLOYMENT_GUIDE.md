# DEPLOYMENT GUIDE — TRADE EMPIRE

> **Важно:** В соответствии с правилами безопасности, изменения ещё не отправлены в GitHub, миграция ещё не применена к remote D1, а Cloudflare Worker ещё не задеплоен в production. Выполняйте команды ниже только после финального подтверждения.

---

## 1. Применение аддитивной миграции в Cloudflare D1

Миграция [worker/migrations/0009_trade_empire.sql](worker/migrations/0009_trade_empire.sql) создаёт только новые таблицы `te_*` и **не изменяет и не удаляет** существующие таблицы старой игры.

```powershell
cd worker
npx wrangler d1 migrations apply my-farm-db --remote
```

Проверка списка таблиц после миграции:

```powershell
npx wrangler d1 execute my-farm-db --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'te_%' ORDER BY name;"
```

---

## 2. Деплой Cloudflare Worker

Конфигурация в [worker/wrangler.toml](worker/wrangler.toml):
- `name = "small-block-af75"`
- `main = "src/index.js"`
- `binding = "DB"`, `database_name = "my-farm-db"`
- Секрет `BOT_TOKEN` уже должен быть задан в окружении Worker (`npx wrangler secret list`).

Команда деплоя:

```powershell
cd worker
npx wrangler deploy
```

Проверка работоспособности после деплоя:

```powershell
Invoke-RestMethod https://small-block-af75.sevadaivanian.workers.dev/api/health
```

---

## 3. Публикация Frontend на GitHub Pages

После проверки локальных тестов (`node --test tests/trade_empire.test.mjs`):

```powershell
git add -A
git commit -m "Replace old game with TRADE EMPIRE economic strategy"
git push origin main
```

GitHub Pages автоматически обновит статический Mini App по адресу:
`https://sevadaivanian.github.io/my-farm/`
