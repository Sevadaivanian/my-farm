# API SPECIFICATION — CROWN OF REALMS

Базовый URL Worker: `https://small-block-af75.sevadaivanian.workers.dev`

## Общие правила всех endpoint'ов
1. Игровые и пользовательские запросы проверяют `Authorization: Bearer <sessionToken>` или `X-Telegram-Init-Data` (HMAC-SHA256 `WebAppData`).
2. Все мутации требуют `requestId` (идемпотентность) и проверяют:
   - принадлежность пользователя партии (`game_players.user_id`),
   - текущий активный ход (`games.current_turn_seat`),
   - допустимость действия, ресурсы, очки движения и правила боя.
3. Обновление состояния выполняется атомарно в Durable Object `MatchRoom` с фиксацией события в `game_events` и сохранением снимка в `game_state`.

---

## Группы API

### Authentication & Players
- `GET /api/health` — статус сервиса, версия, серверное время.
- `POST /api/auth/telegram` — верификация `initData`, создание/обновление записи в `users`, выдача сессионного токена (`user_sessions`).
- `GET /api/players/me` — профиль игрока, статистика, достижения (`achievements`).

### Maps & Static Catalog
- `GET /api/catalog` — 8 фракций, 112 существ, 28 навыков, заклинания, артефакты, сценарии, кампании.
- `GET /api/maps/:mapId/chunk?z=0&yStart=0&yEnd=36` — пакетная загрузка тайлов карты.

### Games & Multiplayer Rooms
- `GET /api/games` — список активных и завершённых партий игрока (для продолжения после перезапуска Telegram).
- `POST /api/games/create` — создание одиночного сценария, кампании, случайной карты или мультиплеерной комнаты (до 8 мест).
- `POST /api/games/:gameId/join` — вступление в комнату по коду/приглашению, выбор фракции.
- `POST /api/games/:gameId/start` — генерация/инициализация карты, городов, стартовых героев и передача управления в `MatchRoom`.
- `GET /api/games/:gameId/state` — получение актуального состояния с проекцией тумана войны для текущего игрока.
- `POST /api/games/:gameId/turn/end` — завершение хода (передача хода следующему живому игроку или запуск хода ИИ).
- `POST /api/games/:gameId/surrender` — сдача партии.

### Heroes, Armies & Movement
- `POST /api/games/:gameId/heroes/move` — `{ heroId, path: [{x,y,z}], requestId }` — серверная валидация пути A*, списание очков движения, открытие тумана войны, взаимодействие с объектами.
- `POST /api/games/:gameId/heroes/levelup` — выбор вторичного навыка при повышении уровня.
- `POST /api/games/:gameId/armies/transfer` — перемещение/разделение отрядов между героями или гарнизоном города.

### Cities & Resources
- `POST /api/games/:gameId/cities/build` — `{ cityId, buildingId, requestId }` (не более 1 постройки за день в городе).
- `POST /api/games/:gameId/cities/recruit` — `{ cityId, creatureId, count, requestId }`.
- `POST /api/games/:gameId/cities/upgrade-stack` — улучшение отряда до улучшенной формы при наличии улучшенного жилища.
- `POST /api/games/:gameId/market/trade` — обмен 7 ресурсов по рыночному курсу с учётом количества рынков.

### Battles, Spells & Artifacts
- `POST /api/games/:gameId/battles/action` — `{ battleId, action: { type: 'move'|'attack'|'shoot'|'wait'|'defend'|'cast'|'catapult', ... }, requestId }`.
- `POST /api/games/:gameId/spells/cast-adventure` — заклинания приключенческой карты (городской портал, разведка и т.д.).
- `POST /api/games/:gameId/artifacts/equip` — экипировка/снятие артефакта и проверка сборки комбинационных комплектов.
