# TESTING REPORT — TRADE EMPIRE

## Инструменты и среда

- Runtime: `Node.js v24.21.0`
- Встроенный test runner: `node --test`
- База данных в тестах: реальный SQLite (`node:sqlite` `DatabaseSync(':memory:')`) с применением миграции [worker/migrations/0009_trade_empire.sql](worker/migrations/0009_trade_empire.sql)
- Криптография: `WebCrypto` (`crypto.subtle`) для реальной подписи `Telegram.WebApp.initData` по алгоритму HMAC-SHA256 (`WebAppData`)

---

## Выполненные проверки

### 1. Синтаксическая проверка ES-модулей (`node --check`)
- `shared/trade_economy.js` — exit code 0
- `worker/src/index.js` — exit code 0
- `js/trade_api.js` — exit code 0
- `js/main.js` — exit code 0

### 2. Автоматический тест-сьют ([tests/trade_empire.test.mjs](tests/trade_empire.test.mjs))
Команда: `node --test tests/trade_empire.test.mjs` — **3/3 тестов пройдено (0 ошибок, 0 пропусков)**:

1. **Economy config integrity and balance invariants** (`pass`):
   - Проверка всех 11 ресурсов (`basePrice > 0`, `weight > 0`).
   - Проверка всех 8 предприятий (`buildCost >= 0`, `upgradeBaseCoins > 0`, `maxLevel >= 1`).
   - Проверка всех 11 рецептов (`outputValue > inputValue`, валидные входы/выходы и длительности).
   - Проверка 4 территорий, 4 маршрутов, 4 уровней контрактов, заданий, регионального проекта, формул XP, улучшения склада и 10-минутного спроса.
2. **DOM IDs referenced in `js/main.js` exist in `index.html`** (`pass`):
   - Проверка соответствия всех `document.getElementById(...)` в [js/main.js](js/main.js) реальным элементам в [index.html](index.html).
3. **Worker API full gameplay lifecycle, security, and edge cases** (`pass`):
   - `/api/health`, `/api/config`
   - Отклонение неавторизованных и подделанных `initData` (`401`)
   - Авторегистрация и стартовый баланс/склад/здания/контракты
   - Защита от отрицательного баланса и недоступных построек (`400`)
   - Постройка и апгрейд предприятий
   - Запуск производства, запрет раннего сбора (`400`), оффлайн-завершение и сбор
   - Защита от переполнения склада при запуске и сборе (`400`), апгрейд склада и успешный сбор
   - Продажа на рынке и проверка идемпотентности по `requestId` (отсутствие двойного списания/начисления)
   - Выполнение контракта и генерация нового контракта
   - Запуск торгового каравана, запрет раннего сбора (`400`), сбор прибыли после прибытия
   - Расширение территории
   - Получение награды за задание и блокировка повторного клейма (`400`)
   - Вклад в региональный проект
   - Создание и получение списка союзов
   - Все 5 категорий `/api/leaderboards`
