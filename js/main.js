import {
  apiAcceptFriend,
  apiClaimGift,
  apiGetCompetition,
  apiGetFriendsList,
  apiGetLeaderboards,
  apiHelpHostFarm,
  apiRemoveFriend,
  apiRequestFriend,
  apiSearchFriends,
  apiSendGift,
  apiVisitFarm,
  fetchLeaderboard,
  fetchReferralInfo,
} from './api.js?v=20261129e';
import {
  ACHIEVEMENTS,
  ALL_SELLABLE_ORDER,
  ANIMALS_CONFIG,
  ANIMAL_HOUSES_CONFIG,
  BUILDINGS_CONFIG,
  COLLECTIONS,
  CROPS,
  CROP_ORDER,
  DECORATIONS_CONFIG,
  EXTRA_ITEMS,
  FERTILIZER_PRICE,
  PRODUCTION_RECIPES_CONFIG,
  QUEST_TEMPLATES,
  RECIPES,
  TERRITORIES_CONFIG,
  WATERING_CAN_PRICE,
  XP_REWARDS,
  getCropSvg,
  getCurrentSeason,
  getItemIconHtml,
  getItemName,
  getItemSellPrice,
  xpForLevel,
} from './crops.js?v=20261129e';
import { FarmGame } from './game.js?v=20261129e';
import { sound } from './sound.js?v=20261129e';
import { telegram } from './telegram.js?v=20261129e';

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
  socialList: document.getElementById('social-list'),
  empireProjectCard: document.getElementById('empire-project-card'),
  empireCount: document.getElementById('empire-count'),
  friendSearchInput: document.getElementById('friend-search-input'),
  friendSearchBtn: document.getElementById('friend-search-btn'),
  soundBtn: document.getElementById('btn-sound'),
  nextStepBar: document.getElementById('next-step-bar'),
  nextStepIco: document.getElementById('next-step-ico'),
  nextStepText: document.getElementById('next-step-text'),
  nextStepCta: document.getElementById('next-step-cta'),
  seasonPill: document.getElementById('season-pill'),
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

let activeTab = 'fields';
let activeModalType = null;
let pendingPlotIndex = null;
let nextStepAction = null;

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
  if (tabName === 'social') {
    loadAndRenderSocial('');
  }
  updateTutorialSpotlight();
}

function renderHUD() {
  const { level, xp, coins, gems, soundEnabled } = game.state;
  const needed = xpForLevel(level);
  const pct = Math.min(100, Math.round((xp / needed) * 100));

  els.levelLabel.textContent = `Уровень ${level}${game.state.prestigeLevel ? ` ★${game.state.prestigeLevel}` : ''}`;
  els.xpBarFill.style.width = `${pct}%`;
  els.xpBarText.textContent = `${xp} / ${needed} Опыт`;
  els.coinsValue.textContent = String(coins);
  els.gemsValue.textContent = String(gems || 0);
  els.soundBtn.textContent = soundEnabled !== false ? '🔊' : '🔇';

  const season = getCurrentSeason(Date.now());
  if (els.seasonPill) {
    els.seasonPill.textContent = `${season.icon} ${season.name} (${season.dayInSeason}/${season.totalDays})`;
  }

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

  const animalReady = (game.state.animals || []).some((a) => game.getAnimalStatusById(a, now).status === 'ready');
  els.chickenBadge.hidden = !animalReady;
  els.navAnimalsDot.hidden = !animalReady;
  els.mapAnimalsStatus.textContent = animalReady
    ? 'Продукция готова!'
    : `Животных: ${(game.state.animals || []).length}`;

  const prodReady = (game.state.productionQueue || []).some((j) => now >= j.readyTime);
  const orderReady = game.hasReadyOrder() || prodReady;
  els.ordersDot.hidden = !orderReady;
  els.navBakeryDot.hidden = !orderReady;
  els.mapBakeryStatus.textContent = prodReady
    ? 'Товар готов!'
    : orderReady
      ? 'Заказ готов!'
      : `${game.state.orders.length} заказа`;

  const colReady = game.hasReadyCollection();
  els.collectionsDot.hidden = !colReady;
  els.navBarnDot.hidden = !colReady;
  els.mapBarnStatus.textContent = `${game.getBarnUsed()} / ${game.state.barnCapacity || 60}`;

  const gp = game.getGrandProjectsState();
  const ap = gp.activeProject;
  if (ap && els.empireCount) {
    els.empireCount.textContent = `${ap.completedCount}/${ap.totalTasks}`;
  }

  renderNextStepBar(now, readyPlots, animalReady, orderReady, gp);
}

function renderNextStepBar(now, readyPlots, animalReady, orderReady, gp) {
  if (!els.nextStepBar) return;
  const emptyIdx = game.getEmptyPlotIndex();
  const unwateredIdx = game.state.plots.findIndex(
    (p) => p.cropId && !p.watered && game.getPlotStatus(p, now).status === 'growing'
  );
  const ap = gp.activeProject;
  const claimableTask = ap?.tasks?.find((t) => t.status === 'Completed');

  if (readyPlots > 0) {
    els.nextStepIco.textContent = '✨';
    els.nextStepText.textContent = `Урожай созрел (${readyPlots} гряд.)! Соберите на склад`;
    els.nextStepCta.textContent = 'Собрать';
    nextStepAction = () => {
      if (activeTab !== 'fields') switchTab('fields');
      const res = game.harvestAll();
      if (res.ok) showToast(`Собрано урожая!`);
    };
  } else if (emptyIdx !== -1) {
    els.nextStepIco.textContent = '🌱';
    els.nextStepText.textContent = `Грядка #${emptyIdx + 1} свободна — посадите семена`;
    els.nextStepCta.textContent = 'Посадить';
    nextStepAction = () => {
      if (activeTab !== 'fields') switchTab('fields');
      openPlantModal(emptyIdx);
    };
  } else if (unwateredIdx !== -1) {
    els.nextStepIco.textContent = '💧';
    els.nextStepText.textContent = `Полейте грядку #${unwateredIdx + 1} — созреет в 2 раза быстрее!`;
    els.nextStepCta.textContent = 'Полить';
    nextStepAction = () => {
      if (activeTab !== 'fields') switchTab('fields');
      const res = game.waterPlot(unwateredIdx);
      if (res.ok) showToast('Грядка полита! Рост ×2');
    };
  } else if (animalReady) {
    els.nextStepIco.textContent = '🥚';
    els.nextStepText.textContent = 'Животные дали продукцию! Заберите на Скотном дворе';
    els.nextStepCta.textContent = 'В Скот →';
    nextStepAction = () => switchTab('animals');
  } else if (orderReady) {
    els.nextStepIco.textContent = '📋';
    els.nextStepText.textContent = 'Заказ или товар в пекарне готов! Заберите награду';
    els.nextStepCta.textContent = 'В Пекарню →';
    nextStepAction = () => switchTab('bakery');
  } else if (claimableTask || ap?.status === 'Completed') {
    els.nextStepIco.textContent = '👑';
    els.nextStepText.textContent = 'Этап развития выполнен! Заберите награду';
    els.nextStepCta.textContent = 'Забрать';
    nextStepAction = () => openEmpireModal('projects');
  } else {
    const nextTask = ap?.tasks?.find((t) => t.progress < t.target);
    els.nextStepIco.textContent = '🎯';
    els.nextStepText.textContent = nextTask
      ? `Цель: ${nextTask.title} (${nextTask.progress}/${nextTask.target})`
      : 'Покормите животных или откройте новые грядки!';
    els.nextStepCta.textContent = 'Этапы';
    nextStepAction = () => openEmpireModal('projects');
  }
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

  const animalTypes = ['chicken', 'cow', 'sheep', 'pig'];
  for (const type of animalTypes) {
    const cfg = ANIMALS_CONFIG[type];
    const houseCfg = ANIMAL_HOUSES_CONFIG[cfg.houseId];
    const house = game.getAnimalHouse(cfg.houseId);
    const owned = (game.state.animals || []).filter((a) => a.animalType === type);
    const locked = game.state.level < cfg.minLevel;

    const head = document.createElement('div');
    head.className = 'section-subhead';
    head.textContent = `${cfg.icon} ${houseCfg.name} (${owned.length}/${house?.capacity || houseCfg.baseCapacity})`;
    els.animalsList.appendChild(head);

    if (locked) {
      const lockRow = document.createElement('div');
      lockRow.className = 'modal-item-row locked';
      lockRow.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">${cfg.icon}</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${cfg.name} (с ${cfg.minLevel} ур.)</div>
          <div class="modal-item-sub">Продукт: ${getItemName(cfg.productId)} ×${cfg.productAmount}</div>
        </div>
      `;
      els.animalsList.appendChild(lockRow);
      continue;
    }

    for (const animal of owned) {
      const st = game.getAnimalStatusById(animal, now);
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      const feedName = CROPS[cfg.feedId]?.name || cfg.feedId;
      const sub =
        st.status === 'hungry'
          ? `Корм: ${feedName} ×${cfg.feedAmount} (есть: ${game.state.inventory[cfg.feedId] || 0}) → +${cfg.productAmount} ${getItemName(cfg.productId)}`
          : st.status === 'ready'
            ? `Готово: +${cfg.productAmount} ${getItemName(cfg.productId)}!`
            : `Готово через 🕒 ${formatTime(st.remainingMs)}`;

      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">${cfg.icon}</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${cfg.name} #${animal.id}</div>
          <div class="modal-item-sub">${sub}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const actions = row.querySelector('.modal-actions');
      if (st.status === 'hungry') {
        const btn = document.createElement('button');
        btn.className = 'pill-btn blue';
        btn.disabled = (game.state.inventory[cfg.feedId] || 0) < cfg.feedAmount;
        btn.textContent = `Покормить`;
        btn.addEventListener('click', () => {
          const res = game.feedAnimalById(animal.id);
          if (!res.ok) showToast(res.reason);
        });
        actions.appendChild(btn);
      } else if (st.status === 'ready') {
        const btn = document.createElement('button');
        btn.className = 'pill-btn green';
        btn.textContent = 'Собрать';
        btn.addEventListener('click', () => {
          const res = game.collectAnimalById(animal.id);
          if (!res.ok) showToast(res.reason);
          else if (res.dropped) showToast(`✨ Найдено: ${res.dropped.icon} ${res.dropped.name}!`);
        });
        actions.appendChild(btn);
      }
      els.animalsList.appendChild(row);
    }

    // Buy animal & upgrade house bar
    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'modal-item-row';
    ctrlRow.innerHTML = `
      <div class="modal-item-info">
        <div class="modal-item-sub">Купить: ${cfg.name} (${cfg.buyPrice} 🪙) · Ур. загона: ${house?.level || 0}/${houseCfg.maxLevel}</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const ctrlActions = ctrlRow.querySelector('.modal-actions');
    const buyBtn = document.createElement('button');
    buyBtn.className = 'pill-btn green';
    buyBtn.disabled = game.state.coins < cfg.buyPrice || owned.length >= (house?.capacity || 0);
    buyBtn.textContent = `+ ${cfg.name} (${cfg.buyPrice} 🪙)`;
    buyBtn.addEventListener('click', () => {
      const res = game.buyAnimal(type);
      if (!res.ok) showToast(res.reason);
    });
    ctrlActions.appendChild(buyBtn);

    const curHLvl = house?.level || 0;
    if (curHLvl < houseCfg.maxLevel) {
      const upgCost = houseCfg.upgradeBaseCost * (curHLvl + 1);
      const upgBtn = document.createElement('button');
      upgBtn.className = 'pill-btn orange';
      upgBtn.disabled = game.state.coins < upgCost;
      upgBtn.textContent = `Улучшить (+2 места, ${upgCost} 🪙)`;
      upgBtn.addEventListener('click', () => {
        const res = game.upgradeAnimalHouse(cfg.houseId);
        if (!res.ok) showToast(res.reason);
      });
      ctrlActions.appendChild(upgBtn);
    }
    els.animalsList.appendChild(ctrlRow);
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
  recHead.textContent = '🏭 Производство и Очередь';
  els.bakeryList.appendChild(recHead);

  const now = Date.now();
  for (const job of game.state.productionQueue || []) {
    const ready = now >= job.readyTime;
    const bCfg = BUILDINGS_CONFIG[job.buildingId];
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon">${getItemIconHtml(job.outputId)}</div>
      <div class="modal-item-info">
        <div class="modal-item-title">${getItemName(job.outputId)} (${bCfg?.name || ''})</div>
        <div class="modal-item-sub">${ready ? 'Готово к сбору!' : `Готовится 🕒 ${formatTime(job.readyTime - now)}`}</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = ready ? 'pill-btn green' : 'pill-btn orange';
    btn.disabled = !ready;
    btn.textContent = ready ? 'Забрать' : 'В работе';
    btn.addEventListener('click', () => {
      const res = game.collectProduction(job.id);
      if (!res.ok) showToast(res.reason);
      else showToast(`Получено: ${getItemName(job.outputId)}!`);
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.bakeryList.appendChild(row);
  }

  for (const bId of Object.keys(BUILDINGS_CONFIG)) {
    const bCfg = BUILDINGS_CONFIG[bId];
    const unlocked = game.isBuildingUnlocked(bId);
    if (!unlocked) {
      const bRow = document.createElement('div');
      bRow.className = `modal-item-row ${game.state.level < bCfg.minLevel ? 'locked' : ''}`;
      bRow.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">${bCfg.icon}</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${bCfg.name}</div>
          <div class="modal-item-sub">Требуется ${bCfg.minLevel} уровень</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const buildBtn = document.createElement('button');
      buildBtn.className = 'pill-btn blue';
      buildBtn.disabled = game.state.level < bCfg.minLevel || game.state.coins < bCfg.buildCost;
      buildBtn.textContent = `Построить (${bCfg.buildCost} 🪙)`;
      buildBtn.addEventListener('click', () => {
        const res = game.buildBuilding(bId);
        if (!res.ok) showToast(res.reason);
        else showToast(`Построено: ${bCfg.name}!`);
      });
      bRow.querySelector('.modal-actions').appendChild(buildBtn);
      els.bakeryList.appendChild(bRow);
      continue;
    }

    const recipes = PRODUCTION_RECIPES_CONFIG.filter((r) => r.buildingId === bId);
    for (const recipe of recipes) {
      const can =
        game.state.level >= recipe.minLevel &&
        Object.entries(recipe.ingredients).every(([id, qty]) => (game.state.inventory[id] || 0) >= qty);
      const ingText = Object.entries(recipe.ingredients)
        .map(([id, qty]) => `${getItemName(id)}: ${game.state.inventory[id] || 0}/${qty}`)
        .join(' · ');

      const row = document.createElement('div');
      row.className = `modal-item-row ${game.state.level < recipe.minLevel ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">${recipe.icon}</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${recipe.name} (${bCfg.name})</div>
          <div class="modal-item-sub">${ingText} · ⏱ ${recipe.durationSeconds}с · 🪙 ${recipe.sellPrice}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const btn = document.createElement('button');
      btn.className = can ? 'pill-btn green' : 'pill-btn orange';
      btn.disabled = !can;
      btn.textContent = game.state.level < recipe.minLevel ? `С ${recipe.minLevel} ур.` : can ? 'Запустить' : 'Мало сырья';
      btn.addEventListener('click', () => {
        const res = game.startProduction(recipe.id);
        if (!res.ok) showToast(res.reason);
        else showToast(`Запущено: ${recipe.name}!`);
      });
      row.querySelector('.modal-actions').appendChild(btn);
      els.bakeryList.appendChild(row);
    }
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

  // Stage 3: Territories
  const terHead = document.createElement('div');
  terHead.className = 'section-subhead';
  terHead.textContent = '🌿 Территории фермы';
  els.barnList.appendChild(terHead);

  for (const zone of TERRITORIES_CONFIG) {
    const unlocked = game.isTerritoryUnlocked(zone.id);
    const row = document.createElement('div');
    row.className = `modal-item-row ${game.state.level < zone.minLevel && !unlocked ? 'locked' : ''}`;
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${zone.icon}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${zone.name}</div>
        <div class="modal-item-sub">${zone.bonusText} · с ${zone.minLevel} ур.</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = unlocked ? 'pill-btn green' : 'pill-btn blue';
    btn.disabled = unlocked || game.state.level < zone.minLevel || game.state.coins < zone.cost;
    btn.textContent = unlocked ? 'Открыто ✓' : `Открыть (${zone.cost} 🪙)`;
    btn.addEventListener('click', () => {
      const res = game.expandTerritory(zone.id);
      if (res.ok) showToast(`Открыта территория «${zone.name}»!`);
      else showToast(res.reason);
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.barnList.appendChild(row);
  }

  // Stage 6: Decorations & Design Score
  const decHead = document.createElement('div');
  decHead.className = 'section-subhead';
  decHead.textContent = `🎨 Декор фермы (объектов: ${(game.state.decorations || []).length})`;
  els.barnList.appendChild(decHead);

  for (const dec of DECORATIONS_CONFIG) {
    const count = (game.state.decorations || []).filter((d) => d.decor_id === dec.id).length;
    const priceLabel = dec.costGems > 0 ? `${dec.costGems} 💎` : `${dec.costCoins} 🪙`;
    const canBuy = game.state.coins >= dec.costCoins && (game.state.gems || 0) >= dec.costGems;
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${dec.icon}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${dec.name} (×${count})</div>
        <div class="modal-item-sub">Красота: +${dec.beauty} · Цена: ${priceLabel}</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = 'pill-btn orange';
    btn.disabled = !canBuy;
    btn.textContent = `Купить (${priceLabel})`;
    btn.addEventListener('click', () => {
      const res = game.buyDecor(dec.id);
      if (res.ok) showToast(`Установлено: ${dec.name}!`);
      else showToast(res.reason);
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.barnList.appendChild(row);
  }

  // Stage 6: Prestige (level 50+)
  if (game.state.level >= 50) {
    const presBtn = document.createElement('button');
    presBtn.className = 'pill-btn orange modal-footer-btn';
    presBtn.textContent = `⭐ Активировать Престиж (Ур. ${(game.state.prestigeLevel || 0) + 1})`;
    presBtn.addEventListener('click', () => {
      const res = game.activatePrestige();
      if (res.ok) showToast(`🌟 Престиж ${res.prestigeLevel} активирован!`);
    });
    els.barnList.appendChild(presBtn);
  }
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

function openHelpModal() {
  openModal('help', '❓ Как играть в «Моя Ферма»');
  els.modalBody.innerHTML = `
    <div class="modal-item-row">
      <div class="modal-item-icon"><span class="emoji-item-icon">🌱</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">1. Сажайте и поливайте (вкладка «Ферма»)</div>
        <div class="modal-item-sub">Нажмите на свободную грядку, выберите культуру и полейте её 💧, чтобы она выросла в 2 раза быстрее.</div>
      </div>
    </div>
    <div class="modal-item-row">
      <div class="modal-item-icon"><span class="emoji-item-icon">🐄</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">2. Кормите животных (вкладка «Скот»)</div>
        <div class="modal-item-sub">Куры едят морковь и дают яйца 🥚, коровы едят пшеницу и дают молоко 🥛, овцы — шерсть 🧶, свиньи — бекон 🥓.</div>
      </div>
    </div>
    <div class="modal-item-row">
      <div class="modal-item-icon"><span class="emoji-item-icon">🏭</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">3. Готовьте и сдавайте заказы («Пекарня»)</div>
        <div class="modal-item-sub">Перерабатывайте урожай в муку, хлеб, сыр и сок — заказы соседей приносят больше всего монет и опыта!</div>
      </div>
    </div>
    <div class="modal-item-row">
      <div class="modal-item-icon"><span class="emoji-item-icon">👑</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">4. Следуйте подсказке сверху</div>
        <div class="modal-item-sub">Зелёная строка под шапкой всегда показывает лучший следующий шаг — просто нажмите на неё!</div>
      </div>
    </div>
  `;
}

function openEmpireModal(tab = 'projects') {
  openModal('empire', '👑 Моя Фермерская Империя');
  renderEmpireModalBody(tab);
}

function renderEmpireModalBody(tab = 'projects') {
  els.modalBody.innerHTML = '';

  const tabsRow = document.createElement('div');
  tabsRow.className = 'tab-chips-row';
  [
    { id: 'projects', label: '👑 Великие проекты' },
    { id: 'global', label: '🌍 Общий мир' },
  ].forEach((t) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `tab-chip ${t.id === tab ? 'is-active' : ''}`;
    chip.textContent = t.label;
    chip.addEventListener('click', () => renderEmpireModalBody(t.id));
    tabsRow.appendChild(chip);
  });
  els.modalBody.appendChild(tabsRow);

  if (tab === 'global') {
    const gProj = game.getGlobalProjectState();
    const pct = Math.min(100, Math.round((gProj.currentAmount / gProj.targetAmount) * 100));
    const gRow = document.createElement('div');
    gRow.className = 'modal-item-row';
    gRow.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">🌍</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${gProj.title}</div>
        <div class="modal-item-sub">${gProj.description}</div>
        <div class="modal-item-sub">Общий прогресс: <b>${gProj.currentAmount} / ${gProj.targetAmount} (${pct}%)</b></div>
        <div class="modal-item-sub">Ваш вклад: <b>${gProj.myContribution}</b> · Награда: ${gProj.rewardText}</div>
      </div>
    `;
    els.modalBody.appendChild(gRow);

    for (const itemId of ALL_SELLABLE_ORDER) {
      const owned = game.state.inventory[itemId] || 0;
      if (owned <= 0) continue;
      const sendQty = Math.min(owned, 5);
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon">${getItemIconHtml(itemId)}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${getItemName(itemId)} (×${owned})</div>
          <div class="modal-item-sub">Внести ×${sendQty} → +20% монет и +${sendQty * 2} XP</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const btn = document.createElement('button');
      btn.className = 'pill-btn green';
      btn.textContent = `Внести ×${sendQty}`;
      btn.addEventListener('click', () => {
        const res = game.contributeGlobalProject(itemId, sendQty);
        if (res.ok) {
          showToast(`Вклад в мир +${sendQty}! +${res.coinReward} 🪙 +${res.xpReward} XP`);
          renderEmpireModalBody('global');
        } else showToast(res.reason);
      });
      row.querySelector('.modal-actions').appendChild(btn);
      els.modalBody.appendChild(row);
    }
    return;
  }

  const gp = game.getGrandProjectsState();
  const ap = gp.activeProject;
  const hdr = document.createElement('div');
  hdr.className = 'modal-item-row';
  hdr.innerHTML = `
    <div class="modal-item-icon"><span class="emoji-item-icon">${ap.icon}</span></div>
    <div class="modal-item-info">
      <div class="modal-item-title">Проект ${ap.order}/5: ${ap.title}</div>
      <div class="modal-item-sub">${ap.description}</div>
      <div class="modal-item-sub">Награда: <b>+${ap.reward.coins} 🪙 · +${ap.reward.gems} 💎 · Звание «${ap.reward.title}»</b></div>
    </div>
  `;
  els.modalBody.appendChild(hdr);

  for (const t of ap.tasks) {
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-info">
        <div class="modal-item-title">${t.title} (${t.progress}/${t.target})</div>
        <div class="modal-item-sub">Награда за этап: +${t.rewardCoins} 🪙 · Статус: ${t.status === 'Reward Claimed' ? 'Получено ✓' : t.status === 'Completed' ? 'Готово!' : 'В процессе'}</div>
      </div>
      <div class="modal-actions"></div>
    `;
    const btn = document.createElement('button');
    btn.className = t.status === 'Completed' ? 'pill-btn green' : 'pill-btn orange';
    btn.disabled = t.status !== 'Completed';
    btn.textContent = t.status === 'Reward Claimed' ? '✓' : t.status === 'Completed' ? `Забрать +${t.rewardCoins}🪙` : `${t.progress}/${t.target}`;
    btn.addEventListener('click', () => {
      const res = game.claimProjectTask(ap.id, t.id);
      if (res.ok) {
        showToast(`Этап выполнен! +${res.rewardCoins} 🪙`);
        renderEmpireModalBody('projects');
      }
    });
    row.querySelector('.modal-actions').appendChild(btn);
    els.modalBody.appendChild(row);
  }

  const finishBtn = document.createElement('button');
  finishBtn.className = ap.status === 'Completed' ? 'pill-btn green modal-footer-btn' : 'pill-btn orange modal-footer-btn';
  finishBtn.disabled = ap.status !== 'Completed';
  finishBtn.textContent =
    ap.status === 'Reward Claimed'
      ? 'Все 5 Великих проектов завершены! 👑'
      : ap.status === 'Completed'
        ? `🎉 Завершить проект (+${ap.reward.coins} 🪙 +${ap.reward.gems} 💎)`
        : `Выполнено заданий: ${ap.completedCount} из ${ap.totalTasks}`;
  finishBtn.addEventListener('click', () => {
    const res = game.claimGrandProject(ap.id);
    if (res.ok) {
      showToast(`🏆 Проект завершён! +${res.reward.coins} 🪙 +${res.reward.gems} 💎!`);
      renderEmpireModalBody('projects');
    }
  });
  els.modalBody.appendChild(finishBtn);
}

async function loadAndRenderSocial(query = '') {
  if (!els.socialList) return;
  els.socialList.innerHTML = '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-title">Загрузка...</div></div></div>';

  const [listData, searchData] = await Promise.all([
    apiGetFriendsList(),
    query ? apiSearchFriends(query) : Promise.resolve(null),
  ]);

  els.socialList.innerHTML = '';

  if (!listData && !searchData) {
    els.socialList.innerHTML = `
      <div class="modal-item-row">
        <div class="modal-item-icon"><span class="emoji-item-icon">👥</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Сообщество работает в Telegram</div>
          <div class="modal-item-sub">Откройте игру через бота, чтобы искать друзей, дарить подарки и ходить в гости на фермы!</div>
        </div>
      </div>`;
    return;
  }

  if (searchData?.players?.length) {
    const h = document.createElement('div');
    h.className = 'section-subhead';
    h.textContent = '🔍 Результаты поиска';
    els.socialList.appendChild(h);
    for (const p of searchData.players) {
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🧑‍🌾</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${p.name}</div>
          <div class="modal-item-sub">Уровень ${p.level}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const addBtn = document.createElement('button');
      addBtn.className = 'pill-btn green';
      addBtn.textContent = '+ Друг';
      addBtn.addEventListener('click', async () => {
        const res = await apiRequestFriend(p.telegram_id);
        if (res?.ok) showToast(`Заявка отправлена: ${p.name}`);
      });
      const visitBtn = document.createElement('button');
      visitBtn.className = 'pill-btn blue';
      visitBtn.textContent = 'В гости';
      visitBtn.addEventListener('click', () => openVisitHostModal(p.telegram_id));
      row.querySelector('.modal-actions').append(addBtn, visitBtn);
      els.socialList.appendChild(row);
    }
  }

  if (listData?.gifts?.length) {
    const h = document.createElement('div');
    h.className = 'section-subhead';
    h.textContent = '🎁 Входящие подарки';
    els.socialList.appendChild(h);
    for (const g of listData.gifts) {
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🎁</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Подарок от ${g.sender_name}</div>
          <div class="modal-item-sub">+${g.amount} 🪙</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const claimBtn = document.createElement('button');
      claimBtn.className = 'pill-btn green';
      claimBtn.textContent = 'Забрать';
      claimBtn.addEventListener('click', async () => {
        const res = await apiClaimGift(g.id);
        if (res?.ok) {
          game.applyServerSnapshot(res);
          game.emit({ type: 'serverSync' });
          showToast(`Получен подарок +${res.amount} 🪙!`);
          loadAndRenderSocial(query);
        }
      });
      row.querySelector('.modal-actions').appendChild(claimBtn);
      els.socialList.appendChild(row);
    }
  }

  if (listData?.incoming?.length) {
    const h = document.createElement('div');
    h.className = 'section-subhead';
    h.textContent = '📩 Заявки в друзья';
    els.socialList.appendChild(h);
    for (const req of listData.incoming) {
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">👋</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${req.name}</div>
          <div class="modal-item-sub">Уровень ${req.level}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const accBtn = document.createElement('button');
      accBtn.className = 'pill-btn green';
      accBtn.textContent = 'Принять';
      accBtn.addEventListener('click', async () => {
        await apiAcceptFriend(req.friend_id);
        showToast(`${req.name} добавлен в друзья!`);
        loadAndRenderSocial(query);
      });
      row.querySelector('.modal-actions').appendChild(accBtn);
      els.socialList.appendChild(row);
    }
  }

  const fHead = document.createElement('div');
  fHead.className = 'section-subhead';
  fHead.textContent = `👥 Ваши друзья (${(listData?.friends || []).length})`;
  els.socialList.appendChild(fHead);

  if (!listData?.friends?.length) {
    const empty = document.createElement('div');
    empty.className = 'modal-item-row';
    empty.innerHTML = '<div class="modal-item-info"><div class="modal-item-sub">Пока нет друзей. Найдите игроков через поиск выше или пригласите друга!</div></div>';
    els.socialList.appendChild(empty);
  } else {
    for (const f of listData.friends) {
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `
        <div class="modal-item-icon"><span class="emoji-item-icon">🏡</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">${f.name}</div>
          <div class="modal-item-sub">Ур. ${f.level} · 🪙 ${f.coins} · ${f.status === 'accepted' ? 'Друг' : 'Ожидание'}</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const visitBtn = document.createElement('button');
      visitBtn.className = 'pill-btn blue';
      visitBtn.textContent = 'В гости';
      visitBtn.addEventListener('click', () => openVisitHostModal(f.friend_id));

      const remBtn = document.createElement('button');
      remBtn.className = 'pill-btn red';
      remBtn.textContent = '✕';
      remBtn.addEventListener('click', async () => {
        await apiRemoveFriend(f.friend_id);
        loadAndRenderSocial(query);
      });
      row.querySelector('.modal-actions').append(visitBtn, remBtn);
      els.socialList.appendChild(row);
    }
  }
}

async function openVisitHostModal(hostId) {
  openModal('visit', '🏡 В гостях на ферме');
  els.modalBody.innerHTML = '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-title">Загрузка фермы...</div></div></div>';
  const data = await apiVisitFarm(hostId);
  if (activeModalType !== 'visit') return;
  els.modalBody.innerHTML = '';
  if (!data?.ok) {
    els.modalBody.innerHTML = '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-title">Не удалось загрузить ферму</div></div></div>';
    return;
  }

  const infoRow = document.createElement('div');
  infoRow.className = 'modal-item-row';
  infoRow.innerHTML = `
    <div class="modal-item-icon"><span class="emoji-item-icon">🧑‍🌾</span></div>
    <div class="modal-item-info">
      <div class="modal-item-title">${data.host.name} (Ур. ${data.host.level})</div>
      <div class="modal-item-sub">Грядок: ${data.plots.length} · Животных: ${data.animals.length} · Декора: ${data.decor.length}</div>
    </div>
  `;
  els.modalBody.appendChild(infoRow);

  const helpBtn = document.createElement('button');
  helpBtn.className = data.alreadyHelpedToday ? 'pill-btn orange modal-footer-btn' : 'pill-btn green modal-footer-btn';
  helpBtn.disabled = data.alreadyHelpedToday;
  helpBtn.textContent = data.alreadyHelpedToday ? 'Сегодня вы уже помогли ✓' : '💧 Полить грядку друга (+15 🪙 +5 XP)';
  helpBtn.addEventListener('click', async () => {
    const res = await apiHelpHostFarm(hostId);
    if (res?.ok) {
      game.applyServerSnapshot(res);
      game.emit({ type: 'serverSync' });
      showToast('Вы помогли соседу! +15 🪙 +5 XP');
      openVisitHostModal(hostId);
    } else {
      showToast(res?.error || 'Не удалось помочь');
    }
  });
  els.modalBody.appendChild(helpBtn);

  const giftBtn = document.createElement('button');
  giftBtn.className = 'pill-btn blue modal-footer-btn';
  giftBtn.textContent = '🎁 Отправить подарок (+25 🪙 другу)';
  giftBtn.addEventListener('click', async () => {
    const res = await apiSendGift(hostId);
    if (res?.ok) showToast(`Подарок отправлен для ${data.host.name}!`);
  });
  els.modalBody.appendChild(giftBtn);
}

async function openLeaderboardModal(tabType = 'xp') {
  openModal('leaderboard', '🏆 Рейтинги и Турниры');
  els.modalBody.innerHTML = '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-title">Загрузка...</div></div></div>';

  const tabs = [
    { id: 'xp', label: '⭐ Опыт' },
    { id: 'wealth', label: '💰 Богатство' },
    { id: 'production', label: '🏭 Произв.' },
    { id: 'animals', label: '🐄 Скот' },
    { id: 'design', label: '🎨 Дизайн' },
    { id: 'competition', label: '🏅 Турнир' },
  ];

  const isComp = tabType === 'competition';
  const data = isComp ? await apiGetCompetition() : await apiGetLeaderboards(tabType);
  if (activeModalType !== 'leaderboard') return;
  els.modalBody.innerHTML = '';

  const tabsRow = document.createElement('div');
  tabsRow.className = 'tab-chips-row';
  for (const t of tabs) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `tab-chip ${t.id === tabType ? 'is-active' : ''}`;
    chip.textContent = t.label;
    chip.addEventListener('click', () => openLeaderboardModal(t.id));
    tabsRow.appendChild(chip);
  }
  els.modalBody.appendChild(tabsRow);

  if (isComp) {
    if (!data?.ok) {
      els.modalBody.innerHTML += '<div class="modal-item-row"><div class="modal-item-info"><div class="modal-item-sub">Откройте в Telegram для участия в недельном чемпионате!</div></div></div>';
      return;
    }
    const hdr = document.createElement('div');
    hdr.className = 'modal-item-row';
    hdr.innerHTML = `<div class="modal-item-info"><div class="modal-item-title">${data.title}</div><div class="modal-item-sub">Ваша лига: <b>${data.league.name}</b></div></div>`;
    els.modalBody.appendChild(hdr);
    for (let i = 0; i < data.entries.length; i++) {
      const e = data.entries[i];
      const row = document.createElement('div');
      row.className = 'modal-item-row';
      row.innerHTML = `<div class="modal-item-info"><div class="modal-item-title">#${i + 1} ${e.name} (Ур. ${e.level})</div><div class="modal-item-sub">Очки турнира: <b>${e.score}</b></div></div>`;
      els.modalBody.appendChild(row);
    }
    return;
  }

  const players = data?.players || (await fetchLeaderboard());
  if (!players) {
    els.modalBody.innerHTML += `
      <div class="modal-item-row">
        <div class="modal-item-icon"><span class="emoji-item-icon">📡</span></div>
        <div class="modal-item-info">
          <div class="modal-item-title">Сервер недоступен</div>
          <div class="modal-item-sub">Проверьте подключение к Cloudflare Worker.</div>
        </div>
      </div>`;
    return;
  }

  players.forEach((p, idx) => {
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
    const canHelp = game.canHelpNeighbor(p.telegram_id);
    const metricText = p.metric !== undefined ? ` · Показатель: ${p.metric}` : '';
    const row = document.createElement('div');
    row.className = 'modal-item-row';
    row.innerHTML = `
      <div class="modal-item-icon"><span class="emoji-item-icon">${medal}</span></div>
      <div class="modal-item-info">
        <div class="modal-item-title">${p.name}${p.username ? ` (@${p.username})` : ''}</div>
        <div class="modal-item-sub">Уровень ${p.level} · 🪙 ${p.coins}${metricText}</div>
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
document.getElementById('btn-help').addEventListener('click', openHelpModal);
document.getElementById('btn-leaderboard').addEventListener('click', () => openLeaderboardModal('xp'));
if (els.nextStepBar) {
  els.nextStepBar.addEventListener('click', () => {
    if (nextStepAction) nextStepAction();
  });
}
if (els.friendSearchBtn) {
  els.friendSearchBtn.addEventListener('click', () => loadAndRenderSocial(els.friendSearchInput?.value || ''));
}
document.getElementById('btn-invite').addEventListener('click', openInviteModal);
document.getElementById('btn-sound').addEventListener('click', () => {
  const on = game.toggleSound();
  showToast(on ? 'Звук включён 🔊' : 'Звук выключен 🔇');
});
document.getElementById('bonus-btn').addEventListener('click', openBonusModal);
document.getElementById('level-panel').addEventListener('click', openBonusModal);
document.getElementById('hotspot-cat').addEventListener('click', openCatModal);
if (els.empireProjectCard) {
  els.empireProjectCard.addEventListener('click', () => openEmpireModal('projects'));
}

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
    if (activeTab === 'bakery') renderBakeryScreen();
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
