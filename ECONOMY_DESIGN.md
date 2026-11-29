# ECONOMY DESIGN — TRADE EMPIRE

Единый источник правды: [shared/trade_economy.js](shared/trade_economy.js).

---

## 1. Стартовые параметры (`INITIAL_SETTLEMENT`)

- Монеты: `1200`
- Самоцветы: `10`
- Вместимость склада: `50` ед. веса
- Слоты торговых маршрутов: `1` (увеличивается до `2` при открытии `deep_harbor`)
- Начальный инвентарь: `wood: 6`, `grain: 2`
- Начальное здание: `sawmill` (уровень 1)

---

## 2. Ресурсы (11 позиций)

| ID | Название | Категория | Базовая цена | Вес | Мин. ур. |
|---|---|---|---|---|---|
| `wood` | Древесина | raw | 10 | 1 | 1 |
| `stone` | Камень | raw | 16 | 2 | 1 |
| `iron_ore` | Железная руда | raw | 22 | 2 | 2 |
| `grain` | Зерно | raw | 12 | 1 | 1 |
| `planks` | Доски | intermediate | 32 | 2 | 1 |
| `iron_ingot` | Железные слитки | intermediate | 68 | 2 | 2 |
| `flour` | Мука | intermediate | 36 | 1 | 1 |
| `bread` | Хлеб | finished | 95 | 1 | 1 |
| `furniture` | Мебель | finished | 140 | 3 | 2 |
| `tools` | Инструменты | finished | 155 | 2 | 2 |
| `metalware` | Металлические изделия | finished | 185 | 2 | 3 |

---

## 3. Предприятия (8) и производственные цепочки (11 рецептов)

- **Лесопилка (`sawmill`)**: `extract_wood` (0 → 4 `wood`, 20с, 4 XP), `make_planks` (2 `wood` → 1 `planks`, 35с, 7 XP)
- **Каменоломня (`quarry`)**: `extract_stone` (0 → 3 `stone`, 25с, 5 XP)
- **Мельница (`mill`)**: `extract_grain` (0 → 4 `grain`, 20с, 4 XP), `make_flour` (2 `grain` → 1 `flour`, 30с, 7 XP)
- **Пекарня (`bakery`)**: `make_bread` (2 `flour` → 1 `bread`, 45с, 12 XP)
- **Железная шахта (`iron_mine`)**: `extract_iron` (0 → 3 `iron_ore`, 35с, 8 XP)
- **Металлургический завод (`smelter`)**: `make_ingot` (2 `iron_ore` → 1 `iron_ingot`, 50с, 14 XP), `make_metalware` (2 `iron_ingot` → 1 `metalware`, 75с, 22 XP)
- **Мебельная фабрика (`furniture_factory`)**: `make_furniture` (3 `planks` → 1 `furniture`, 60с, 18 XP)
- **Мастерская (`workshop`)**: `make_tools` (1 `planks` + 1 `iron_ingot` → 1 `tools`, 65с, 20 XP)

Все рецепты строго создают положительную добавленную стоимость (`outputValue > inputValue`). Уровень предприятия сокращает длительность цикла (`speedFactor = max(0.55, 1 - (level - 1) * 0.1)`) и расширяет очередь предприятия до `level` слотов.

---

## 4. Рынок, контракты и торговые маршруты

- **Рыночный спрос (`getMarketDemand`)**: детерминированный по 10-минутным UTC-блокам:
  - `high`: ×1.25
  - `normal`: ×1.00
  - `low`: ×0.80
- **Контракты (`CONTRACT_TIERS`)**: `small` (×1.35, 20 XP), `medium` (×1.50, 40 XP), `large` (×1.65, 75 XP, 1 gem), `special` (×1.85, 120 XP, 2 gems).
- **Торговые маршруты (`TRADE_ROUTES`)**:
  - `local_market`: 30с, ×1.25, мин. ур. 1, 10 XP
  - `neighbor_city`: 90с, ×1.45, мин. ур. 2, 25 XP
  - `coastal_port`: 180с, ×1.70, мин. ур. 3, 45 XP
  - `distant_region`: 300с, ×2.00, мин. ур. 5, 80 XP
- **Улучшение склада (`getWarehouseUpgradeCost`)**: добавляет `+25` к вместимости за `200 + step * 180` монет, `2 + step * 2` досок и `2 + step` камня.
