import { BUILDINGS, COUNTRIES, PROVINCES, UNITS } from '../shared/world.js?v=wc1';
import { EmpireGame } from './empire.js?v=wc1';

const game = new EmpireGame();

const els = {
  countryScreen: document.getElementById('country-select-screen'),
  countryGrid: document.getElementById('country-grid'),
  gameScreen: document.getElementById('game-screen'),
  hudFlag: document.getElementById('hud-flag'),
  hudName: document.getElementById('hud-name'),
  hudProvinces: document.getElementById('hud-provinces'),
  hudCoins: document.getElementById('hud-coins'),
  hudCoinsRate: document.getElementById('hud-coins-rate'),
  hudRes: document.getElementById('hud-res'),
  hudResRate: document.getElementById('hud-res-rate'),
  hudPower: document.getElementById('hud-power'),
  worldSvg: document.getElementById('world-svg'),
  provinceCard: document.getElementById('province-card'),
  pendingIncome: document.getElementById('pending-income'),
  economyList: document.getElementById('economy-list'),
  armySummary: document.getElementById('army-summary'),
  armyList: document.getElementById('army-list'),
  rankList: document.getElementById('rank-list'),
  toastBox: document.getElementById('toast-box'),
};

let activeTab = 'map';

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  els.toastBox.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

function renderCountrySelect() {
  els.countryGrid.innerHTML = '';
  for (const c of Object.values(COUNTRIES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'country-card';
    btn.innerHTML = `
      <span class="country-flag">${c.flag}</span>
      <span class="country-name">${c.name}</span>
      <span class="country-bonus">${c.bonusText}</span>
    `;
    btn.addEventListener('click', () => {
      game.chooseCountry(c.id);
      showToast(`Вы возглавили державу: ${c.flag} ${c.name}!`);
    });
    els.countryGrid.appendChild(btn);
  }
}

function renderHUD() {
  const c = game.getCountry();
  if (!c || !game.state) return;
  const rates = game.getIncomeRates();
  const pending = game.getPendingIncome();

  els.hudFlag.textContent = c.flag;
  els.hudName.textContent = c.name;
  els.hudProvinces.textContent = `🗺️ ${Object.keys(game.state.owned).length}/${PROVINCES.length}`;
  els.hudCoins.textContent = String(game.state.coins);
  els.hudCoinsRate.textContent = `💰 +${rates.coinsPerMin}/м`;
  els.hudRes.textContent = String(game.state.res);
  els.hudResRate.textContent = `🛢️ +${rates.resPerMin}/м`;
  els.hudPower.textContent = String(game.getArmyPower());
  els.pendingIncome.textContent = `${pending.coins} 💰 · ${pending.res} 🛢️`;
}

function renderMap() {
  const c = game.getCountry();
  if (!c || !game.state) return;

  // Draw dashed sea/land connection lines first
  const lines = [];
  const drawn = new Set();
  for (const p of PROVINCES) {
    for (const nId of p.neighbors) {
      const key = [p.id, nId].sort().join(':');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const n = PROVINCES.find((x) => x.id === nId);
      if (n) {
        lines.push(`<line x1="${p.x}" y1="${p.y}" x2="${n.x}" y2="${n.y}" stroke="rgba(148,163,184,0.22)" stroke-width="1" stroke-dasharray="2 2"/>`);
      }
    }
  }

  const polys = PROVINCES.map((p) => {
    const isOwned = Boolean(game.state.owned[p.id]);
    const isAdj = game.isAdjacentToOwned(p.id);
    const isSel = game.state.selectedProvince === p.id;
    const fill = isOwned ? c.color : isAdj ? '#475569' : '#263547';
    const cls = `prov-poly ${isAdj ? 'is-attackable' : ''} ${isSel ? 'is-selected' : ''}`;
    const sub = isOwned ? '★' : isAdj ? `🛡️${p.defense}` : '';
    return `
      <g data-prov="${p.id}">
        <polygon points="${p.poly}" fill="${fill}" class="${cls}"></polygon>
        <text x="${p.x}" y="${p.y - 1}" class="prov-label">${p.name}</text>
        ${sub ? `<text x="${p.x}" y="${p.y + 7}" class="prov-sub">${sub}</text>` : ''}
      </g>`;
  });

  els.worldSvg.innerHTML = lines.join('') + polys.join('');
  els.worldSvg.querySelectorAll('g[data-prov]').forEach((g) => {
    g.addEventListener('click', () => {
      game.state.selectedProvince = g.dataset.prov;
      renderMap();
      renderProvinceCard();
    });
  });
}

function renderProvinceCard() {
  const provId = game.state.selectedProvince;
  const prov = PROVINCES.find((p) => p.id === provId) || PROVINCES[0];
  const owned = game.state.owned[prov.id];
  const isAdj = game.isAdjacentToOwned(prov.id);

  if (owned) {
    els.provinceCard.innerHTML = `
      <div class="prov-card-head">
        <span class="prov-card-title">${prov.name}</span>
        <span class="prov-card-badge">Ваша провинция</span>
      </div>
      <div class="prov-card-sub">
        Базовый доход: +${prov.coinBonus} 💰/м · +${prov.resBonus} 🛢️/м · Постройки: 🏭${owned.factory || 0} 🛢️${owned.mine || 0} 🏰${owned.fort || 0}
      </div>
      <div class="actions-row" id="prov-actions"></div>
    `;
    const row = els.provinceCard.querySelector('#prov-actions');
    for (const bId of ['factory', 'mine', 'fort']) {
      const b = BUILDINGS[bId];
      const cost = game.getBuildCost(prov.id, bId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'act-btn blue';
      btn.disabled = game.state.coins < cost.coins || game.state.res < cost.res;
      btn.innerHTML = `<span>${b.icon} ${b.name}</span><span>${cost.coins}💰 ${cost.res}🛢️</span>`;
      btn.addEventListener('click', () => {
        const res = game.buildInProvince(prov.id, bId);
        if (res.ok) showToast(`Построено: ${b.name} в ${prov.name}!`);
        else showToast(res.reason);
      });
      row.appendChild(btn);
    }
    return;
  }

  const myPower = game.getArmyPower();
  const canWin = myPower >= prov.defense;
  els.provinceCard.innerHTML = `
    <div class="prov-card-head">
      <span class="prov-card-title">${prov.name}</span>
      <span class="prov-card-badge enemy">${isAdj ? `Оборона: 🛡️ ${prov.defense}` : 'Далеко'}</span>
    </div>
    <div class="prov-card-sub">
      ${isAdj
        ? `Ваша мощь: ⚔️ ${myPower} vs 🛡️ ${prov.defense} · Награда за захват: +${prov.defense * 2} 💰`
        : 'Захватите соседнюю провинцию, чтобы добраться сюда!'}
    </div>
    <div class="actions-row two" id="prov-actions"></div>
  `;

  if (isAdj) {
    const row = els.provinceCard.querySelector('#prov-actions');
    const atkBtn = document.createElement('button');
    atkBtn.type = 'button';
    atkBtn.className = canWin ? 'act-btn red' : 'act-btn gold';
    atkBtn.innerHTML = `<span>⚔️ Атаковать</span><span>${canWin ? 'Победа!' : `Нужно ${prov.defense}⚔️`}</span>`;
    atkBtn.addEventListener('click', () => {
      const res = game.attackProvince(prov.id);
      if (res.ok) {
        showToast(
          res.totalOwned === PROVINCES.length
            ? `👑 ПОБЕДА! Вы покорили весь мир!`
            : `⚔️ ${prov.name} захвачена! +${res.lootCoins} 💰`
        );
      } else {
        showToast(res.reason);
      }
    });

    const trdBtn = document.createElement('button');
    trdBtn.type = 'button';
    trdBtn.className = 'act-btn green';
    trdBtn.innerHTML = `<span>🤝 Торговля</span><span>+80 💰 +25 🛢️</span>`;
    trdBtn.addEventListener('click', () => {
      const res = game.tradeWithProvince(prov.id);
      if (res.ok) showToast(`Торговый пакт с ${prov.name}: +80 💰 +25 🛢️`);
      else showToast(res.reason);
    });
    row.append(atkBtn, trdBtn);
  }
}

function renderEconomy() {
  els.economyList.innerHTML = '';
  for (const provId of Object.keys(game.state.owned)) {
    const prov = PROVINCES.find((p) => p.id === provId);
    const owned = game.state.owned[provId];
    const fCost = game.getBuildCost(provId, 'factory');
    const mCost = game.getBuildCost(provId, 'mine');

    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
      <div class="list-item-left">
        <span class="list-ico">🏙️</span>
        <div>
          <div class="list-title">${prov.name}</div>
          <div class="list-sub">🏭 Заводов: ${owned.factory || 0} · 🛢️ Вышек: ${owned.mine || 0}</div>
        </div>
      </div>
      <div class="list-btns"></div>
    `;

    const fBtn = document.createElement('button');
    fBtn.className = 'mini-btn';
    fBtn.disabled = game.state.coins < fCost.coins || game.state.res < fCost.res;
    fBtn.textContent = `+🏭 (${fCost.coins}💰)`;
    fBtn.addEventListener('click', () => {
      const res = game.buildInProvince(provId, 'factory');
      if (!res.ok) showToast(res.reason);
    });

    const mBtn = document.createElement('button');
    mBtn.className = 'mini-btn green';
    mBtn.disabled = game.state.coins < mCost.coins || game.state.res < mCost.res;
    mBtn.textContent = `+🛢️ (${mCost.coins}💰)`;
    mBtn.addEventListener('click', () => {
      const res = game.buildInProvince(provId, 'mine');
      if (!res.ok) showToast(res.reason);
    });

    item.querySelector('.list-btns').append(fBtn, mBtn);
    els.economyList.appendChild(item);
  }
}

function renderArmy() {
  const c = game.getCountry();
  els.armySummary.innerHTML = `
    <div class="summary-title">⚔️ Общая мощь армии: ${game.getArmyPower()}</div>
    <div class="summary-sub">Бонус страны (${c.flag} ${c.name}): ${c.bonusText}</div>
  `;

  els.armyList.innerHTML = '';
  for (const u of Object.values(UNITS)) {
    const count = game.state.army[u.id] || 0;
    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
      <div class="list-item-left">
        <span class="list-ico">${u.icon}</span>
        <div>
          <div class="list-title">${u.name} (×${count})</div>
          <div class="list-sub">Сила: +${u.power} · Цена: ${u.costCoins} 💰, ${u.costRes} 🛢️</div>
        </div>
      </div>
      <div class="list-btns"></div>
    `;

    const b1 = document.createElement('button');
    b1.className = 'mini-btn';
    b1.disabled = game.state.coins < u.costCoins || game.state.res < u.costRes;
    b1.textContent = '+1';
    b1.addEventListener('click', () => {
      const res = game.recruitUnit(u.id, 1);
      if (!res.ok) showToast(res.reason);
    });

    const b5 = document.createElement('button');
    b5.className = 'mini-btn green';
    b5.disabled = game.state.coins < u.costCoins * 5 || game.state.res < u.costRes * 5;
    b5.textContent = '+5';
    b5.addEventListener('click', () => {
      const res = game.recruitUnit(u.id, 5);
      if (!res.ok) showToast(res.reason);
    });

    item.querySelector('.list-btns').append(b1, b5);
    els.armyList.appendChild(item);
  }
}

async function renderLeaderboard() {
  els.rankList.innerHTML = '<div class="list-item"><div class="list-sub">Загрузка рейтинга...</div></div>';
  const players = await game.fetchLeaderboard();
  els.rankList.innerHTML = '';
  if (!players.length) {
    els.rankList.innerHTML = '<div class="list-item"><div class="list-sub">Пока нет записей. Сыграйте в Telegram!</div></div>';
    return;
  }
  players.forEach((p, idx) => {
    const c = COUNTRIES[p.country_id] || { flag: '🌍', name: 'Империя' };
    const row = document.createElement('div');
    row.className = 'list-item';
    row.innerHTML = `
      <div class="list-item-left">
        <span class="list-ico">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}</span>
        <div>
          <div class="list-title">${c.flag} ${p.name}</div>
          <div class="list-sub">Провинций: ${p.provinces_count}/18 · Мощь: ⚔️ ${p.army_power} · 💰 ${p.coins}</div>
        </div>
      </div>
    `;
    els.rankList.appendChild(row);
  });
}

function renderAll() {
  if (!game.state) {
    els.countryScreen.hidden = false;
    els.gameScreen.hidden = true;
    renderCountrySelect();
    return;
  }
  els.countryScreen.hidden = true;
  els.gameScreen.hidden = false;
  renderHUD();
  renderMap();
  renderProvinceCard();
  renderEconomy();
  renderArmy();
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.toggle('is-active', v.id === `tab-${activeTab}`));
    if (activeTab === 'rank') renderLeaderboard();
  });
});

document.getElementById('btn-collect-income').addEventListener('click', () => {
  const res = game.collectIncome();
  if (res.ok) showToast(`Собрано: +${res.coins} 💰 и +${res.res} 🛢️`);
  else showToast(res.reason);
});

setInterval(() => {
  if (game.state) {
    const pending = game.getPendingIncome();
    els.pendingIncome.textContent = `${pending.coins} 💰 · ${pending.res} 🛢️`;
  }
}, 2000);

game.subscribe(renderAll);
game.init();
