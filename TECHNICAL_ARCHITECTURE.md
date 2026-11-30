# TECHNICAL ARCHITECTURE — CROWN OF REALMS

## 1. Общая схема

```text
[Telegram Mini App (Android/iOS/Desktop)]
   │  HTML5 + CSS3 + ES2022 Modules
   │  Canvas 2D (Isometric Map + Hex Battle) + Mobile HUD
   ▼  HTTPS + X-Telegram-Init-Data
[Cloudflare Worker (TypeScript) — worker/src/index.ts]
   ├── Auth & Session Middleware (HMAC-SHA256 WebAppData)
   ├── Static Catalog & Scenarios API (D1)
   └── Match Orchestration ──► [Durable Object: MatchRoom]
                                  ├── Authoritative Turn State
                                  ├── Fog of War Projection per Player
                                  ├── Hex Battle Engine
                                  ├── AI Turn Engine
                                  └── Snapshot & Event Persistence (D1)
```

---

## 2. Клиент (GitHub Pages)

- **Точка входа:** `index.html` с подключением `https://telegram.org/js/telegram-web-app.js`.
- **Рендеринг карты (`js/render/iso_map_renderer.js`):** HTML5 Canvas 2D с изометрической проекцией, кэшированием тайловых чанков, viewport culling и жестовым управлением (pan одним пальцем, pinch-to-zoom, тап по клетке для предпросмотра пути).
- **Рендеринг тактического боя (`js/render/hex_battle_renderer.js`):** Canvas 2D гексагональная сетка `15×11`, подсветка доступных гексов, дальность выстрела, препятствия и осадные укрепления.
- **Интерфейс города и героя:** мобильные полноэкранные панели с крупными кнопками (минимум 44×44 px touch target), портретная ориентация по умолчанию с поддержкой альбомной.
- **Общее ядро (`shared/`):** детерминированные формулы (стоимость движения, A* поиск пути, формулы урона, 112 существ, 28 навыков, заклинания, артефакты, здания), используемые как сервером для авторитетных расчётов, так и клиентом для UI-подсказок (предпросмотр маршрута, оценка урона).

---

## 3. Сервер (Cloudflare Workers + TypeScript + D1 + Durable Objects)

- **Cloudflare Worker (`worker/src/index.ts`):**
  - Валидация `initData` и выдача/проверка пользовательских сессий (`user_sessions`).
  - Создание/поиск партий, загрузка статических справочников, сохранение/загрузка партий из D1.
  - Проксирование активных игровых действий в соответствующий экземпляр Durable Object `MatchRoom`.
- **Durable Object `MatchRoom` (`worker/src/durable_objects/MatchRoom.ts`):**
  - Гарантирует строгую последовательность ходов (исключает race conditions и одновременную модификацию состояния).
  - Выполняет расчёт перемещения (A* с проверкой очков движения), захвата объектов, строительства (1 здание в день), найма, тактического боя, применения магии и хода ИИ.
  - Проецирует состояние для каждого игрока с учётом **тумана войны** (клиент не получает скрытые позиции врагов).
  - После каждого значимого действия сохраняет инкрементные события в `game_events` и версионированный снимок в `game_state` (D1).
