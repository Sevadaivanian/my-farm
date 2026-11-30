# Crown of Realms — Пошаговая фэнтезийная стратегия (Telegram Mini App)

Полноценная пошаговая стратегия для мобильного Telegram Mini App (GitHub Pages + Cloudflare Workers TypeScript + Cloudflare D1 + Durable Objects `MatchRoom`).

## Реализованные системы

- **8 оригинальных фракций и 16 шаблонов героев**: Астерион, Сильванский союз, Империя Мортис, Горное братство, Солнечная держава, Пепельный легион, Северные кланы, Морская конфедерация ([shared/core/factions.js](shared/core/factions.js)).
- **112 сбалансированных вариантов существ** (8 фракций × 7 уровней × 2 формы) с расчётом боевого рейтинга ([shared/core/creatures.js](shared/core/creatures.js)).
- **Города, строительство и 7 ресурсов**: 1 здание за день в городе, дерево зависимостей, найм, улучшение отрядов, рынок обмена ([shared/core/buildings.js](shared/core/buildings.js), [shared/core/resources.js](shared/core/resources.js), [shared/engine/city_economy.js](shared/engine/city_economy.js)).
- **28 вторичных навыков** (3 ранга), **4 школы магии × 5 уровней заклинаний**, **артефакты и комплекты** ([shared/core/skills.js](shared/core/skills.js), [shared/core/spells.js](shared/core/spells.js), [shared/core/artifacts.js](shared/core/artifacts.js)).
- **Приключенческая карта и A* поиск пути**: `36×36` .. `144×144`, поверхность + подземелье, туман войны, порталы, шахты, артефакты ([shared/engine/map_generator.js](shared/engine/map_generator.js), [shared/engine/pathfinding.js](shared/engine/pathfinding.js)).
- **Тактический гексагональный бой (`15×11`)**: инициатива, рукопашная/стрельба, контратаки, ожидание, защита, заклинания, осады стен и башен, воспроизводимый лог боя ([shared/engine/hex_battle.js](shared/engine/hex_battle.js)).
- **ИИ и сценарии**: 4 уровня сложности, соблюдение тумана войны ([shared/engine/ai_engine.js](shared/engine/ai_engine.js), [shared/engine/scenarios.js](shared/engine/scenarios.js)).
- **Сервер и мультиплеер до 8 игроков**: TypeScript Worker + Durable Object `MatchRoom` + HMAC-SHA256 `initData` + D1 миграция `0010_crown_of_realms.sql` ([worker/src/index.ts](worker/src/index.ts), [worker/src/durable_objects/MatchRoom.ts](worker/src/durable_objects/MatchRoom.ts)).
- **Мобильный интерфейс**: HTML5 Canvas 2D изометрическая карта с pan/zoom и гексагональный бой ([index.html](index.html), [styles.css](styles.css), [js/main.js](js/main.js)).

## Проверка и тесты

```powershell
npm test
```

## Документация

- [PROJECT_AUDIT.md](PROJECT_AUDIT.md)
- [GAME_DESIGN_DOCUMENT.md](GAME_DESIGN_DOCUMENT.md)
- [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)
- [API_SPECIFICATION.md](API_SPECIFICATION.md)
- [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)
- [GAME_BALANCE.md](GAME_BALANCE.md)
- [SECURITY.md](SECURITY.md)
