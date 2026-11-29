import {
  CONTRACT_TIERS,
  ENTERPRISES,
  RECIPES,
  RESOURCES,
  RESOURCE_ORDER,
  TERRITORIES,
  TRADE_ROUTES,
  getWarehouseUpgradeCost,
  getXpForLevel,
} from '../shared/trade_economy.js?v=te1';
import { teApi } from './trade_api.js?v=te1';

let state = null;
let serverOffset = 0;
let activeTab = 'empire';
let rankType = 'capital';
let isBusy = false;

const els = {
  hudLevel: document.getElementById('hud-level'),
  hudXpFill: document.getElementById('hud-xp-fill'),
  hudXpTxt: document.getElementById('hud-xp-txt'),
  hudCoins: document.getElementById('hud-coins'),
  hudGems: document.getElementById('hud-gems'),
  settlementSvg: document.getElementById('settlement-svg'),
  empireSummary: document.getElementById('empire-summary'),
  productionList: document.getElementById('production-list'),
  marketList: document.getElementById('market-list'),
  tradeList: document.getElementById('trade-list'),
  allianceList: document.getElementById('alliance-list'),
  dotProd: document.getElementById('dot-prod'),
  dotTrade: document.getElementById('dot-trade'),
  toastBox: document.getElementById('te-toast-box'),
};

function nowServer() {
  return Date.now() + serverOffset;
}

function fmtTime(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'te-toast';
  el.textContent = msg;
  els.toastBox.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

async function runAction(promiseFn, successMsg = '') {
  if (isBusy) return;
  isBusy = true;
  try {
    const res = await promiseFn();
    if (res?.ok) {
      applySnapshot(res);
      if (successMsg) toast(successMsg);
    } else if (res?.error) {
      toast(res.error);
    }
  } finally {
    isBusy = false;
  }
}

function applySnapshot(snap) {
  if (!snap || !snap.player) return;
  if (snap.serverTime) serverOffset = snap.serverTime - Date.now();
  state = snap;
  renderAll();
}

function resBadgeHtml(itemId) {
  const r = RESOURCES[itemId] || { name: itemId, color: '#475569' };
  const abbr = r.name.slice(0, 2).toUpperCase();
  return `<div class="res-badge" style="background:${r.color}">${abbr}</div>`;
}

function renderHUD() {
  const p = state.player;
  const needed = getXpForLevel(p.level);
  const pct = Math.min(100, Math.round((p.xp / needed) * 100));
  els.hudLevel.textContent = `Ур. ${p.level} · ${p.title || 'Основатель'}`;
  els.hudXpFill.style.width = `${pct}%`;
  els.hudXpTxt.textContent = `${p.xp} / ${needed} XP`;
  els.hudCoins.textContent = String(p.coins);
  els.hudGems.textContent = String(p.gems);

  const now = nowServer();
  els.dotProd.hidden = !(state.productionQueue || []).some((j) => now >= j.completes_at);
  els.dotTrade.hidden = !(state.tradeRoutes || []).some((r) => now >= r.completes_at);
}

function renderSettlementSvg() {
  const built = new Set((state.enterprises || []).map((e) => e.enterprise_id));
  const unlockedZones = new Set(state.territories || ['core']);
  const now = nowServer();

  const nodes = [
    { id: 'sawmill', x: 74, y: 74, label: 'Лесопилка', tab: 'production', zone: 'core' },
    { id: 'quarry', x: 152, y: 54, label: 'Каменоломня', tab: 'production', zone: 'core' },
    { id: 'mill', x: 226, y: 72, label: 'Мельница', tab: 'production', zone: 'core' },
    { id: 'bakery', x: 146, y: 120, label: 'Пекарня', tab: 'production', zone: 'core' },
    { id: 'warehouse', x: 78, y: 138, label: `Склад ${state.player.warehouseUsed}/${state.player.warehouseCapacity}`, tab: 'market', zone: 'core', always: true },
    { id: 'port', x: 288, y: 156, label: 'Торг. порт', tab: 'trade', zone: 'core', always: true },
    { id: 'iron_mine', x: 292, y: 46, label: 'Жел. шахта', tab: 'production', zone: 'north_ridge' },
    { id: 'smelter', x: 304, y: 96, label: 'Металлургия', tab: 'production', zone: 'north_ridge' },
    { id: 'furniture_factory', x: 206, y: 148, label: 'Мебельная', tab: 'production', zone: 'east_quarter' },
    { id: 'workshop', x: 138, y: 172, label: 'Мастерская', tab: 'production', zone: 'east_quarter' },
  ];

  // Isometric terrain & roads
  let svg = `
    <polygon points="18,105 180,22 342,105 180,192" fill="#1e3a2f" stroke="#2d5a47" stroke-width="2"/>
    <polygon points="240,145 348,96 356,178 265,204" fill="#0d3b66" opacity="0.85"/>
    <path d="M78 138 L146 120 L226 72 M146 120 L288 156 M74 74 L152 54 L292 46" stroke="#64748b" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.5"/>
  `;

  for (const n of nodes) {
    const zoneOpen = unlockedZones.has(n.zone);
    const isBuilt = n.always || built.has(n.id);
    const activeJob = (state.productionQueue || []).find((j) => j.enterprise_id === n.id);
    const ready = activeJob && now >= activeJob.completes_at;

    const topColor = !zoneOpen ? '#334155' : !isBuilt ? '#475569' : ready ? '#10b981' : activeJob ? '#f59e0b' : n.always ? '#0ea5e9' : '#3b82f6';
    const sideColor = !zoneOpen ? '#1e293b' : !isBuilt ? '#334155' : ready ? '#047857' : activeJob ? '#b45309' : '#1d4ed8';

    svg += `
      <g class="map-node" data-go-tab="${n.tab}">
        <polygon points="${n.x},${n.y - 14} ${n.x + 22},${n.y - 4} ${n.x},${n.y + 6} ${n.x - 22},${n.y - 4}" fill="${topColor}" stroke="#0f172a" stroke-width="1.2"/>
        <polygon points="${n.x - 22},${n.y - 4} ${n.x},${n.y + 6} ${n.x},${n.y + 18} ${n.x - 22},${n.y + 8}" fill="${sideColor}" stroke="#0f172a" stroke-width="1"/>
        <polygon points="${n.x + 22},${n.y - 4} ${n.x},${n.y + 6} ${n.x},${n.y + 18} ${n.x + 22},${n.y + 8}" fill="#0f172a" opacity="0.55"/>
        <text x="${n.x}" y="${n.y + 28}" class="map-lbl">${n.label}</text>
      </g>
    `;
  }

  els.settlementSvg.innerHTML = svg;
  els.settlementSvg.querySelectorAll('.map-node').forEach((g) => {
    g.addEventListener('click', () => switchTab(g.dataset.goTab));
  });
}

function renderEmpireTab() {
  renderSettlementSvg();
  const now = nowServer();
  els.empireSummary.innerHTML = '';

  // Active productions
  const prodHead = document.createElement('div');
  prodHead.className = 'te-sec-title';
  prodHead.textContent = `Активные производства (${(state.productionQueue || []).length})`;
  els.empireSummary.appendChild(prodHead);

  if (!state.productionQueue?.length) {
    const empty = document.createElement('div');
    empty.className = 'te-card';
    empty.innerHTML = `<div class="te-card-row"><div class="te-card-sub">Предприятия простаивают. Запустите добычу или переработку!</div><button class="te-btn green" type="button">Запустить</button></div>`;
    empty.querySelector('button').addEventListener('click', () => switchTab('production'));
    els.empireSummary.appendChild(empty);
  } else {
    for (const j of state.productionQueue) {
      const ready = now >= j.completes_at;
      const card = document.createElement('div');
      card.className = 'te-card';
      card.innerHTML = `
        <div class="te-card-row">
          <div class="te-card-left">
            ${resBadgeHtml(j.output_id)}
            <div>
              <div class="te-card-title">${RESOURCES[j.output_id]?.name} ×${j.output_amount}</div>
              <div class="te-card-sub">${ENTERPRISES[j.enterprise_id]?.name} · ${ready ? 'Готово!' : fmtTime(j.completes_at - now)}</div>
            </div>
          </div>
          <button class="te-btn ${ready ? 'green' : 'slate'}" ${ready ? '' : 'disabled'}>${ready ? 'Забрать' : 'В работе'}</button>
        </div>`;
      if (ready) {
        card.querySelector('button').addEventListener('click', () =>
          runAction(() => teApi.collectProduction(j.id), `Получено: ${RESOURCES[j.output_id]?.name}`)
        );
      }
      els.empireSummary.appendChild(card);
    }
  }

  // Tasks & Next Goals
  const tHead = document.createElement('div');
  tHead.className = 'te-sec-title';
  tHead.textContent = 'Ближайшие цели';
  els.empireSummary.appendChild(tHead);

  for (const t of state.tasks || []) {
    if (t.status === 'claimed') continue;
    const card = document.createElement('div');
    card.className = 'te-card';
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${t.title} (${t.progress}/${t.target})</div>
          <div class="te-card-sub">Награда: +${t.rewardCoins} монет · +${t.rewardXp} XP</div>
        </div>
        <button class="te-btn ${t.status === 'completed' ? 'green' : 'slate'}" ${t.status === 'completed' ? '' : 'disabled'}>
          ${t.status === 'completed' ? 'Забрать' : `${t.progress}/${t.target}`}
        </button>
      </div>`;
    if (t.status === 'completed') {
      card.querySelector('button').addEventListener('click', () =>
        runAction(() => teApi.claimTask(t.id), `Награда получена: +${t.rewardCoins} монет!`)
      );
    }
    els.empireSummary.appendChild(card);
  }

  // Regional Project summary
  const reg = state.regionalProject;
  if (reg) {
    const rCard = document.createElement('div');
    rCard.className = 'te-card';
    rCard.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">Региональный проект: ${reg.title}</div>
          <div class="te-card-sub">Собрано: ${reg.currentAmount} / ${reg.targetAmount} · Ваш вклад: ${reg.myContribution}</div>
        </div>
        <button class="te-btn amber" type="button">Внести</button>
      </div>`;
    rCard.querySelector('button').addEventListener('click', () => switchTab('alliance'));
    els.empireSummary.appendChild(rCard);
  }
}

function renderProductionTab() {
  const now = nowServer();
  els.productionList.innerHTML = '';

  for (const entCfg of Object.values(ENTERPRISES)) {
    const ent = (state.enterprises || []).find((e) => e.enterprise_id === entCfg.id);
    const zoneOpen = (state.territories || []).includes(entCfg.zone);

    const card = document.createElement('div');
    card.className = `te-card ${!zoneOpen || state.player.level < entCfg.minLevel ? 'locked' : ''}`;

    if (!ent) {
      const mats = Object.entries(entCfg.buildMaterials || {})
        .map(([k, v]) => `${RESOURCES[k]?.name}: ${state.inventory[k] || 0}/${v}`)
        .join(', ');
      card.innerHTML = `
        <div class="te-card-row">
          <div>
            <div class="te-card-title">${entCfg.name}</div>
            <div class="te-card-sub">${entCfg.desc} · Ур. ${entCfg.minLevel}${mats ? ` · ${mats}` : ''}</div>
          </div>
          <button class="te-btn green" ${!zoneOpen || state.player.level < entCfg.minLevel ? 'disabled' : ''}>
            Построить (${entCfg.buildCost} 💰)
          </button>
        </div>`;
      card.querySelector('button').addEventListener('click', () =>
        runAction(() => teApi.buildEnterprise(entCfg.id), `Построено: ${entCfg.name}!`)
      );
      els.productionList.appendChild(card);
      continue;
    }

    const upgCost = entCfg.upgradeBaseCoins * ent.level;
    const jobs = (state.productionQueue || []).filter((j) => j.enterprise_id === entCfg.id);
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${entCfg.name} (Ур. ${ent.level}/${entCfg.maxLevel})</div>
          <div class="te-card-sub">Очередь: ${jobs.length}/${ent.level} · Скорость: +${(ent.level - 1) * 10}%</div>
        </div>
        ${ent.level < entCfg.maxLevel
          ? `<button class="te-btn amber" data-upg="${entCfg.id}">Улучшить (${upgCost} 💰)</button>`
          : '<span class="demand-tag high">Макс.</span>'}
      </div>
      <div class="te-btn-row" data-recipes="${entCfg.id}"></div>
    `;

    const upgBtn = card.querySelector(`[data-upg="${entCfg.id}"]`);
    if (upgBtn) {
      upgBtn.disabled = state.player.coins < upgCost;
      upgBtn.addEventListener('click', () =>
        runAction(() => teApi.upgradeEnterprise(entCfg.id), `${entCfg.name} улучшена!`)
      );
    }

    const recRow = card.querySelector(`[data-recipes="${entCfg.id}"]`);
    for (const j of jobs) {
      const ready = now >= j.completes_at;
      const jBtn = document.createElement('button');
      jBtn.className = `te-btn ${ready ? 'green' : 'slate'}`;
      jBtn.disabled = !ready;
      jBtn.textContent = ready
        ? `Забрать ${RESOURCES[j.output_id]?.name} ×${j.output_amount}`
        : `${RESOURCES[j.output_id]?.name} (${fmtTime(j.completes_at - now)})`;
      jBtn.addEventListener('click', () =>
        runAction(() => teApi.collectProduction(j.id), `Получено: ${RESOURCES[j.output_id]?.name}`)
      );
      recRow.appendChild(jBtn);
    }

    for (const r of RECIPES.filter((x) => x.enterpriseId === entCfg.id)) {
      const inText = Object.entries(r.inputs).map(([k, v]) => `${RESOURCES[k]?.name}×${v}`).join('+');
      const btn = document.createElement('button');
      btn.className = 'te-btn';
      btn.disabled = state.player.level < r.minLevel || jobs.length >= ent.level;
      btn.textContent = `${r.name}${inText ? ` (${inText})` : ''} · ${r.durationSec}с`;
      btn.addEventListener('click', () => runAction(() => teApi.startProduction(r.id), `Запущено: ${r.name}`));
      recRow.appendChild(btn);
    }

    els.productionList.appendChild(card);
  }
}

function renderMarketTab() {
  els.marketList.innerHTML = '';
  const p = state.player;
  const upg = getWarehouseUpgradeCost(p.warehouseCapacity);
  const fullWarn = p.warehouseUsed >= p.warehouseCapacity ? ' (ПЕРЕПОЛНЕН!)' : '';

  const whCard = document.createElement('div');
  whCard.className = 'te-card';
  whCard.innerHTML = `
    <div class="te-card-row">
      <div>
        <div class="te-card-title">Склад: ${p.warehouseUsed} / ${p.warehouseCapacity}${fullWarn}</div>
        <div class="te-card-sub">Расширение +25: ${upg.coins} 💰, ${upg.planks} досок, ${upg.stone} камня</div>
      </div>
      <button class="te-btn amber">Расширить</button>
    </div>`;
  whCard.querySelector('button').addEventListener('click', () =>
    runAction(() => teApi.upgradeWarehouse(), 'Склад расширен!')
  );
  els.marketList.appendChild(whCard);

  // Contracts
  const cHead = document.createElement('div');
  cHead.className = 'te-sec-title';
  cHead.textContent = 'Активные контракты';
  els.marketList.appendChild(cHead);

  for (const c of state.contracts || []) {
    const tierCfg = CONTRACT_TIERS[c.tier] || CONTRACT_TIERS.small;
    const reqTxt = Object.entries(c.requirements)
      .map(([k, v]) => `${RESOURCES[k]?.name}: ${state.inventory[k] || 0}/${v}`)
      .join(' · ');
    const can = Object.entries(c.requirements).every(([k, v]) => (state.inventory[k] || 0) >= v);

    const card = document.createElement('div');
    card.className = 'te-card';
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${tierCfg.name} · ${c.client_name}</div>
          <div class="te-card-sub">${reqTxt}</div>
          <div class="te-card-sub">Награда: +${c.reward_coins} 💰 · +${c.reward_xp} XP${c.reward_gems ? ` · +${c.reward_gems} 💎` : ''}</div>
        </div>
        <button class="te-btn ${can ? 'green' : 'slate'}" ${can ? '' : 'disabled'}>Выполнить</button>
      </div>`;
    card.querySelector('button').addEventListener('click', () =>
      runAction(() => teApi.completeContract(c.id), `Контракт выполнен! +${c.reward_coins} 💰`)
    );
    els.marketList.appendChild(card);
  }

  // Market Demand & Selling
  const mHead = document.createElement('div');
  mHead.className = 'te-sec-title';
  mHead.textContent = `Рынок (смена спроса через ${fmtTime(state.market.nextChangeAt - nowServer())})`;
  els.marketList.appendChild(mHead);

  for (const id of RESOURCE_ORDER) {
    const cfg = RESOURCES[id];
    const owned = state.inventory[id] || 0;
    const dem = state.market.demand[id] || { level: 'normal', label: 'Обычный спрос', mult: 1 };
    const price = Math.round(cfg.basePrice * dem.mult);

    const card = document.createElement('div');
    card.className = 'te-card';
    card.innerHTML = `
      <div class="te-card-row">
        <div class="te-card-left">
          ${resBadgeHtml(id)}
          <div>
            <div class="te-card-title">${cfg.name} (×${owned}) <span class="demand-tag ${dem.level}">${dem.label}</span></div>
            <div class="te-card-sub">Цена: ${price} 💰 · Вес: ${cfg.weight}</div>
          </div>
        </div>
        <div class="te-btn-row">
          <button class="te-btn amber" data-sell="1" ${owned < 1 ? 'disabled' : ''}>×1</button>
          <button class="te-btn green" data-sell="all" ${owned < 1 ? 'disabled' : ''}>Всё</button>
        </div>
      </div>`;
    card.querySelector('[data-sell="1"]').addEventListener('click', () =>
      runAction(() => teApi.sellGoods(id, 1), `Продано ×1 за ${price} 💰`)
    );
    card.querySelector('[data-sell="all"]').addEventListener('click', () =>
      runAction(() => teApi.sellGoods(id, owned), `Продано ×${owned}!`)
    );
    els.marketList.appendChild(card);
  }
}

function renderTradeTab() {
  const now = nowServer();
  els.tradeList.innerHTML = '';

  const actHead = document.createElement('div');
  actHead.className = 'te-sec-title';
  actHead.textContent = `Активные маршруты (${(state.tradeRoutes || []).length}/${state.player.transportSlots})`;
  els.tradeList.appendChild(actHead);

  for (const tr of state.tradeRoutes || []) {
    const ready = now >= tr.completes_at;
    const rt = TRADE_ROUTES.find((r) => r.id === tr.route_id);
    const card = document.createElement('div');
    card.className = 'te-card';
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${rt?.name || tr.route_id}: ${RESOURCES[tr.item_id]?.name} ×${tr.amount}</div>
          <div class="te-card-sub">Прибыль: +${tr.expected_coins} 💰 · ${ready ? 'Прибыл!' : fmtTime(tr.completes_at - now)}</div>
        </div>
        <button class="te-btn ${ready ? 'green' : 'slate'}" ${ready ? '' : 'disabled'}>${ready ? 'Забрать' : 'В пути'}</button>
      </div>`;
    if (ready) {
      card.querySelector('button').addEventListener('click', () =>
        runAction(() => teApi.collectTrade(tr.id), `Прибыль с маршрута: +${tr.expected_coins} 💰!`)
      );
    }
    els.tradeList.appendChild(card);
  }

  // Launch Trade Route
  const lHead = document.createElement('div');
  lHead.className = 'te-sec-title';
  lHead.textContent = 'Отправить торговый маршрут';
  els.tradeList.appendChild(lHead);

  const ownedItems = RESOURCE_ORDER.filter((id) => (state.inventory[id] || 0) > 0);
  for (const rt of TRADE_ROUTES) {
    const locked = state.player.level < rt.minLevel;
    const card = document.createElement('div');
    card.className = `te-card ${locked ? 'locked' : ''}`;
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${rt.name} (×${rt.profitMult} прибыли)</div>
          <div class="te-card-sub">Доставка: ${rt.durationSec}с · +${rt.xp} XP · с ${rt.minLevel} ур.</div>
        </div>
      </div>
      ${!locked && ownedItems.length
        ? `<div class="te-input-row">
             <select class="te-select">${ownedItems.map((id) => `<option value="${id}">${RESOURCES[id].name} (×${state.inventory[id]})</option>`).join('')}</select>
             <button class="te-btn green" type="button">Отправить ×3</button>
           </div>`
        : `<div class="te-card-sub">${locked ? `Откроется на ${rt.minLevel} уровне` : 'Нет товаров на складе'}</div>`}
    `;
    const btn = card.querySelector('button');
    if (btn) {
      btn.addEventListener('click', () => {
        const itemId = card.querySelector('select').value;
        const amt = Math.min(3, state.inventory[itemId] || 1);
        runAction(() => teApi.launchTrade(rt.id, itemId, amt), `Караван отправлен: ${rt.name}!`);
      });
    }
    els.tradeList.appendChild(card);
  }

  // Territories
  const terHead = document.createElement('div');
  terHead.className = 'te-sec-title';
  terHead.textContent = 'Расширение территории';
  els.tradeList.appendChild(terHead);

  for (const z of TERRITORIES) {
    const open = (state.territories || []).includes(z.id);
    const card = document.createElement('div');
    card.className = `te-card ${!open && state.player.level < z.minLevel ? 'locked' : ''}`;
    card.innerHTML = `
      <div class="te-card-row">
        <div>
          <div class="te-card-title">${z.name}</div>
          <div class="te-card-sub">${z.desc} · с ${z.minLevel} ур.</div>
        </div>
        <button class="te-btn ${open ? 'green' : 'amber'}" ${open || state.player.level < z.minLevel || state.player.coins < z.costCoins ? 'disabled' : ''}>
          ${open ? 'Открыто' : `Открыть (${z.costCoins} 💰)`}
        </button>
      </div>`;
    if (!open) {
      card.querySelector('button').addEventListener('click', () =>
        runAction(() => teApi.expandTerritory(z.id), `Открыта территория: ${z.name}!`)
      );
    }
    els.tradeList.appendChild(card);
  }
}

async function renderAllianceTab() {
  els.allianceList.innerHTML = '';
  const p = state.player;

  // Profile
  const prof = document.createElement('div');
  prof.className = 'te-card';
  prof.innerHTML = `
    <div class="te-card-title">Профиль: ${p.name} (${p.title})</div>
    <div class="te-card-sub">Уровень: ${p.level} · Предприятий: ${(state.enterprises || []).length}/8 · Оборот: ${p.totalTurnover} 💰 · Контрактов: ${p.contractsDone}</div>
  `;
  els.allianceList.appendChild(prof);

  // Regional Project
  const reg = state.regionalProject;
  const regCard = document.createElement('div');
  regCard.className = 'te-card';
  const avail = RESOURCE_ORDER.filter((id) => (state.inventory[id] || 0) > 0);
  regCard.innerHTML = `
    <div class="te-card-title">Региональный проект: ${reg.title}</div>
    <div class="te-card-sub">${reg.description}</div>
    <div class="te-card-sub">Прогресс: <b>${reg.currentAmount} / ${reg.targetAmount}</b> · Ваш вклад: <b>${reg.myContribution}</b></div>
    ${avail.length
      ? `<div class="te-input-row">
           <select class="te-select" id="reg-item-sel">${avail.map((id) => `<option value="${id}">${RESOURCES[id].name} (×${state.inventory[id]})</option>`).join('')}</select>
           <button class="te-btn green" id="reg-send-btn" type="button">Внести ×5</button>
         </div>`
      : '<div class="te-card-sub">Произведите товары, чтобы внести вклад в проект!</div>'}
  `;
  const regBtn = regCard.querySelector('#reg-send-btn');
  if (regBtn) {
    regBtn.addEventListener('click', () => {
      const id = regCard.querySelector('#reg-item-sel').value;
      const amt = Math.min(5, state.inventory[id] || 1);
      runAction(() => teApi.contributeRegional(id, amt), `Внесено ×${amt} в Региональный проект!`);
    });
  }
  els.allianceList.appendChild(regCard);

  // Trade Alliance
  const aHead = document.createElement('div');
  aHead.className = 'te-sec-title';
  aHead.textContent = 'Торговый союз';
  els.allianceList.appendChild(aHead);

  const aCard = document.createElement('div');
  aCard.className = 'te-card';
  if (state.alliance) {
    aCard.innerHTML = `
      <div class="te-card-title">Союз «${state.alliance.name}» (Ур. ${state.alliance.level})</div>
      <div class="te-card-sub">Ваш вклад: ${state.alliance.contribution} · Общий вклад: ${state.alliance.total_contrib}</div>`;
  } else {
    aCard.innerHTML = `
      <div class="te-card-sub">Создайте свой торговый союз или присоединитесь к существующему</div>
      <div class="te-input-row">
        <input id="alliance-name-inp" class="te-input" placeholder="Название союза..." />
        <button id="alliance-create-btn" class="te-btn amber" type="button">Создать</button>
      </div>`;
    aCard.querySelector('#alliance-create-btn').addEventListener('click', () => {
      const name = aCard.querySelector('#alliance-name-inp').value;
      runAction(() => teApi.createAlliance(name), `Союз «${name}» создан!`);
    });
  }
  els.allianceList.appendChild(aCard);

  // 5 Leaderboards
  const lHead = document.createElement('div');
  lHead.className = 'te-sec-title';
  lHead.textContent = 'Рейтинги предпринимателей';
  els.allianceList.appendChild(lHead);

  const chips = document.createElement('div');
  chips.className = 'te-chips';
  [
    { id: 'capital', lbl: 'Капитал' },
    { id: 'level', lbl: 'Уровень' },
    { id: 'turnover', lbl: 'Оборот' },
    { id: 'contracts', lbl: 'Контракты' },
    { id: 'alliance', lbl: 'Союзы' },
  ].forEach((c) => {
    const b = document.createElement('button');
    b.className = `te-chip ${c.id === rankType ? 'is-active' : ''}`;
    b.textContent = c.lbl;
    b.addEventListener('click', () => {
      rankType = c.id;
      renderAllianceTab();
    });
    chips.appendChild(b);
  });
  els.allianceList.appendChild(chips);

  const lb = await teApi.getLeaderboards(rankType);
  for (let i = 0; i < (lb.players || []).length; i++) {
    const row = lb.players[i];
    const c = document.createElement('div');
    c.className = 'te-card';
    c.innerHTML = `<div class="te-card-row"><div class="te-card-title">#${i + 1} ${row.name}</div><div class="te-card-sub">Ур. ${row.level || 1} · ${row.metric ?? row.coins}</div></div>`;
    els.allianceList.appendChild(c);
  }
}

function renderAll() {
  if (!state) return;
  renderHUD();
  renderEmpireTab();
  renderProductionTab();
  renderMarketTab();
  renderTradeTab();
  if (activeTab === 'alliance') renderAllianceTab();
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.te-nav-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
  document.querySelectorAll('.te-tab').forEach((s) => s.classList.toggle('is-active', s.id === `tab-${tab}`));
  if (tab === 'alliance' && state) renderAllianceTab();
}

document.querySelectorAll('.te-nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

setInterval(() => {
  if (!state) return;
  renderHUD();
  if (activeTab === 'empire') renderEmpireTab();
  if (activeTab === 'production') renderProductionTab();
  if (activeTab === 'trade') renderTradeTab();
}, 1000);

async function bootstrap() {
  try {
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
  } catch {
    // Ignore
  }
  const res = await teApi.getState();
  if (res?.ok) applySnapshot(res);
  else toast(res?.error || 'Не удалось загрузить данные');
}

bootstrap();
