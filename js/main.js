// Crown of Realms Mobile Mini App Controller
import { ARTIFACTS } from '../shared/core/artifacts.js';
import { ALL_FACTION_BUILDINGS } from '../shared/core/buildings.js';
import { CREATURES } from '../shared/core/creatures.js';
import { FACTIONS, FACTION_IDS } from '../shared/core/factions.js';
import { RESOURCES, RESOURCE_IDS, getMarketExchangeCost } from '../shared/core/resources.js';
import { SKILLS, SKILL_RANKS } from '../shared/core/skills.js';
import { SPELLS } from '../shared/core/spells.js';
import { findPath } from '../shared/engine/pathfinding.js';
import { SCENARIOS } from '../shared/engine/scenarios.js';
import { corApi } from './cor_api.js';
import { HexBattleRenderer } from './render/hex_battle_renderer.js';
import { IsoMapRenderer } from './render/iso_map_renderer.js';

let matchState = null;
let selectedHeroId = null;
let previewPath = [];
let activeCityTab = 'build';
let selectedSpellId = null;
let busy = false;
const eventLog = [];

const mapRenderer = new IsoMapRenderer(document.getElementById('map-canvas'));
mapRenderer.onAssetLoaded = () => {
  if (matchState && !matchState.activeBattle) {
    renderBottomPanel();
    mapRenderer.render(matchState, previewPath, selectedHeroId);
  }
};
const battleRenderer = new HexBattleRenderer(document.getElementById('battle-canvas'));

function pushLog(text) {
  const day = matchState?.day || 1;
  eventLog.unshift(`[День ${day}] ${text}`);
  if (eventLog.length > 40) eventLog.pop();
}

function toast(msg) {
  const box = document.getElementById('toast-box');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.getElementById('top-hud').classList.toggle('hidden', id === 'screen-lobby');
}

function renderHud() {
  if (!matchState) return;
  const res = matchState.resources || {};
  document.getElementById('res-strip').innerHTML = RESOURCE_IDS.map(
    (r) => `<span class="res-chip"><span style="color:${RESOURCES[r].color}">${RESOURCES[r].name.slice(0, 3)}.</span> ${res[r] ?? 0}</span>`
  ).join('');
  const d = matchState.day || 1;
  const month = Math.floor((d - 1) / 28) + 1;
  const week = Math.floor(((d - 1) % 28) / 7) + 1;
  const dayOfWeek = ((d - 1) % 7) + 1;
  document.getElementById('hud-day').textContent = `М${month} Н${week} Д${dayOfWeek}`;
  const isMyTurn = matchState.currentTurnSeat === matchState.mySeat;
  const badge = document.getElementById('hud-turn-badge');
  badge.textContent = matchState.status === 'finished'
    ? (matchState.winnerSeat === matchState.mySeat ? 'Победа!' : 'Поражение')
    : (isMyTurn ? 'Ваш ход' : 'Ход соперника');
  badge.className = `turn-badge ${isMyTurn ? '' : 'wait'}`;
}

function renderBottomPanel() {
  if (!matchState) return;
  const hero = matchState.heroes.find((h) => h.id === selectedHeroId) || matchState.heroes.find((h) => h.ownerSeat === matchState.mySeat);
  const portraitCanvas = document.getElementById('hero-portrait-canvas');
  const pCtx = portraitCanvas.getContext('2d');
  pCtx.clearRect(0, 0, portraitCanvas.width, portraitCanvas.height);

  if (hero) {
    const fColor = FACTIONS[hero.factionId]?.themeColor || '#2563eb';
    if (mapRenderer.images.hero) {
      const hImg = mapRenderer.images.hero;
      pCtx.fillStyle = '#0f172a';
      pCtx.fillRect(0, 0, portraitCanvas.width, portraitCanvas.height);
      pCtx.drawImage(hImg, hImg.width * 0.15, 0, hImg.width * 0.7, hImg.height * 0.65, 0, 0, portraitCanvas.width, portraitCanvas.height);
    } else {
      const pImg = mapRenderer.atlas.getHeroPortrait(fColor);
      pCtx.drawImage(pImg, 0, 0, portraitCanvas.width, portraitCanvas.height);
    }
    document.getElementById('pc-hero-name').textContent = `${hero.name} (${hero.level})`;
    const movePct = Math.max(0, Math.min(100, Math.round((hero.movePoints / Math.max(1, hero.maxMovePoints)) * 100)));
    const manaPct = Math.max(0, Math.min(100, Math.round((hero.mana / Math.max(1, hero.maxMana)) * 100)));
    document.getElementById('hero-move-bar').style.width = `${movePct}%`;
    document.getElementById('hero-mana-bar').style.width = `${manaPct}%`;
  } else {
    document.getElementById('pc-hero-name').textContent = 'Нет героя';
    document.getElementById('hero-move-bar').style.width = '0%';
    document.getElementById('hero-mana-bar').style.width = '0%';
  }

  const armyEl = document.getElementById('bottom-army-strip');
  armyEl.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const slot = document.createElement('div');
    slot.className = 'army-slot';
    const stack = hero?.army?.[i];
    if (stack && stack.count > 0) {
      const c = CREATURES[stack.creatureId];
      const cImg = mapRenderer.atlas.getCreatureThumb(c?.tier || 1, FACTIONS[c?.factionId]?.themeColor || '#3b82f6');
      const cv = document.createElement('canvas');
      cv.width = 38;
      cv.height = 34;
      cv.getContext('2d').drawImage(cImg, 0, 0);
      slot.appendChild(cv);
      const cnt = document.createElement('span');
      cnt.className = 'slot-cnt';
      cnt.textContent = String(stack.count);
      slot.appendChild(cnt);
      slot.title = `${c?.name || stack.creatureId}: ${stack.count}`;
    }
    armyEl.appendChild(slot);
  }
}

function renderMatch() {
  if (!matchState) return;
  renderHud();
  if (matchState.activeBattle) {
    showScreen('screen-battle');
    renderBattleScreen();
    return;
  }
  showScreen('screen-map');
  if (!selectedHeroId) {
    const myHero = matchState.heroes.find((h) => h.ownerSeat === matchState.mySeat);
    if (myHero) {
      selectedHeroId = myHero.id;
      mapRenderer.layerZ = myHero.z || 0;
      mapRenderer.centerOn(myHero.x, myHero.y);
    }
  }
  renderBottomPanel();
  mapRenderer.render(matchState, previewPath, selectedHeroId);
}

function renderBattleScreen() {
  const b = matchState.activeBattle;
  if (!b) return;
  document.getElementById('battle-round').textContent = `Раунд ${b.round}`;
  const actor = b.stacks.find((s) => s.uid === b.activeUid);
  document.getElementById('battle-active-unit').textContent = actor ? `${actor.name} (${actor.count})` : 'Бой';
  const lastLog = b.log?.[b.log.length - 1];
  document.getElementById('battle-log').textContent = lastLog
    ? `${lastLog.type}: ${lastLog.damage ? `${lastLog.damage} урона` : lastLog.spellId || ''}`
    : 'Выберите клетку или цель атаки';
  battleRenderer.render(b);
}

function renderCityScreen() {
  const city = matchState.cities.find((c) => c.ownerSeat === matchState.mySeat);
  if (!city) return toast('Нет подконтрольных городов');
  document.getElementById('city-title').textContent = `${city.name} (${FACTIONS[city.factionId].shortName})`;
  const container = document.getElementById('city-tab-content');
  const myHero = matchState.heroes.find((h) => h.ownerSeat === matchState.mySeat && h.x === city.x && h.y === city.y) ||
    matchState.heroes.find((h) => h.ownerSeat === matchState.mySeat);

  if (activeCityTab === 'build') {
    const bMap = ALL_FACTION_BUILDINGS[city.factionId];
    container.innerHTML = Object.values(bMap).map((b) => {
      const built = city.buildings.includes(b.id);
      const costTxt = Object.entries(b.cost).map(([k, v]) => `${RESOURCES[k].icon}${v}`).join(' ') || 'Бесплатно';
      return `
        <div class="item-row">
          <div class="item-info">
            <strong>${b.name}</strong>
            <small>${costTxt}${b.requires.length ? ` • Треб: ${b.requires.map((r) => bMap[r]?.name).join(', ')}` : ''}</small>
          </div>
          ${built
            ? '<span class="turn-badge">Построено</span>'
            : `<button class="btn-primary btn-sm" data-build="${b.id}" ${city.builtToday ? 'disabled' : ''}>Построить</button>`}
        </div>
      `;
    }).join('');
    container.querySelectorAll('[data-build]').forEach((btn) => {
      btn.onclick = async () => {
        if (busy) return;
        busy = true;
        const res = await corApi.buildCity(matchState.gameId, city.id, btn.dataset.build);
        busy = false;
        if (!res.ok) return toast(res.error);
        matchState = res.state;
        renderHud();
        renderCityScreen();
      };
    });
  } else if (activeCityTab === 'army') {
    const recruitHtml = Object.entries(city.availableRecruits || {}).map(([cId, avail]) => {
      const c = CREATURES[cId];
      if (!c) return '';
      return `
        <div class="item-row">
          <div class="item-info">
            <strong>${c.name} (Доступно: ${avail})</strong>
            <small>Атк ${c.attack} Защ ${c.defense} Урн ${c.minDmg}-${c.maxDmg} • 🪙${c.costGold}</small>
          </div>
          <button class="btn-primary btn-sm" data-recruit="${cId}" data-max="${avail}" ${avail <= 0 ? 'disabled' : ''}>Нанять макс.</button>
        </div>
      `;
    }).join('');
    const heroArmyHtml = (myHero?.army || []).map((s, idx) => {
      if (!s) return '';
      const c = CREATURES[s.creatureId];
      return `
        <div class="item-row">
          <div class="item-info">
            <strong>${c.name} × ${s.count}</strong>
            <small>Слот ${idx + 1}</small>
          </div>
          ${c.upgradesTo ? `<button class="btn-secondary btn-sm" data-upg="${idx}">Улучшить</button>` : ''}
        </div>
      `;
    }).join('');
    container.innerHTML = `<h3>Найм</h3>${recruitHtml}<h3>Армия героя</h3>${heroArmyHtml}`;
    container.querySelectorAll('[data-recruit]').forEach((btn) => {
      btn.onclick = async () => {
        const res = await corApi.recruitCity(matchState.gameId, city.id, myHero?.id, btn.dataset.recruit, Number(btn.dataset.max));
        if (!res.ok) return toast(res.error);
        matchState = res.state;
        renderHud();
        renderCityScreen();
      };
    });
    container.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.onclick = async () => {
        const res = await corApi.upgradeStack(matchState.gameId, city.id, myHero?.id, Number(btn.dataset.upg));
        if (!res.ok) return toast(res.error);
        matchState = res.state;
        renderHud();
        renderCityScreen();
      };
    });
  } else {
    container.innerHTML = RESOURCE_IDS.filter((r) => r !== 'gold').map((r) => {
      const sell = getMarketExchangeCost(r, 'gold', 1);
      const buy = getMarketExchangeCost('gold', r, 1);
      return `
        <div class="item-row">
          <div class="item-info">
            <strong>${RESOURCES[r].icon} ${RESOURCES[r].name}</strong>
            <small>Продать 1 → 🪙${sell.receiveAmount} • Купить 1 за 🪙${buy.giveAmount}</small>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn-secondary btn-sm" data-trade-from="${r}" data-trade-to="gold">Продать</button>
            <button class="btn-primary btn-sm" data-trade-from="gold" data-trade-to="${r}">Купить</button>
          </div>
        </div>
      `;
    }).join('');
    container.querySelectorAll('[data-trade-from]').forEach((btn) => {
      btn.onclick = async () => {
        const res = await corApi.tradeMarket(matchState.gameId, btn.dataset.tradeFrom, btn.dataset.tradeTo);
        if (!res.ok) return toast(res.error);
        matchState = res.state;
        renderHud();
      };
    });
  }
}

function renderHeroScreen() {
  const hero = matchState.heroes.find((h) => h.id === selectedHeroId) || matchState.heroes.find((h) => h.ownerSeat === matchState.mySeat);
  if (!hero) return toast('Герой не выбран');
  document.getElementById('hero-title').textContent = `${hero.name} (Ур. ${hero.level})`;
  const skillsHtml = Object.entries(hero.skills || {}).map(([sId, r]) =>
    `<div class="item-row"><strong>${SKILLS[sId]?.name}</strong><small>${SKILL_RANKS[r]?.name}</small></div>`
  ).join('') || '<small>Навыки будут получены при повышении уровня</small>';
  const artsHtml = (hero.artifacts || []).map((aId) =>
    `<div class="item-row"><strong>${ARTIFACTS[aId]?.name}</strong><small>${ARTIFACTS[aId]?.rarity}</small></div>`
  ).join('') || '<small>Нет артефактов</small>';

  document.getElementById('hero-sheet-content').innerHTML = `
    <div class="card">
      <div>⚔️ Атака: <b>${hero.attack}</b> • 🛡️ Защита: <b>${hero.defense}</b></div>
      <div>🔮 Сила магии: <b>${hero.spellPower}</b> • 📖 Знания: <b>${hero.knowledge}</b></div>
      <div>💧 Мана: <b>${hero.mana}/${hero.maxMana}</b> • 🥾 Ход: <b>${hero.movePoints}/${hero.maxMovePoints}</b></div>
    </div>
    <div class="card"><h2>Армия</h2>${(hero.army || []).map((s) => `<div>${CREATURES[s.creatureId]?.name}: <b>${s.count}</b></div>`).join('')}</div>
    <div class="card"><h2>Навыки</h2>${skillsHtml}</div>
    <div class="card"><h2>Артефакты</h2>${artsHtml}</div>
  `;
}

// --- Lobby Initialization ---
async function initLobby() {
  const scenSel = document.getElementById('sel-scenario');
  scenSel.innerHTML = SCENARIOS.map((s) => `<option value="${s.id}">${s.title} (${s.size}×${s.size})</option>`).join('');

  const facSel = document.getElementById('sel-faction');
  facSel.innerHTML = FACTION_IDS.map((f) => `<option value="${f}">${FACTIONS[f].name}</option>`).join('');
  const updatePreview = () => {
    const f = FACTIONS[facSel.value];
    document.getElementById('faction-preview').innerHTML = `<strong>${f.name}</strong><br/>${f.lore}<br/><small>${f.armyTrait}</small>`;
  };
  facSel.onchange = updatePreview;
  updatePreview();

  const gamesRes = await corApi.listGames();
  const listEl = document.getElementById('saved-games-list');
  if (gamesRes.ok && gamesRes.games?.length) {
    listEl.innerHTML = gamesRes.games.map((g) => `
      <div class="item-row">
        <div class="item-info">
          <strong>${FACTIONS[g.faction_id]?.shortName || g.faction_id} • День ${g.current_day}</strong>
          <small>${g.id} (${g.status})</small>
        </div>
        <button class="btn-primary btn-sm" data-resume="${g.id}">Продолжить</button>
      </div>
    `).join('');
    listEl.querySelectorAll('[data-resume]').forEach((btn) => {
      btn.onclick = async () => {
        const res = await corApi.getState(btn.dataset.resume);
        if (!res.ok) return toast(res.error);
        matchState = res.state;
        selectedHeroId = null;
        renderMatch();
      };
    });
  } else {
    listEl.innerHTML = '<small>Нет сохранённых партий</small>';
  }
}

// --- Map Touch / Pointer Controls (1-finger pan + 2-finger pinch-to-zoom) ---
const mapCanvas = document.getElementById('map-canvas');
const activePointers = new Map();
let dragStart = null;
let didPan = false;
let pinchStartDist = null;
let pinchStartZoom = 1.0;

mapCanvas.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1) {
    dragStart = { x: e.clientX, y: e.clientY, camX: mapRenderer.camX, camY: mapRenderer.camY };
    didPan = false;
    pinchStartDist = null;
  } else if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = mapRenderer.zoom;
    dragStart = null;
    didPan = true;
  }
});
mapCanvas.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size === 2 && pinchStartDist) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    mapRenderer.zoom = Math.max(0.55, Math.min(2.2, pinchStartZoom * (dist / pinchStartDist)));
    mapRenderer.render(matchState, previewPath, selectedHeroId);
    return;
  }
  if (!dragStart) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (Math.hypot(dx, dy) > 8) didPan = true;
  if (didPan) {
    mapRenderer.camX = dragStart.camX - dx / mapRenderer.zoom;
    mapRenderer.camY = dragStart.camY - dy / mapRenderer.zoom;
    mapRenderer.render(matchState, previewPath, selectedHeroId);
  }
});
mapCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.12 : -0.12;
  mapRenderer.zoom = Math.max(0.55, Math.min(2.2, mapRenderer.zoom + delta));
  mapRenderer.render(matchState, previewPath, selectedHeroId);
}, { passive: false });

const handlePointerEnd = (e) => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchStartDist = null;
  if (!dragStart) return;
  const wasPan = didPan;
  dragStart = null;
  if (wasPan || !matchState) return;
  const rect = mapCanvas.getBoundingClientRect();
  const tile = mapRenderer.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
  const hero = matchState.heroes.find((h) => h.id === selectedHeroId);
  if (!hero) return;
  const found = findPath(matchState.map, { x: hero.x, y: hero.y, z: hero.z }, { x: tile.x, y: tile.y, z: mapRenderer.layerZ }, hero);
  if (!found || found.path.length === 0) {
    previewPath = [];
    document.getElementById('map-tile-banner').classList.add('hidden');
    mapRenderer.render(matchState, previewPath, selectedHeroId);
    return toast('Путь недоступен');
  }
  previewPath = found.path;
  document.getElementById('tile-banner-text').textContent = `Клетка (${tile.x}, ${tile.y}) • Ход: ${found.totalCost}`;
  document.getElementById('map-tile-banner').classList.remove('hidden');
  mapRenderer.render(matchState, previewPath, selectedHeroId);
};
mapCanvas.addEventListener('pointerup', handlePointerEnd);
mapCanvas.addEventListener('pointercancel', (e) => { activePointers.delete(e.pointerId); dragStart = null; pinchStartDist = null; });

// --- Battle Canvas Tap ---
document.getElementById('battle-canvas').addEventListener('pointerup', async (e) => {
  if (!matchState?.activeBattle || busy) return;
  const rect = e.target.getBoundingClientRect();
  const hex = battleRenderer.pixelToHex(e.clientX - rect.left, e.clientY - rect.top);
  if (!hex) return;
  const b = matchState.activeBattle;
  const enemy = b.stacks.find((s) => s.count > 0 && s.col === hex.col && s.row === hex.row && s.side === 'defender');
  const actor = b.stacks.find((s) => s.uid === b.activeUid);
  if (!actor) return;

  busy = true;
  let action;
  if (selectedSpellId) {
    action = { type: 'cast', spellId: selectedSpellId, col: hex.col, row: hex.row, targetUid: enemy?.uid };
    selectedSpellId = null;
  } else if (enemy && actor.shots > 0) {
    action = { type: 'shoot', targetUid: enemy.uid };
  } else if (enemy) {
    action = { type: 'attack', targetUid: enemy.uid };
  } else {
    action = { type: 'move', col: hex.col, row: hex.row };
  }
  const res = await corApi.battleAction(matchState.gameId, action);
  busy = false;
  if (!res.ok) return toast(res.error);
  matchState = res.state;
  renderMatch();
});

// --- UI Button Listeners ---
document.getElementById('btn-create-game').onclick = async () => {
  const res = await corApi.createGame({
    mode: document.getElementById('sel-mode').value,
    scenarioId: document.getElementById('sel-scenario').value,
    factionId: document.getElementById('sel-faction').value,
    difficulty: document.getElementById('sel-difficulty').value,
  });
  if (!res.ok) return toast(res.error);
  if (res.state) {
    matchState = res.state;
    selectedHeroId = null;
    renderMatch();
  } else {
    toast(`Комната создана: ${res.gameId}`);
    initLobby();
  }
};

document.getElementById('btn-join-game').onclick = async () => {
  const id = document.getElementById('inp-join-id').value.trim();
  if (!id) return toast('Введите код партии');
  const res = await corApi.joinGame(id, document.getElementById('sel-faction').value);
  if (!res.ok) return toast(res.error);
  toast(`Вы вошли в комнату (место ${res.seat + 1})`);
};

document.getElementById('btn-confirm-move').onclick = async () => {
  if (!previewPath.length || !selectedHeroId || busy) return;
  busy = true;
  const hero = matchState.heroes.find((h) => h.id === selectedHeroId);
  const pathCopy = [...previewPath];
  const res = await corApi.moveHero(matchState.gameId, selectedHeroId, pathCopy);
  if (!res.ok) {
    busy = false;
    return toast(res.error);
  }
  if (hero) {
    for (const step of pathCopy.slice(0, 6)) {
      await mapRenderer.animateHeroStep(hero, step.x, step.y, matchState, previewPath, selectedHeroId);
      hero.x = step.x;
      hero.y = step.y;
    }
  }
  busy = false;
  previewPath = [];
  document.getElementById('map-tile-banner').classList.add('hidden');
  matchState = res.state;
  pushLog(`Герой переместился на (${matchState.heroes.find((h) => h.id === selectedHeroId)?.x ?? '?'}, ${matchState.heroes.find((h) => h.id === selectedHeroId)?.y ?? '?'})`);
  renderMatch();
};

document.getElementById('btn-end-turn').onclick = async () => {
  if (busy) return;
  busy = true;
  const res = await corApi.endTurn(matchState.gameId);
  busy = false;
  if (!res.ok) return toast(res.error);
  previewPath = [];
  matchState = res.state;
  pushLog('Ход завершён, начат новый день');
  renderMatch();
};

document.getElementById('pc-hero-box').onclick = () => {
  const hero = matchState?.heroes?.find((h) => h.id === selectedHeroId);
  if (hero) {
    mapRenderer.centerOn(hero.x, hero.y);
    mapRenderer.render(matchState, previewPath, selectedHeroId);
  }
};

document.getElementById('btn-open-log').onclick = () => {
  const drawer = document.getElementById('event-log-drawer');
  document.getElementById('event-log-list').innerHTML = eventLog.length
    ? eventLog.map((e) => `<div class="item-row"><small>${e}</small></div>`).join('')
    : '<small>Событий пока нет</small>';
  drawer.classList.remove('hidden');
};
document.getElementById('btn-close-log').onclick = () => document.getElementById('event-log-drawer').classList.add('hidden');

document.getElementById('btn-open-spellbook').onclick = () => {
  const drawer = document.getElementById('map-spellbook-drawer');
  const hero = matchState?.heroes?.find((h) => h.id === selectedHeroId);
  const spells = (hero?.spells || ['magic_arrow']).map((id) => SPELLS[id]).filter(Boolean);
  document.getElementById('map-spell-list').innerHTML = spells.map((s) => `
    <div class="item-row">
      <div class="item-info"><strong>${s.name}</strong><small>Мана: ${s.manaCost} • ${s.desc}</small></div>
    </div>
  `).join('');
  drawer.classList.remove('hidden');
};
document.getElementById('btn-close-map-spells').onclick = () => document.getElementById('map-spellbook-drawer').classList.add('hidden');

document.getElementById('btn-zoom-in').onclick = () => {
  mapRenderer.zoom = Math.min(2.0, mapRenderer.zoom + 0.2);
  mapRenderer.render(matchState, previewPath, selectedHeroId);
};
document.getElementById('btn-zoom-out').onclick = () => {
  mapRenderer.zoom = Math.max(0.5, mapRenderer.zoom - 0.2);
  mapRenderer.render(matchState, previewPath, selectedHeroId);
};
document.getElementById('btn-layer-toggle').onclick = () => {
  if (!matchState?.map?.hasUnderground) return toast('На этой карте нет подземелья');
  mapRenderer.layerZ = mapRenderer.layerZ === 0 ? 1 : 0;
  mapRenderer.render(matchState, previewPath, selectedHeroId);
};

document.getElementById('btn-open-city').onclick = () => { showScreen('screen-city'); renderCityScreen(); };
document.getElementById('btn-close-city').onclick = () => renderMatch();
document.getElementById('btn-open-hero').onclick = () => { showScreen('screen-hero'); renderHeroScreen(); };
document.getElementById('btn-close-hero').onclick = () => renderMatch();
document.getElementById('btn-menu-open').onclick = () => { showScreen('screen-lobby'); initLobby(); };

document.querySelectorAll('.sub-tab').forEach((t) => {
  t.onclick = () => {
    document.querySelectorAll('.sub-tab').forEach((x) => x.classList.remove('active'));
    t.classList.add('active');
    activeCityTab = t.dataset.cityTab;
    renderCityScreen();
  };
});

document.getElementById('btn-battle-wait').onclick = async () => {
  const res = await corApi.battleAction(matchState.gameId, { type: 'wait' });
  if (res.ok) { matchState = res.state; renderMatch(); } else toast(res.error);
};
document.getElementById('btn-battle-defend').onclick = async () => {
  const res = await corApi.battleAction(matchState.gameId, { type: 'defend' });
  if (res.ok) { matchState = res.state; renderMatch(); } else toast(res.error);
};
document.getElementById('btn-battle-spell').onclick = () => {
  const drawer = document.getElementById('spell-drawer');
  const hero = matchState.activeBattle?.attackerHero;
  const list = (hero?.spells || ['magic_arrow', 'fireball', 'heal']).map((id) => SPELLS[id]).filter(Boolean);
  document.getElementById('battle-spell-list').innerHTML = list.map((s) => `
    <div class="item-row">
      <div class="item-info"><strong>${s.name}</strong><small>Мана: ${s.manaCost} • ${s.desc}</small></div>
      <button class="btn-primary btn-sm" data-cast-spell="${s.id}">Выбрать</button>
    </div>
  `).join('');
  document.getElementById('battle-spell-list').querySelectorAll('[data-cast-spell]').forEach((btn) => {
    btn.onclick = () => {
      selectedSpellId = btn.dataset.castSpell;
      drawer.classList.add('hidden');
      toast(`Выберите цель для заклинания: ${SPELLS[selectedSpellId].name}`);
    };
  });
  drawer.classList.remove('hidden');
};
document.getElementById('btn-close-spells').onclick = () => document.getElementById('spell-drawer').classList.add('hidden');

window.addEventListener('resize', () => {
  if (matchState && !matchState.activeBattle) {
    mapRenderer.resize();
    mapRenderer.render(matchState, previewPath, selectedHeroId);
  }
});

// Boot
(async function boot() {
  if (window.Telegram?.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }
  await corApi.authenticate();
  await initLobby();
  if (new URLSearchParams(window.location.search).get('autostart') === '1') {
    const res = await corApi.createGame({ mode: 'single', scenarioId: 'border_skirmish', factionId: 'asterion', difficulty: 'normal' });
    if (res.ok && res.state) {
      matchState = res.state;
      selectedHeroId = null;
      renderMatch();
    }
  }
})();
