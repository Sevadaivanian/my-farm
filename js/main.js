import { fetchLeaderboard, fetchReferralInfo } from './api.js?v=20261129b';
import {
  ACHIEVEMENTS,
  ALL_SELLABLE_ORDER,
  COLLECTIONS,
  CROPS,
  CROP_ORDER,
  EXTRA_ITEMS,
  FERTILIZER_PRICE,
  QUEST_TEMPLATES,
  RECIPES,
  WATERING_CAN_PRICE,
  XP_REWARDS,
  getCropSvg,
  getItemIconHtml,
  getItemName,
  getItemSellPrice,
  xpForLevel,
} from './crops.js?v=20261129b';
import { FarmGame } from './game.js?v=20261129b';
import { sound } from './sound.js?v=20261129b';
import { telegram } from './telegram.js?v=20261129b';

const game = new FarmGame();

const els = {
  levelLabel: document.getElementById('level-label'),
  xpBarFill: document.getElementById('xp-bar-fill'),
  xpBarText: document.getElementById('xp-bar-text'),
  coinsValue: document.getElementById('coins-value'),
  gemsValue: document.getElementById('gems-value'),
  plotsGrid: document.getElementById('plots-grid'),
  warehouseItems: document.getElementById('warehouse-items'),
  warehouseExtras: document.getElementById('warehouse-extras'),
  readyBadge: document.getElementById('ready-badge'),
  ordersDot: document.getElementById('orders-dot'),
  questsDot: document.getElementById('quests-dot'),
  collectionsDot: document.getElementById('collections-dot'),
  chickenBadge: document.getElementById('chicken-badge'),
  appleBadge: document.getElementById('apple-badge'),
  mapHouseDot: document.getElementById('map-house-dot'),
  mapFieldsDot: document.getElementById('map-fields-dot'),
  mapHouseStatus: document.getElementById('map-house-status'),
  mapAppleStatus: document.getElementById('map-apple-status'),
  mapFieldsStatus: document.getElementById('map-fields-status'),
  mapAnimalsStatus: document.getElementById('map-animals-status'),
  mapBakeryStatus: document.getElementById('map-bakery-status'),
  mapBarnStatus: document.getElementById('map-barn-status'),
  navFieldsDot: document.getElementById('nav-fields-dot'),
  navAnimalsDot: document.getElementById('nav-animals-dot'),
  navBakeryDot: document.getElementById('nav-bakery-dot'),
  navBarnDot: document.getElementById('nav-barn-dot'),
  animalsList: document.getElementById('animals-list'),
  bakeryList: document.getElementById('bakery-list'),
  barnList: document.getElementById('barn-list'),
  soundBtn: document.getElementById('btn-sound'),
  weatherPill: document.getElementById('weather-pill'),
  weatherPillFields: document.getElementById('weather-pill-fields'),
  weatherRain: document.getElementById('weather-rain'),
  onboardingBanner: document.getElementById('onboarding-banner'),
  onboardingStepLabel: document.getElementById('onboarding-step-label'),
  onboardingText: document.getElementById('onboarding-text'),
  onboardingClose: document.getElementById('onboarding-close'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  modalClose: document.getElementById('modal-close'),
  fxLayer: document.getElementById('fx-layer'),
  toastContainer: document.getElementById('toast-container'),
};

let activeTab = 'map';
let activeModalType = null;
let pendingPlotIndex = null;

function formatTime(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function showToast(text) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = text;
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 2200);
}

function spawnFloatingFx(text, targetEl) {
  const rect = targetEl
    ? targetEl.getBoundingClientRect()
    : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0 };
  const fx = document.createElement('div');
  fx.className = 'floating-fx';
  fx.textContent = text;
  fx.style.left = `${rect.left + rect.width / 2}px`;
  fx.style.top = `${rect.top + 14}px`;
  els.fxLayer.appendChild(fx);
  setTimeout(() => fx.remove(), 1100);
}

function switchTab(tabName) {
  activeTab = tabName;
  sound.playClick();
  document.querySelectorAll('.screen-view').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `screen-${tabName}`);
  });
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabName);
  });
  updateTutorialSpotlight();
}

function renderHUD() {
  const { level, xp, coins, gems, soundEnabled } = game.state;
  const needed = xpForLevel(level);
  const pct = Math.min(100, Math.round((xp / needed) * 100));

  els.levelLabel.textContent = `Уровень ${level}`;
  els.xpBarFill.style.width = `${pct}%`;
  els.xpBarText.textContent = `${xp} / ${needed} Опыт`;
  els.coinsValue.textContent = String(coins);
  els.gemsValue.textContent = String(gems || 0);
  els.soundBtn.textContent = soundEnabled !== false ? '🔊' : '🔇';

  const now = Date.now();
  const readyCount = game.state.plots.filter((p) => game.getPlotStatus(p, now).status === 'ready').length;
  els.readyBadge.hidden = readyCount === 0;
  if (readyCount > 0) els.readyBadge.textContent = String(readyCount);

  const weatherType = game.getWeatherType(now);
  els.weatherRain.hidden = weatherType !== 'rain';
  const wClass = `weather-pill ${weatherType === 'rain' ? 'is-rain' : weatherType === 'rainbow' ? 'is-rainbow' : ''}`;
  const wText =
    weatherType === 'rain'
      ? `🌧️ Дождь (${formatTime(game.state.weather.endsAt - now)})`
      : weatherType === 'rainbow'
        ? `🌈 Радуга ×2 XP (${formatTime(game.state.weather.endsAt - now)})`
        : '☀️ Ясно';
  [els.weatherPill, els.weatherPillFields].forEach((p) => {
    if (!p) return;
    p.className = wClass;
    p.textContent = wText;
  });

  const obStep = game.state.onboardingStep || 0;
  const obTips = [
    'Откройте «🌱 Грядки» и посадите первые семена на свободную грядку!',
    'Полейте растущую грядку 💧 — она созреет в 2 раза быстрее!',
    'Соберите созревший урожай кнопкой «Собрать готовое»!',
    'Загляните в «🏭 Пекарня» — там можно готовить блюда и сдавать заказы!',
  ];
  if (obStep < 4) {
    els.onboardingStepLabel.textContent = `Обучение · Шаг ${obStep + 1}/4`;
    els.onboardingText.textContent = obTips[obStep];
    els.onboardingBanner.hidden = false;
  } else {
    els.onboardingBanner.hidden = true;
  }
}

function renderMapHub() {
  const now = Date.now();
  const plots = game.state.plots;
  const readyPlots = plots.filter((p) => game.getPlotStatus(p, now).status === 'ready').length;
  const growingPlots = plots.filter((p) => game.getPlotStatus(p, now).status === 'growing').length;

  els.mapFieldsStatus.textContent =
    readyPlots > 0 ? `Готово: ${readyPlots}!` : `${growingPlots}/${plots.length} растут`;
  els.mapFieldsDot.hidden = readyPlots === 0;
  els.navFieldsDot.hidden = readyPlots === 0;

  const questReady =
    game.hasClaimableQuest() ||
    game.canClaimDailyStreak(now) ||
    game.hasClaimableAchievement() ||
    game.isStoryQuestReady();
  els.questsDot.hidden = !questReady;
  els.mapHouseDot.hidden = !questReady;
  els.mapHouseStatus.textContent = questReady ? 'Есть награда!' : `Котик ур. ${game.state.catLevel || 0}`;

  const applesReady = game.canHarvestApples(now);
  els.appleBadge.hidden = !applesReady;
  els.mapAppleStatus.textContent = applesReady ? 'Спелые яблоки!' : formatTime(game.getAppleRemainingMs(now));

  const chSt = game.getChickenStatus(now);
  const cwSt = game.getCowStatus(now);
  const shSt = game.getSheepStatus(now);
  const animalReady = chSt.status === 'ready' || cwSt.status === 'ready' || shSt.status === 'ready';
  els.chickenBadge.hidden = !animalReady;
  els.navAnimalsDot.hidden = !animalReady;
  els.mapAnimalsStatus.textContent = animalReady
    ? 'Продукция готова!'
    : chSt.status === 'laying'
      ? `Курочка: ${formatTime(chSt.remainingMs)}`
      : 'Покормить скот';

  const orderReady = game.hasReadyOrder();
  els.ordersDot.hidden = !orderReady;
  els.navBakeryDot.hidden = !orderReady;
  els.mapBakeryStatus.textContent = orderReady ? 'Заказ готов!' : `${game.state.orders.length} заказа`;

  const colReady = game.hasReadyCollection();
  els.collectionsDot.hidden = !colReady;
  els.navBarnDot.hidden = !colReady;
  els.mapBarnStatus.textContent = `${game.getBarnUsed()} / ${game.state.barnCapacity || 60}`;
}

function renderPlots() {
  const now = Date.now();
  els.plotsGrid.innerHTML = '';

  game.state.plots.forEach((plot, index) => {
    const info = game.getPlotStatus(plot, now);
    const card = document.createElement('div');
    card.className = `plot-card ${info.status === 'ready' ? 'is-ready' : ''}`;
    card.dataset.plotIndex = String(index);

    const soil = document.createElement('div');
    soil.className = 'plot-soil';

    if (info.status === 'empty') {
      soil.innerHTML = `
        <div class="plot-empty-inner">
          <div class="plot-plus-badge">+</div>
          <div class="plot-empty-label">Свободная<br/>грядка</div>
        </div>
      `;
    } else {
      const crop = CROPS[plot.cropId];
      const stage = info.status === 'growing' && info.progress < 0.45 ? 'seedling' : 'mature';
      const cropSvg = getCropSvg(crop.id, stage);
      const pct = Math.round(info.progress * 100);

      const waterHtml =
        info.status === 'growing' && !plot.watered ? '<span class="plot-water-tag">💧 Полить</span>' : '';
      const fertHtml =
        info.status === 'growing' && (game.state.fertilizers || 0) > 0
          ? `<button class="plot-fert-btn" type="button" data-fert-plot="${index}" title="Ускорить удобрением">🧪 ×${game.state.fertilizers}</button>`
          : '';

      const pillHtml =
        info.status === 'ready'
          ? '<div class="plot-status-pill ready">✨ Готово! Собрать</div>'
          : `
            <div class="plot-status-pill">
              <span class="plot-pill-left">
                ${getCropSvg(crop.id, 'mature')}
                <span>${crop.name}</span>
              </span>
              <span class="plot-pill-timer" data-timer-plot="${index}">🕒 ${formatTime(info.remainingMs)}</span>
            </div>
            <div class="plot-progress-track">
              <div class="plot-progress-fill" data-progress-plot="${index}" style="width: ${pct}%"></div>
            </div>
          `;

      soil.innerHTML = `
        ${fertHtml}
        ${waterHtml}
        <div class="plot-crops-row">
          <div class="plot-crop-item">${cropSvg}</div>
          <div class="plot-crop-item">${cropSvg}</div>
          <div class="plot-crop-item">${cropSvg}</div>
        </div>
        ${pillHtml}
      `;
    }

    card.appendChild(soil);
    const fertBtn = soil.querySelector(`[data-fert-plot="${index}"]`);
    if (fertBtn) {
      fertBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = game.applyFertilizer(index);
        if (res.ok) {
          spawnFloatingFx('🧪 Мгновенно!', card);
          showToast('Урожай созрел!');
        } else {
          showToast(res.reason);
        }
      });
    }

    card.addEventListener('click', () => handlePlotTap(index, card));
    els.plotsGrid.appendChild(card);
  });

  const nextPlotCost = game.getNextPlotCost();
  const totalCards = game.state.plots.length + (nextPlotCost !== null ? 1 : 0);
  els.plotsGrid.classList.toggle('is-compact', totalCards > 4);

  if (nextPlotCost !== null) {
    const buyCard = document.createElement('div');
    buyCard.className = 'plot-card is-buyable';
    buyCard.innerHTML = `
      <div class="plot-soil">
        <div class="plot-empty-inner">
          <div class="plot-plus-badge">+</div>
          <div class="plot-empty-label">Новая грядка</div>
          <div class="plot-buy-price">🪙 ${nextPlotCost}</div>
        </div>
      </div>
    `;
    buyCard.addEventListener('click', () => {
      const res = game.unlockNextPlot();
      if (res.ok) {
        spawnFloatingFx('🌱 +1 грядка!', buyCard);
        showToast(`Открыта грядка #${game.state.plots.length}!`);
      } else {
        showToast(`${res.reason} (нужно ${nextPlotCost} 🪙)`);
      }
    });
    els.plotsGrid.appendChild(buyCard);
  }
}

function renderWarehouse() {
  els.warehouseItems.innerHTML = '';
  for (const cropId of CROP_ORDER) {
    const crop = CROPS[cropId];
    const count = game.state.inventory[cropId] || 0;
    const locked = game.state.level < crop.unlockLevel;

    const slot = document.createElement('div');
    slot.className = `warehouse-slot ${locked ? 'is-locked' : ''}`;
    slot.title = locked ? `${crop.name} (с ${crop.unlockLevel} ур.)` : `${crop.name}: ${count} шт.`;
    slot.innerHTML = `
      ${getCropSvg(cropId, 'mature')}
      <span class="warehouse-count">×${count}</span>
    `;
    slot.addEventListener('click', () => {
      if (count > 0) openSellModal();
      else openShopModal();
    });
    els.warehouseItems.appendChild(slot);
  }

  els.warehouseExtras.innerHTML = '';
  for (const key of Object.keys(EXTRA_ITEMS)) {
    const count = game.state.inventory[key] || 0;
    if (count > 0 || key === 'apple' || key === 'egg') {
      const chip = document.createElement('span');
      chip.className = 'warehouse-extra-chip';
      chip.innerHTML = `${EXTRA_ITEMS[key].icon} <span>×${count}</span>`;
      chip.title = EXTRA_ITEMS[key].name;
      chip.addEventListener('click', openSellModal);
      els.warehouseExtras.appendChild(chip);
    }
  }
}

function renderAnimalsScreen() {
  const now = Date.now();
  els.animalsList.innerHTML = '';

  const animals = [
    {
      key: 'chicken',
      name: 'Курочка',
      icon: '🐔',
      status: game.getChickenStatus(now),
      feedLabel: `Покормить (1 🥕)`,
      canFeed: (game.state.inventory.carrot || 0) >= 1,
      haveFeed: `Моркови на складе: ${game.state.inventory.carrot || 0}`,
      rewardText: '+2 🥚 Яйца · +15 XP',
      onFeed: () => game.feedChicken(),
      onCollect: () => game.collectEggs(),
    },
    {
      key: 'cow',
      name: 'Коровка (с 2 ур.)',
      icon: '🐄',
      status: game.getCowStatus(now),
      feedLabel: `Покормить (2 🌾)`,
      canFeed: (game.state.inventory.wheat || 0) >= 2,
      haveFeed: `Пшеницы на складе: ${game.state.inventory.wheat || 0}`,
      rewardText: '+2 🥛 Молока · +25 XP',
      onFeed: () => game.feedCow(),
      onCollect: () => game.collectMilk(),
    },
    {
      key: 'sheep',
      name: 'Овечка (с 3 ур.)',
      icon: '🐑',
      status: game.getSheepStatus(now),
      feedLabel: `Покормить (2 🥔)`,
      canFeed: (game.state.inventory.potato || 0) >= 2,
      haveFeed: `Картофеля на складе: ${game.state.inventory.potato || 0}`,
      rewardText: '+2 🧶 Шерсти · +30 XP',
      onFeed: () => game.feedSheep(),
      onCollect: () => game.collectWool(),
    },
  ];

  for (const a of animals) {
    const st = a.status;
    const row = document.createElement('div');
    row.className = `modal-item-row ${st.status === 'locked' ? 'locked' : ''}`;
    let sub = a.rewardText;
    if (st.status === 'locked') sub = 'Откроется на следующем уровне';
    else if (st.status === 'hungry') sub = `${a.rewardText} · ${a.haveFeed}`;
    else if (st.status === 'ready') sub = 'Продукция готова к сбору!';
    else sub = `Готово через 🕒 ${formatTime(st.remainingMs)}`;

    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${a.icon}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${a.name}</div>
        <div class="modal-item-sub">${sub}</div>
      </div>
      <div class="modal-actions"></div>
    `;

    const actions = row.querySelector('.modal-actions');
    if (st.status === 'hungry') {
      const btn = document.createElement('button');
      btn.className = 'pill-btn blue';
      btn.disabled = !a.canFeed;
      btn.textContent = a.feedLabel;
      btn.addEventListener('click', () => {
        const res = a.onFeed();
        if (!res.ok) showToast(res.reason);
      });
      actions.appendChild(btn);
    } else if (st.status === 'ready') {
      const btn = document.createElement('button');
      btn.className = 'pill-btn green';
      btn.textContent = 'Собрать';
      btn.addEventListener('click', () => {
        const res = a.onCollect();
        if (res.ok && res.dropped) showToast(`✨ Найдено: ${res.dropped.icon} ${res.dropped.name}!`);
      });
      actions.appendChild(btn);
    } else if (st.status !== 'locked') {
      const gemBtn = document.createElement('button');
      gemBtn.className = 'pill-btn orange';
      gemBtn.disabled = (game.state.gems || 0) < 1;
      gemBtn.textContent = '⚡ Ускорить (1 💎)';
      gemBtn.addEventListener('click', () => {
        const res = game.speedUpAnimalWithGem(a.key);
        if (!res.ok) showToast(res.reason);
      });
      actions.appendChild(gemBtn);
    }

    els.animalsList.appendChild(row);
  }
}

function renderBakeryScreen() {
  els.bakeryList.innerHTML = '';

  const ordHead = document.createElement('div');
  ordHead.className = 'section-subhead';
  ordHead.textContent = '📋 Заказы соседей';
  els.bakeryList.appendChild(ordHead);

  game.state.orders.forEach((order) => {
    const canFulfill = game.canFulfillOrder(order);
    const reqText = Object.entries(order.requirements)
      .map(([id, qty]) => `${getItemName(id)}: ${game.state.inventory[id] || 0}/${qty}`)
      .join(' · ');

    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🧑‍🌾</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${order.customer}</div>
        <div class="modal-item-sub">${reqText}</div>
        <div class="modal-item-sub">Награда: <b>+${order.rewardCoins} 🪙</b> и <b>+${order.rewardXp} XP</b></div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = canFulfill ? 'pill-btn green' : 'pill-btn orange';
    btn.disabled = !canFulfill;
    btn.textContent = canFulfill ? 'Выполнить' : 'Мало товара';
    btn.addEventListener('click', () => {
      const res = game.fulfillOrder(order.id);
      if (res.ok) {
        showToast(`Заказ выполнен! +${res.rewardCoins} 🪙`);
        if (res.leveledUp) showToast(`🎉 Новый уровень ${game.state.level}!`);
      }
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.bakeryList.appendChild(row);
  });

  const recHead = document.createElement('div');
  recHead.className = 'section-subhead';
  recHead.textContent = '🍳 Пекарня и переработка';
  els.bakeryList.appendChild(recHead);

  for (const recipe of RECIPES) {
    const can = game.canCraft(recipe.id);
    const ingText = Object.entries(recipe.ingredients)
      .map(([id, qty]) => `${getItemName(id)}: ${game.state.inventory[id] || 0}/${qty}`)
      .join(' · ');

    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${recipe.icon}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${recipe.name}</div>
        <div class="modal-item-sub">${ingText} · Продажа: <b>${recipe.sellPrice} 🪙</b></div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = can ? 'pill-btn green' : 'pill-btn orange';
    btn.disabled = !can;
    btn.textContent = can ? 'Приготовить' : 'Нет продуктов';
    btn.addEventListener('click', () => {
      const res = game.craftRecipe(recipe.id);
      if (res.ok) showToast(`Приготовлено: ${recipe.name}!`);
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.bakeryList.appendChild(row);
  }
}

function renderBarnScreen() {
  els.barnList.innerHTML = '';

  const used = game.getBarnUsed();
  const cap = game.state.barnCapacity || 60;
  const upgCost = game.getBarnUpgradeCost();

  const capRow = document.createElement('div');
  capRow.className = 'modal-item-row';
  capRow.innerHTML = `
    <div class="modal-item-icon"><span class="emoji-item-icon">📦</span></div>
    <div class="modal-item-info">
      <div class="modal-item-title">Вместимость амбара: ${used} / ${cap}</div>
      <div class="modal-item-sub">Расширьте амбар на +30 мест для больших запасов</div>
    </div>
    <div class="modal-actions"></div>
  `;
  const upgBtn = document.createElement('button');
  upgBtn.className = 'pill-btn blue';
  upgBtn.disabled = game.state.coins < upgCost;
  upgBtn.textContent = `Расширить (${upgCost} 🪙)`;
  upgBtn.addEventListener('click', () => {
    const res = game.upgradeBarn();
    if (res.ok) showToast(`Амбар расширен до ${res.capacity} мест!`);
  });
  capRow.querySelector('.modal-actions').appendChild(upgBtn);
  els.barnList.appendChild(capRow);

  const colHead = document.createElement('div');
  colHead.className = 'section-subhead';
  colHead.textContent = '🧺 Коллекции находок';
  els.barnList.appendChild(colHead);

  for (const col of COLLECTIONS) {
    const ready = game.canExchangeCollection(col.id);
    const itemsHtml = col.items
      .map((item) => {
        const cnt = game.state.collections?.[item.id] || 0;
        return `<span style="opacity:${cnt > 0 ? 1 : 0.45};margin-right:6px;">${item.icon}×${cnt}</span>`;
      })
      .join('');
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🧺</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${col.name}</div>
        <div class="modal-item-sub">${itemsHtml}</div>
        <div class="modal-item-sub">Награда: +${col.rewardCoins} 🪙 · +${col.rewardXp} XP · +${col.rewardFertilizer} 🧪</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = ready ? 'pill-btn green' : 'pill-btn orange';
    btn.disabled = !ready;
    btn.textContent = ready ? 'Обменять!' : 'Соберите все';
    btn.addEventListener('click', () => {
      const res = game.exchangeCollection(col.id);
      if (res.ok) showToast(`Коллекция обменена! +${col.rewardCoins} 🪙`);
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.barnList.appendChild(row);
  }

  const sellHead = document.createElement('div');
  sellHead.className = 'section-subhead';
  sellHead.textContent = '🌾 Запасы на складе';
  els.barnList.appendChild(sellHead);

  const sellAllBtn = document.createElement('button');
  sellAllBtn.className = 'pill-btn green modal-footer-btn';
  sellAllBtn.textContent = 'Продать весь урожай 🪙';
  sellAllBtn.addEventListener('click', () => {
    const res = game.sellAll();
    if (res.ok) showToast(`Продано ${res.totalSold} шт. за ${res.totalEarned} 🪙!`);
    else showToast(res.reason);
  });
  els.barnList.appendChild(sellAllBtn);
}

function updateTutorialSpotlight() {
  document.querySelectorAll('.tut-highlight').forEach((el) => el.classList.remove('tut-highlight'));
  const step = game.state.onboardingStep || 0;
  if (step >= 4 || activeModalType) return;

  let target = null;
  if (step === 0) {
    if (activeTab !== 'fields') {
      target = document.querySelector('.nav-tab[data-tab="fields"]');
    } else {
      const emptyIdx = game.getEmptyPlotIndex();
      target = emptyIdx !== -1
        ? els.plotsGrid.querySelector(`[data-plot-index="${emptyIdx}"]`)
        : document.getElementById('btn-plant');
    }
  } else if (step === 1) {
    if (activeTab !== 'fields') {
      target = document.querySelector('.nav-tab[data-tab="fields"]');
    } else {
      const idx = game.state.plots.findIndex((p) => p.cropId && !p.watered && game.getPlotStatus(p).status === 'growing');
      target = idx !== -1 ? els.plotsGrid.querySelector(`[data-plot-index="${idx}"]`) : null;
    }
  } else if (step === 2) {
    if (activeTab !== 'fields') {
      target = document.querySelector('.nav-tab[data-tab="fields"]');
    } else {
      const readyIdx = game.state.plots.findIndex((p) => game.getPlotStatus(p).status === 'ready');
      target = readyIdx !== -1
        ? els.plotsGrid.querySelector(`[data-plot-index="${readyIdx}"]`)
        : document.getElementById('btn-harvest');
    }
  } else if (step === 3) {
    target = document.querySelector('.nav-tab[data-tab="bakery"]');
  }

  if (target) target.classList.add('tut-highlight');
}

function renderAll() {
  renderHUD();
  renderMapHub();
  renderPlots();
  renderWarehouse();
  renderAnimalsScreen();
  renderBakeryScreen();
  renderBarnScreen();
  updateTutorialSpotlight();
  if (activeModalType) {
    renderActiveModal();
  }
}

function handlePlotTap(index, cardEl) {
  const plot = game.state.plots[index];
  const info = game.getPlotStatus(plot);

  if (info.status === 'empty') {
    openPlantModal(index);
    return;
  }

  if (info.status === 'ready') {
    const res = game.harvestPlot(index);
    if (res.ok) {
      spawnFloatingFx(`+${res.yieldAmount} ур. +${res.xp} XP`, cardEl);
      if (res.dropped) showToast(`✨ Найдено: ${res.dropped.icon} ${res.dropped.name}!`);
      if (res.leveledUp) showToast(`🎉 Новый уровень ${game.state.level}!`);
    }
    return;
  }

  if (info.status === 'growing') {
    if (!plot.watered) {
      const res = game.waterPlot(index);
      if (res.ok) {
        spawnFloatingFx('💧 Быстрее ×2!', cardEl);
        showToast('Грядка полита! Рост ускорен');
      }
    } else {
      const crop = CROPS[plot.cropId];
      showToast(`${crop.name} созреет через ${formatTime(info.remainingMs)}`);
    }
  }
}

function openModal(type, title) {
  sound.playClick();
  activeModalType = type;
  els.modalTitle.textContent = title;
  els.modalBackdrop.hidden = false;
  updateTutorialSpotlight();
  renderActiveModal();
}

function closeModal() {
  activeModalType = null;
  pendingPlotIndex = null;
  els.modalBackdrop.hidden = true;
  updateTutorialSpotlight();
}

function openPlantModal(plotIndex = null) {
  const target = plotIndex !== null ? plotIndex : game.getEmptyPlotIndex();
  if (target === -1) {
    showToast('Все грядки заняты! Соберите урожай или купите новую.');
    return;
  }
  pendingPlotIndex = target;
  openModal('plant', `Посадить на грядку #${target + 1}`);
}

function openShopModal() {
  openModal('shop', 'Магазин семян и улучшений');
}

function openSellModal() {
  openModal('sell', 'Продать со склада');
}

function openQuestsModal() {
  openModal('quests', '🎯 Поручения и задания');
}

function openBonusModal() {
  openModal('bonus', '🎁 Фермерский бонус');
}

function openInviteModal() {
  openModal('invite', '🤝 Пригласить друга');
}

function openCatModal() {
  openModal('cat', '🐱 Котик-помощник');
}

async function openLeaderboardModal() {
  openModal('leaderboard', '🏆 Топ фермеров');
  els.modalBody.innerHTML = '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-title">Загрузка рейтинга...</div></div></div>';
  const players = await fetchLeaderboard();
  if (activeModalType !== 'leaderboard') return;
  els.modalBody.innerHTML = '';

  if (!players) {
    els.modalBody.innerHTML = `
      <div class="modal-item-row">
        <div class="modal-item-icon"><span class="emoji-item-icon">📡</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Сервер ещё не настроен</div>
          <div class="modal-item-sub">Подключите код из папки <code>worker/</code> в Cloudflare.</div>
        </div>
      </div>`;
    return;
  }

  if (players.length === 0) {
    els.modalBody.innerHTML = `
      <div class="modal-item-row">
        <div class="modal-item-icon"><span class="emoji-item-icon">🌱</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Пока никого нет</div>
          <div class="modal-item-sub">Откройте игру в Telegram, чтобы попасть на 1-е место!</div>
        </div>
      </div>`;
    return;
  }

  players.forEach((p, idx) => {
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
    const canHelp = game.canHelpNeighbor(p.telegram_id);
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${medal}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${p.name}${p.username ? ` (@${p.username})` : ''}</div>
        <div class="modal-item-sub">Уровень ${p.level} · 🪙 ${p.coins}</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const helpBtn = document.createElement('button');
    helpBtn.className = canHelp ? 'pill-btn green' : 'pill-btn orange';
    helpBtn.disabled = !canHelp;
    helpBtn.textContent = canHelp ? '🎁 +15🪙' : 'Помогли ✓';
    helpBtn.addEventListener('click', () => {
      const res = game.helpNeighbor(p.telegram_id);
      if (res.ok) {
        showToast(`Вы помогли ${p.name}! +15 🪙 +5 XP`);
        helpBtn.disabled = true;
        helpBtn.className = 'pill-btn orange';
        helpBtn.textContent = 'Помогли ✓';
      } else {
        showToast(res.reason);
      }
    });
    row.querySelector('.modal-actions').appendChild(helpBtn);
    els.modalBody.appendChild(row);
  });
}

function renderActiveModal() {
  els.modalBody.innerHTML = '';

  if (activeModalType === 'plant') {
    for (const cropId of CROP_ORDER) {
      const crop = CROPS[cropId];
      const locked = game.state.level < crop.unlockLevel;
      const seedCount = game.state.seeds[cropId] || 0;

      const row = document.createElement('div');
      row.className = `modal-item-row ${locked ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon">${getCropSvg(cropId, 'mature')}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${crop.name}</div>
          <div class="modal-item-sub">⏱ ${crop.growSeconds}с · ⭐ +${XP_REWARDS.plant}/${XP_REWARDS.harvest} XP · Семян: <b>${seedCount}</b></div>
        </div>
        <div class="modal-actions"></div>
      `;

      const actions = row.querySelector('.modal-actions');
      const btn = document.createElement('button');
      btn.type = 'button';
      if (locked) {
        btn.className = 'pill-btn orange';
        btn.disabled = true;
        btn.textContent = `Уровень ${crop.unlockLevel}`;
      } else if (seedCount > 0) {
        btn.className = 'pill-btn green';
        btn.textContent = 'Посадить';
        btn.addEventListener('click', () => {
          const res = game.plant(pendingPlotIndex, cropId, false);
          if (res.ok) {
            closeModal();
            showToast(`Посажено: ${crop.name}`);
          } else showToast(res.reason);
        });
      } else {
        btn.className = 'pill-btn blue';
        btn.disabled = game.state.coins < crop.seedPrice;
        btn.textContent = `Купить и посадить (${crop.seedPrice} 🪙)`;
        btn.addEventListener('click', () => {
          const res = game.plant(pendingPlotIndex, cropId, true);
          if (res.ok) {
            closeModal();
            showToast(`Куплено и посажено: ${crop.name}`);
          } else showToast(res.reason);
        });
      }
      actions.appendChild(btn);

      const emptyCount = game.getEmptyPlotIndices().length;
      if (!locked && emptyCount >= 2) {
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'pill-btn orange';
        allBtn.textContent = `Все пустые (×${emptyCount})`;
        allBtn.addEventListener('click', () => {
          const res = game.plantAllEmpty(cropId);
          if (res.ok) {
            game.advanceOnboarding(1);
            closeModal();
            showToast(`Засажено грядок: ${res.planted} (${crop.name})`);
          } else showToast(res.reason);
        });
        actions.appendChild(allBtn);
      }
      els.modalBody.appendChild(row);
    }
    return;
  }

  if (activeModalType === 'shop') {
    for (const cropId of CROP_ORDER) {
      const crop = CROPS[cropId];
      const locked = game.state.level < crop.unlockLevel;
      const seedCount = game.state.seeds[cropId] || 0;

      const row = document.createElement('div');
      row.className = `modal-item-row ${locked ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon">${getCropSvg(cropId, 'mature')}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${crop.seedName}</div>
          <div class="modal-item-sub">Цена: ${crop.seedPrice} 🪙 · Продажа: ${crop.sellPrice} 🪙/шт · Семян: <b>${seedCount}</b></div>
        </div>
        <div class="modal-actions"></div>
      `;

      const actions = row.querySelector('.modal-actions');
      if (locked) {
        const lockBtn = document.createElement('button');
        lockBtn.className = 'pill-btn orange';
        lockBtn.disabled = true;
        lockBtn.textContent = `С ${crop.unlockLevel} ур.`;
        actions.appendChild(lockBtn);
      } else {
        const buy1 = document.createElement('button');
        buy1.className = 'pill-btn blue';
        buy1.disabled = game.state.coins < crop.seedPrice;
        buy1.textContent = `×1 (${crop.seedPrice} 🪙)`;
        buy1.addEventListener('click', () => {
          const res = game.buySeed(cropId, 1);
          if (!res.ok) showToast(res.reason);
        });

        const buy5 = document.createElement('button');
        buy5.className = 'pill-btn green';
        buy5.disabled = game.state.coins < crop.seedPrice * 5;
        buy5.textContent = `×5 (${crop.seedPrice * 5} 🪙)`;
        buy5.addEventListener('click', () => {
          const res = game.buySeed(cropId, 5);
          if (!res.ok) showToast(res.reason);
        });
        actions.appendChild(buy1);
        actions.appendChild(buy5);
      }
      els.modalBody.appendChild(row);
    }

    const fertRow = document.createElement('div');
    fertRow.className = 'modal-item-row';
    fertRow.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🧪</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">Супер-удобрение (у вас: ${game.state.fertilizers || 0})</div>
        <div class="modal-item-sub">Мгновенно выращивает выбранную грядку!</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const buyFertBtn = document.createElement('button');
    buyFertBtn.className = 'pill-btn blue';
    buyFertBtn.disabled = game.state.coins < FERTILIZER_PRICE;
    buyFertBtn.textContent = `Купить (${FERTILIZER_PRICE} 🪙)`;
    buyFertBtn.addEventListener('click', () => {
      const res = game.buyFertilizer(1);
      if (!res.ok) showToast(res.reason);
    });
    fertRow.querySelector('.modal-actions').appendChild(buyFertBtn);
    els.modalBody.appendChild(fertRow);

    const canRow = document.createElement('div');
    canRow.className = 'modal-item-row';
    canRow.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🚿</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">Золотая лейка</div>
        <div class="modal-item-sub">Навсегда увеличивает урожай с каждой грядки: ×4 вместо ×3!</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const buyCanBtn = document.createElement('button');
    buyCanBtn.className = 'pill-btn green';
    if (game.state.superWateringCan) {
      buyCanBtn.disabled = true;
      buyCanBtn.textContent = 'Куплено ✓';
    } else {
      buyCanBtn.disabled = game.state.coins < WATERING_CAN_PRICE;
      buyCanBtn.textContent = `Купить (${WATERING_CAN_PRICE} 🪙)`;
      buyCanBtn.addEventListener('click', () => {
        const res = game.buySuperWateringCan();
        if (res.ok) showToast('Золотая лейка куплена! Урожай ×4!');
      });
    }
    canRow.querySelector('.modal-actions').appendChild(buyCanBtn);
    els.modalBody.appendChild(canRow);

    const nextCost = game.getNextPlotCost();
    if (nextCost !== null) {
      const plotRow = document.createElement('div');
      plotRow.className = 'modal-item-row';
      plotRow.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🌱</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Новая грядка (#${game.state.plots.length + 1})</div>
          <div class="modal-item-sub">Расширьте свой участок для большего урожая!</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const unlockBtn = document.createElement('button');
      unlockBtn.className = 'pill-btn orange';
      unlockBtn.disabled = game.state.coins < nextCost;
      unlockBtn.textContent = `Открыть (${nextCost} 🪙)`;
      unlockBtn.addEventListener('click', () => {
        const res = game.unlockNextPlot();
        if (res.ok) showToast('Открыта новая грядка!');
        else showToast(res.reason);
      });
      plotRow.querySelector('.modal-actions').appendChild(unlockBtn);
      els.modalBody.appendChild(plotRow);
    }
    return;
  }

  if (activeModalType === 'sell') {
    let totalValue = 0;
    for (const itemId of ALL_SELLABLE_ORDER) {
      const count = game.state.inventory[itemId] || 0;
      const price = getItemSellPrice(itemId);
      if (!CROPS[itemId] && count === 0) continue;
      totalValue += count * price;

      const row = document.createElement('div');
      row.className = `modal-item-row ${count === 0 ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon">${getItemIconHtml(itemId)}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${getItemName(itemId)} (×${count})</div>
          <div class="modal-item-sub">Цена: ${price} 🪙 за 1 шт.</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const actions = row.querySelector('.modal-actions');

      const sell1 = document.createElement('button');
      sell1.className = 'pill-btn orange';
      sell1.disabled = count === 0;
      sell1.textContent = `×1 (+${price} 🪙)`;
      sell1.addEventListener('click', () => {
        const res = game.sellCrop(itemId, 1);
        if (res.ok) showToast(`+${res.earned} 🪙`);
      });
      actions.appendChild(sell1);

      if (count > 1) {
        const sellAllItem = document.createElement('button');
        sellAllItem.className = 'pill-btn green';
        sellAllItem.textContent = `Все (+${count * price} 🪙)`;
        sellAllItem.addEventListener('click', () => {
          const res = game.sellCrop(itemId, count);
          if (res.ok) showToast(`+${res.earned} 🪙`);
        });
        actions.appendChild(sellAllItem);
      }
      els.modalBody.appendChild(row);
    }

    const sellAllBtn = document.createElement('button');
    sellAllBtn.className = 'pill-btn green modal-footer-btn';
    sellAllBtn.disabled = totalValue === 0;
    sellAllBtn.textContent = totalValue > 0 ? `Продать всё (+${totalValue} 🪙)` : 'Склад пуст';
    sellAllBtn.addEventListener('click', () => {
      const res = game.sellAll();
      if (res.ok) {
        showToast(`Продано ${res.totalSold} шт. за ${res.totalEarned} 🪙!`);
        closeModal();
      }
    });
    els.modalBody.appendChild(sellAllBtn);
    return;
  }

  if (activeModalType === 'quests') {
    const sq = game.getCurrentStoryQuest();
    if (sq) {
      const sqProg = Math.min(sq.target, game.state.stats?.[sq.stat] || 0);
      const sqReady = game.isStoryQuestReady();
      const sqRow = document.createElement('div');
      sqRow.className = 'modal-item-row';
      sqRow.style.borderColor = '#e29d4c';
      sqRow.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">📜</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Поручение: ${sq.title} (${sqProg}/${sq.target})</div>
          <div class="modal-item-sub">${sq.desc} · +${sq.rewardCoins} 🪙 · +${sq.rewardXp} XP${sq.rewardFertilizer ? ' · +1 🧪' : ''}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const sqBtn = document.createElement('button');
      sqBtn.className = sqReady ? 'pill-btn green' : 'pill-btn orange';
      sqBtn.disabled = !sqReady;
      sqBtn.textContent = sqReady ? 'Забрать' : `${sqProg}/${sq.target}`;
      sqBtn.addEventListener('click', () => {
        const res = game.claimStoryQuest();
        if (res.ok) showToast(`Поручение выполнено! +${sq.rewardCoins} 🪙`);
      });
      sqRow.querySelector('.modal-actions').appendChild(sqBtn);
      els.modalBody.appendChild(sqRow);
    }

    const canStreak = game.canClaimDailyStreak();
    const curStreak = game.state.streak.count || 0;
    const streakRow = document.createElement('div');
    streakRow.className = 'modal-item-row';
    streakRow.style.flexDirection = 'column';
    streakRow.style.alignItems = 'stretch';

    const daysHtml = [1, 2, 3, 4, 5, 6, 7]
      .map((d) => {
        const cls = d <= curStreak ? 'done' : d === curStreak + 1 && canStreak ? 'current' : '';
        return `<div class="streak-day ${cls}">Д${d}<br/>${80 + d * 30}🪙</div>`;
      })
      .join('');

    streakRow.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div class="modal-item-title">📅 Ежедневный вход (Серия: ${curStreak}/7)</div>
          <div class="modal-item-sub">Заходите каждый день за растущей наградой!</div>
        </div>
        <button class="pill-btn ${canStreak ? 'green' : 'orange'}" id="claim-streak-btn" ${canStreak ? '' : 'disabled'}>
          ${canStreak ? 'Забрать' : 'Получено ✓'}
        </button>
      </div>
      <div class="streak-row">${daysHtml}</div>
    `;
    els.modalBody.appendChild(streakRow);
    streakRow.querySelector('#claim-streak-btn').addEventListener('click', () => {
      const res = game.claimDailyStreak();
      if (res.ok) showToast(`День ${res.day}: +${res.rewardCoins} 🪙${res.rewardFertilizer ? ' +1 🧪' : ''}!`);
    });

    for (const tpl of QUEST_TEMPLATES) {
      const prog = game.state.dailyQuests.progress[tpl.id] || 0;
      const claimed = Boolean(game.state.dailyQuests.claimed[tpl.id]);
      const ready = !claimed && prog >= tpl.target;

      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🎯</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${tpl.title} (${prog}/${tpl.target})</div>
          <div class="modal-item-sub">Награда: +${tpl.rewardCoins} 🪙 · +${tpl.rewardXp} XP${tpl.rewardFertilizer ? ' · +1 🧪' : ''}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const btn = document.createElement('button');
      btn.className = ready ? 'pill-btn green' : 'pill-btn orange';
      btn.disabled = !ready;
      btn.textContent = claimed ? 'Готово ✓' : ready ? 'Забрать' : `${prog}/${tpl.target}`;
      btn.addEventListener('click', () => {
        const res = game.claimQuestReward(tpl.id);
        if (res.ok) showToast(`Задание выполнено! +${tpl.rewardCoins} 🪙`);
      });
      row.querySelector('.modal-actions').appendChild(btn);
      els.modalBody.appendChild(row);
    }

    for (const ach of ACHIEVEMENTS) {
      const prog = Math.min(ach.target, game.state.stats?.[ach.stat] || 0);
      const claimed = Boolean(game.state.claimedAchievements?.[ach.id]);
      const ready = !claimed && prog >= ach.target;

      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🏅</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${ach.title} (${prog}/${ach.target})</div>
          <div class="modal-item-sub">${ach.desc} · +${ach.rewardCoins} 🪙 · +${ach.rewardXp} XP${ach.rewardFertilizer ? ' · +1 🧪' : ''}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const btn = document.createElement('button');
      btn.className = ready ? 'pill-btn green' : 'pill-btn orange';
      btn.disabled = !ready;
      btn.textContent = claimed ? 'Получено ✓' : ready ? 'Забрать' : `${prog}/${ach.target}`;
      btn.addEventListener('click', () => {
        const res = game.claimAchievement(ach.id);
        if (res.ok) showToast(`Достижение! +${ach.rewardCoins} 🪙`);
      });
      row.querySelector('.modal-actions').appendChild(btn);
      els.modalBody.appendChild(row);
    }
    return;
  }

  if (activeModalType === 'cat') {
    const lvl = game.state.catLevel || 0;
    const nextCost = game.getCatNextCost();
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🐱</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">Котик-помощник (Уровень ${lvl}/5)</div>
        <div class="modal-item-sub">Бонус к продажам и заказам: <b>+${lvl * 5}%</b></div>
        <div class="modal-item-sub">Ур. 3: автосбор яблок 🍎 · Ур. 5: автосбор яиц 🥚</div>
      </div>
    `;
    els.modalBody.appendChild(row);

    const upgBtn = document.createElement('button');
    upgBtn.className = 'pill-btn green modal-footer-btn';
    if (nextCost === null) {
      upgBtn.disabled = true;
      upgBtn.textContent = 'Максимальный уровень! 🌟';
    } else {
      upgBtn.disabled = game.state.coins < nextCost;
      upgBtn.textContent = `Прокачать до ур. ${lvl + 1} (${nextCost} 🪙)`;
      upgBtn.addEventListener('click', () => {
        const res = game.upgradeCat();
        if (res.ok) showToast(`Котик теперь ${res.catLevel} уровня! 🐱`);
        else showToast(res.reason);
      });
    }
    els.modalBody.appendChild(upgBtn);
    return;
  }

  if (activeModalType === 'invite') {
    const claimed = Boolean(game.state.friendInviteClaimed);
    const tgUserId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id || '';
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🤝</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">Позови друзей на ферму!</div>
        <div class="modal-item-sub">Бонус: <b>+150 🪙</b> вам за каждого нового друга и <b>+100 🪙</b> другу!</div>
        <div class="modal-item-sub" id="referral-count-line">Приглашено друзей: ...</div>
      </div>
    `;
    els.modalBody.appendChild(row);

    fetchReferralInfo().then((info) => {
      const line = document.getElementById('referral-count-line');
      if (line) {
        line.textContent = info ? `Приглашено друзей: ${info.referralCount}` : 'Откройте в Telegram для учёта друзей';
      }
    });

    const shareBtn = document.createElement('button');
    shareBtn.className = 'pill-btn blue modal-footer-btn';
    shareBtn.textContent = claimed ? 'Поделиться ссылкой 📤' : 'Пригласить друга (+120 🪙 +1 🧪)';
    shareBtn.addEventListener('click', () => {
      const baseUrl = window.location.href.split('?')[0];
      const refUrl = tgUserId ? `${baseUrl}?startapp=ref_${tgUserId}` : baseUrl;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refUrl)}&text=${encodeURIComponent('Играю в «Моя Ферма»! Заходи выращивать урожай 🥕🍅')}`;
      if (window.Telegram?.WebApp?.openTelegramLink) {
        window.Telegram.WebApp.openTelegramLink(shareUrl);
      } else {
        navigator.clipboard?.writeText(refUrl).catch(() => {});
        window.open(shareUrl, '_blank');
      }
      if (!claimed) {
        const res = game.claimFriendInviteBonus();
        if (res.ok) showToast('Бонус за приглашение: +120 🪙 и +1 🧪!');
      }
    });
    els.modalBody.appendChild(shareBtn);
    return;
  }

  if (activeModalType === 'bonus') {
    const canClaim = game.canClaimBonus();
    const reward = 150 + (game.state.level - 1) * 50;
    const userName = telegram.getUserName();

    const infoRow = document.createElement('div');
    infoRow.className = 'modal-item-row';
    infoRow.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🎁</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">Привет, ${userName}!</div>
        <div class="modal-item-sub">
          ${canClaim ? `Доступен бонус: +${reward} 🪙` : `Следующий бонус через ${formatTime(game.getBonusRemainingMs())}`}
        </div>
      </div>
      <div class="modal-actions"></div>
    `;
    const claimBtn = document.createElement('button');
    claimBtn.className = 'pill-btn green';
    claimBtn.disabled = !canClaim;
    claimBtn.textContent = canClaim ? `Забрать +${reward} 🪙` : 'Ожидание';
    claimBtn.addEventListener('click', () => {
      const res = game.claimBonus();
      if (res.ok) showToast(`Получено +${res.reward} 🪙!`);
    });
    infoRow.querySelector('.modal-actions').appendChild(claimBtn);
    els.modalBody.appendChild(infoRow);

    const resetBtn = document.createElement('button');
    resetBtn.className = 'pill-btn red modal-footer-btn';
    resetBtn.textContent = 'Начать ферму заново';
    resetBtn.addEventListener('click', () => {
      game.reset();
      closeModal();
      showToast('Ферма сброшена!');
    });
    els.modalBody.appendChild(resetBtn);
  }
}

// Navigation & Map Bindings
document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('map-house').addEventListener('click', openQuestsModal);
document.getElementById('map-fields').addEventListener('click', () => switchTab('fields'));
document.getElementById('map-animals').addEventListener('click', () => switchTab('animals'));
document.getElementById('map-bakery').addEventListener('click', () => {
  game.advanceOnboarding(4);
  switchTab('bakery');
});
document.getElementById('map-barn').addEventListener('click', () => switchTab('barn'));
document.getElementById('map-apple').addEventListener('click', (e) => {
  if (game.canHarvestApples()) {
    const res = game.harvestApples();
    if (res.ok) {
      spawnFloatingFx('+2 🍎 +10 XP', e.currentTarget);
      showToast('Собраны спелые яблоки!');
    }
  } else {
    showToast(`Яблоки созреют через ${formatTime(game.getAppleRemainingMs())}`);
  }
});

// Button bindings
document.getElementById('btn-plant').addEventListener('click', () => openPlantModal(null));
document.getElementById('btn-shop').addEventListener('click', openShopModal);
document.getElementById('btn-sell').addEventListener('click', openSellModal);
document.getElementById('btn-quests').addEventListener('click', openQuestsModal);
document.getElementById('btn-leaderboard').addEventListener('click', openLeaderboardModal);
document.getElementById('btn-invite').addEventListener('click', openInviteModal);
document.getElementById('btn-sound').addEventListener('click', () => {
  const on = game.toggleSound();
  showToast(on ? 'Звук включён 🔊' : 'Звук выключен 🔇');
});
document.getElementById('bonus-btn').addEventListener('click', openBonusModal);
document.getElementById('level-panel').addEventListener('click', openBonusModal);
document.getElementById('hotspot-cat').addEventListener('click', openCatModal);

document.getElementById('btn-harvest').addEventListener('click', (e) => {
  const res = game.harvestAll();
  if (!res.ok) {
    showToast(res.reason);
    return;
  }
  const totalCount = res.items.reduce((acc, item) => acc + item.amount, 0);
  spawnFloatingFx(`+${totalCount} ур. +${res.xp} XP`, e.currentTarget);
  if (res.leveledUp) showToast(`🎉 Уровень повышен до ${game.state.level}!`);
  else showToast(`Собрано урожая: ${totalCount} шт.`);
});

els.onboardingClose.addEventListener('click', () => game.advanceOnboarding(4));
els.modalClose.addEventListener('click', closeModal);
els.modalBackdrop.addEventListener('click', (e) => {
  if (e.target === els.modalBackdrop) closeModal();
});

// Live 1-second timer update
setInterval(() => {
  const now = Date.now();
  let needsFullRender = false;

  game.state.plots.forEach((plot, index) => {
    const info = game.getPlotStatus(plot, now);
    const timerEl = els.plotsGrid.querySelector(`[data-timer-plot="${index}"]`);
    if (info.status === 'growing' && timerEl) {
      timerEl.textContent = `🕒 ${formatTime(info.remainingMs)}`;
      const progEl = els.plotsGrid.querySelector(`[data-progress-plot="${index}"]`);
      if (progEl) progEl.style.width = `${Math.round(info.progress * 100)}%`;
    } else if (info.status === 'ready' && timerEl) {
      needsFullRender = true;
    }
  });

  if (game.tickEnvironment(now)) needsFullRender = true;
  if (game.getWeatherType(now) !== 'sunny') {
    const wt = game.getWeatherType(now);
    const wText =
      wt === 'rain'
        ? `🌧️ Дождь (${formatTime(game.state.weather.endsAt - now)})`
        : `🌈 Радуга ×2 XP (${formatTime(game.state.weather.endsAt - now)})`;
    if (els.weatherPill) els.weatherPill.textContent = wText;
    if (els.weatherPillFields) els.weatherPillFields.textContent = wText;
  }

  if (needsFullRender) {
    renderHUD();
    renderMapHub();
    renderPlots();
  } else {
    renderMapHub();
    if (activeTab === 'animals') renderAnimalsScreen();
  }
  if (activeModalType === 'bonus') {
    renderActiveModal();
  }
}, 1000);

game.subscribe(renderAll);
window.addEventListener('ferma:referralBonus', (e) => {
  renderHUD();
  showToast(`🎁 Бонус по приглашению: +${e.detail} 🪙!`);
});
game.init();
