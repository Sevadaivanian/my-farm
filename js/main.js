import { CROPS, CROP_ORDER, getCropSvg, xpForLevel } from './crops.js';
import { FarmGame } from './game.js';
import { telegram } from './telegram.js';

const game = new FarmGame();

const els = {
  levelLabel: document.getElementById('level-label'),
  xpBarFill: document.getElementById('xp-bar-fill'),
  xpBarText: document.getElementById('xp-bar-text'),
  coinsValue: document.getElementById('coins-value'),
  plotsGrid: document.getElementById('plots-grid'),
  warehouseItems: document.getElementById('warehouse-items'),
  readyBadge: document.getElementById('ready-badge'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  modalClose: document.getElementById('modal-close'),
  fxLayer: document.getElementById('fx-layer'),
  toastContainer: document.getElementById('toast-container'),
};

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
  const rect = targetEl ? targetEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0 };
  const fx = document.createElement('div');
  fx.className = 'floating-fx';
  fx.textContent = text;
  fx.style.left = `${rect.left + rect.width / 2}px`;
  fx.style.top = `${rect.top + 16}px`;
  els.fxLayer.appendChild(fx);
  setTimeout(() => fx.remove(), 1100);
}

function renderHUD() {
  const { level, xp, coins } = game.state;
  const needed = xpForLevel(level);
  const pct = Math.min(100, Math.round((xp / needed) * 100));

  els.levelLabel.textContent = `Уровень ${level}`;
  els.xpBarFill.style.width = `${pct}%`;
  els.xpBarText.textContent = `${xp} / ${needed} Опыт`;
  els.coinsValue.textContent = String(coins);

  const now = Date.now();
  const readyCount = game.state.plots.filter((p) => game.getPlotStatus(p, now).status === 'ready').length;
  if (readyCount > 0) {
    els.readyBadge.textContent = String(readyCount);
    els.readyBadge.hidden = false;
  } else {
    els.readyBadge.hidden = true;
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

      const waterHtml =
        info.status === 'growing' && !plot.watered
          ? '<span class="plot-water-tag">💧 Полить</span>'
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
          `;

      soil.innerHTML = `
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
    card.addEventListener('click', () => handlePlotTap(index, card));
    els.plotsGrid.appendChild(card);
  });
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
      if (count > 0) {
        openSellModal();
      } else {
        openShopModal();
      }
    });
    els.warehouseItems.appendChild(slot);
  }
}

function renderAll() {
  renderHUD();
  renderPlots();
  renderWarehouse();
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
      if (res.leveledUp) {
        showToast(`🎉 Новый уровень ${game.state.level}!`);
      }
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
  activeModalType = type;
  els.modalTitle.textContent = title;
  els.modalBackdrop.hidden = false;
  renderActiveModal();
}

function closeModal() {
  activeModalType = null;
  pendingPlotIndex = null;
  els.modalBackdrop.hidden = true;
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
  openModal('shop', 'Магазин семян');
}

function openSellModal() {
  openModal('sell', 'Продать урожай');
}

function openBonusModal() {
  openModal('bonus', 'Фермерский бонус');
}

function renderActiveModal() {
  els.modalBody.innerHTML = '';

  if (activeModalType === 'plant') {
    for (const cropId of CROP_ORDER) {
      const crop = CROPS[cropId];
      const locked = game.state.level < crop.unlockLevel;
      const seedCount = game.state.seeds[cropId] || 0;
      const canBuyAndPlant = game.state.coins >= crop.seedPrice;

      const row = document.createElement('div');
      row.className = `modal-item-row ${locked ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon">${getCropSvg(cropId, 'mature')}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${crop.name}</div>
          <div class="modal-item-sub">
            ⏱ ${crop.growSeconds}с · ⭐ +${crop.xp} XP · Семян: <b>${seedCount}</b>
          </div>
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
          } else {
            showToast(res.reason);
          }
        });
      } else {
        btn.className = 'pill-btn blue';
        btn.disabled = !canBuyAndPlant;
        btn.textContent = `Купить и посадить (${crop.seedPrice} 🪙)`;
        btn.addEventListener('click', () => {
          const res = game.plant(pendingPlotIndex, cropId, true);
          if (res.ok) {
            closeModal();
            showToast(`Куплено и посажено: ${crop.name}`);
          } else {
            showToast(res.reason);
          }
        });
      }

      actions.appendChild(btn);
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
          <div class="modal-item-sub">
            Цена: ${crop.seedPrice} 🪙 · Продажа: ${crop.sellPrice} 🪙/шт (×3) · У вас: <b>${seedCount}</b>
          </div>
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
        buy1.textContent = `Купить ×1 (${crop.seedPrice} 🪙)`;
        buy1.addEventListener('click', () => {
          const res = game.buySeed(cropId, 1);
          if (!res.ok) showToast(res.reason);
        });

        const buy5 = document.createElement('button');
        buy5.className = 'pill-btn green';
        buy5.disabled = game.state.coins < crop.seedPrice * 5;
        buy5.textContent = `Купить ×5 (${crop.seedPrice * 5} 🪙)`;
        buy5.addEventListener('click', () => {
          const res = game.buySeed(cropId, 5);
          if (!res.ok) showToast(res.reason);
        });

        actions.appendChild(buy1);
        actions.appendChild(buy5);
      }
      els.modalBody.appendChild(row);
    }

    const nextCost = game.getNextPlotCost();
    if (nextCost !== null) {
      const plotRow = document.createElement('div');
      plotRow.className = 'modal-item-row';
      plotRow.innerHTML = `
        <div class="modal-item-icon" style="display:flex;align-items:center;justify-content:center;font-size:28px;">🌱</div>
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
    for (const cropId of CROP_ORDER) {
      const crop = CROPS[cropId];
      const count = game.state.inventory[cropId] || 0;
      totalValue += count * crop.sellPrice;

      const row = document.createElement('div');
      row.className = `modal-item-row ${count === 0 ? 'locked' : ''}`;
      row.innerHTML = `
        <div class="modal-item-icon">${getCropSvg(cropId, 'mature')}</div>
        <div class="modal-item-info">
          <div class="modal-item-title">${crop.name} (×${count})</div>
          <div class="modal-item-sub">Цена: ${crop.sellPrice} 🪙 за 1 шт.</div>
        </div>
        <div class="modal-actions"></div>
      `;
      const actions = row.querySelector('.modal-actions');

      const sell1 = document.createElement('button');
      sell1.className = 'pill-btn orange';
      sell1.disabled = count === 0;
      sell1.textContent = `Продать ×1 (+${crop.sellPrice} 🪙)`;
      sell1.addEventListener('click', () => {
        const res = game.sellCrop(cropId, 1);
        if (res.ok) showToast(`+${res.earned} 🪙`);
      });
      actions.appendChild(sell1);

      if (count > 1) {
        const sellAllCrop = document.createElement('button');
        sellAllCrop.className = 'pill-btn green';
        sellAllCrop.textContent = `Все (+${count * crop.sellPrice} 🪙)`;
        sellAllCrop.addEventListener('click', () => {
          const res = game.sellCrop(cropId, count);
          if (res.ok) showToast(`+${res.earned} 🪙`);
        });
        actions.appendChild(sellAllCrop);
      }

      els.modalBody.appendChild(row);
    }

    const sellAllBtn = document.createElement('button');
    sellAllBtn.className = 'pill-btn green modal-footer-btn';
    sellAllBtn.disabled = totalValue === 0;
    sellAllBtn.textContent =
      totalValue > 0 ? `Продать весь урожай (+${totalValue} 🪙)` : 'Склад пуст';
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

  if (activeModalType === 'bonus') {
    const canClaim = game.canClaimBonus();
    const reward = 150 + (game.state.level - 1) * 50;
    const userName = telegram.getUserName();

    const infoRow = document.createElement('div');
    infoRow.className = 'modal-item-row';
    infoRow.innerHTML = `
      <div class="modal-item-icon" style="display:flex;align-items:center;justify-content:center;font-size:30px;">🎁</div>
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
      if (res.ok) {
        showToast(`Получено +${res.reward} 🪙!`);
      }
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

// Button bindings
document.getElementById('btn-plant').addEventListener('click', () => openPlantModal(null));
document.getElementById('btn-shop').addEventListener('click', openShopModal);
document.getElementById('btn-sell').addEventListener('click', openSellModal);
document.getElementById('bonus-btn').addEventListener('click', openBonusModal);
document.getElementById('level-panel').addEventListener('click', openBonusModal);

document.getElementById('btn-harvest').addEventListener('click', (e) => {
  const res = game.harvestAll();
  if (!res.ok) {
    showToast(res.reason);
    return;
  }
  const totalCount = res.items.reduce((acc, item) => acc + item.amount, 0);
  spawnFloatingFx(`+${totalCount} ур. +${res.xp} XP`, e.currentTarget);
  if (res.leveledUp) {
    showToast(`🎉 Уровень повышен до ${game.state.level}!`);
  } else {
    showToast(`Собрано урожая: ${totalCount} шт.`);
  }
});

// Cute interactive critters on the farm
document.getElementById('hotspot-cat').addEventListener('click', (e) => {
  telegram.haptic('light');
  spawnFloatingFx('Мяу! 🐱', e.currentTarget);
});

document.getElementById('hotspot-chicken').addEventListener('click', (e) => {
  telegram.haptic('light');
  spawnFloatingFx('Ко-ко-ко! 🐔', e.currentTarget);
});

els.modalClose.addEventListener('click', closeModal);
els.modalBackdrop.addEventListener('click', (e) => {
  if (e.target === els.modalBackdrop) closeModal();
});

// Live 1-second timer update
setInterval(() => {
  const now = Date.now();
  let needsFullPlotRender = false;

  game.state.plots.forEach((plot, index) => {
    const info = game.getPlotStatus(plot, now);
    const timerEl = els.plotsGrid.querySelector(`[data-timer-plot="${index}"]`);
    if (info.status === 'growing' && timerEl) {
      timerEl.textContent = `🕒 ${formatTime(info.remainingMs)}`;
    } else if (info.status === 'ready' && timerEl) {
      needsFullPlotRender = true;
    }
  });

  if (needsFullPlotRender) {
    renderHUD();
    renderPlots();
  }
}, 1000);

game.subscribe(renderAll);
game.init();
