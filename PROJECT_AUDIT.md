# PROJECT AUDIT — CROWN OF REALMS

Дата аудита: 2026-11-30  
Репозиторий: `https://github.com/Sevadaivanian/my-farm.git` (ветка `main`)

---

## 1. Текущее состояние директорий и файлов

В ходе аудита проверено фактическое содержимое рабочего каталога:
- `package.json` — метаданные проекта (`name: "moya-ferma-tma"`, скрипт `start` для локального статического сервера).
- `.gitignore` — исключает `node_modules/`, `.wrangler/`, `worker/.wrangler/`, `.DS_Store`.
- `.github/` — отсутствует; публикация GitHub Pages работает напрямую из корня ветки `main` без отдельного CI-шага сборки.
- `worker/wrangler.toml` — конфигурация Cloudflare Worker:
  - `name = "small-block-af75"`
  - `main = "src/index.js"` (подлежит обновлению на `src/index.ts` с добавлением Durable Objects binding и миграции)
  - `compatibility_date = "2025-05-01"`
  - `[[d1_databases]]`: `binding = "DB"`, `database_name = "my-farm-db"`, `database_id = "7fc88323-db38-42ee-a9ec-f69047e86f7c"`
- `worker/migrations/` — содержит исторические миграции `0001_initial_players.sql` .. `0009_trade_empire.sql`. Новые миграции для **Crown of Realms** должны начинаться с `0010_crown_of_realms.sql` и быть строго аддитивными, не затрагивая старые таблицы в remote D1.
- Активные файлы предыдущей игры (`index.html`, `styles.css`, `js/*`, `shared/*`, `worker/src/index.js`) уже удалены пользователем перед стартом разработки **Crown of Realms**.

---

## 2. Инструментарий и совместимость

- **Node.js:** `v24.21.0` (нативный test runner `node --test`, нативный `node:sqlite`, встроенный `WebCrypto` и поддержка TypeScript type-stripping).
- **npm:** `11.19.0`.
- **Wrangler:** `4.169.1` (нативная компиляция TypeScript-воркеров, поддержка Cloudflare D1 и Durable Objects).
- **GitHub Pages:** статический хостинг из корня `main` — требует, чтобы клиентский вход `index.html` и клиентские модули (`styles.css`, `js/*.js`, `shared/*.js`) работали без обязательной серверной сборки.
- **Cloudflare Workers + Durable Objects:** серверная логика на TypeScript (`worker/src/index.ts`, `worker/src/durable_objects/MatchRoom.ts`) полностью совместима с `wrangler deploy`.

---

## 3. Выявленные пробелы и риски

1. **Отсутствие `type: "module"` в `package.json`:** вызывает warning Node при импорте ES-модулей; необходимо добавить `"type": "module"` и скрипт `"test": "node --test tests/*.test.mjs"`.
2. **Конфликт имён таблиц в D1:** в remote D1 `my-farm-db` присутствуют таблицы прошлых версий (`players`, `te_*` и т.д.). Все таблицы **Crown of Realms** должны использовать чёткую нормализованную схему (`cor_*` или `users`/`factions`/`games` с проверкой отсутствия конфликтов — детализировано в `DATABASE_SCHEMA.md`).
3. **Ограничения бесплатного/стандартного тарифа D1 и Durable Objects:** крупные карты (до 144×144 = 20 736 тайлов) нельзя хранить по одной строке на каждый тайл в D1 на каждую партию с частыми `INSERT`. Решение: статические шаблоны карт и нормализованные метаданные хранятся в D1, а активное пошаговое состояние партии (включая туман войны и позиции юнитов) синхронизируется через Durable Object `MatchRoom` и компактные версионированные снимки/дельты событий.
4. **Мобильный UX на Android:** перерисовка карты 144×144 каждый кадр на слабом Android GPU приведёт к лагам. Решение: viewport culling (отрисовка только видимых изометрических тайлов в камере) + кэширование слоёв ландшафта + touch pan/pinch-to-zoom.
5. **Безопасность мультиплеера и боёв:** клиент не может вычислять урон, лут или перемещение авторитетно. Все ходы на карте и в гексагональном бою проверяются и рассчитываются на сервере (Worker + Durable Object).
