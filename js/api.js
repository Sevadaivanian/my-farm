// Frontend API client for Cloudflare Worker backend (Stage 1 server-authoritative + legacy sync)

export const API_BASE_URL = 'https://small-block-af75.sevadaivanian.workers.dev';

function getInitData() {
  return window.Telegram?.WebApp?.initData || '';
}

export function makeRequestId(prefix = 'req') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

async function apiPost(path, payload = {}) {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({ requestId: makeRequestId(), ...payload }),
    });
    const data = await res.json().catch(() => null);
    return data;
  } catch {
    return null;
  }
}

export async function apiGetFarmState() {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/farm/state`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.ok ? data : null;
  } catch {
    return null;
  }
}

export const apiBuySeed = (cropId, amount) => apiPost('/api/crops/buy-seed', { cropId, amount });
export const apiPlantCrop = (plotIndex, cropId, buyIfMissing) =>
  apiPost('/api/crops/plant', { plotIndex, cropId, buyIfMissing });
export const apiWaterCrop = (plotIndex) => apiPost('/api/crops/water', { plotIndex });
export const apiHarvestCrop = (plotIndex, harvestAll = false) =>
  apiPost('/api/crops/harvest', { plotIndex, harvestAll });
export const apiSellInventory = (itemId, amount, sellAll = false) =>
  apiPost('/api/inventory/sell', { itemId, amount, sellAll });
export const apiUnlockPlot = () => apiPost('/api/farm/unlock-plot', {});

// Stage 2: Animals & Production
export const apiBuyAnimal = (animalType) => apiPost('/api/animals/buy', { animalType });
export const apiFeedAnimal = (animalId) => apiPost('/api/animals/feed', { animalId });
export const apiCollectAnimal = (animalId) => apiPost('/api/animals/collect', { animalId });
export const apiUpgradeAnimalHouse = (houseId) => apiPost('/api/animals/upgrade-house', { houseId });
export const apiBuildBuilding = (buildingId) => apiPost('/api/buildings/build', { buildingId });
export const apiStartProduction = (recipeId) => apiPost('/api/production/start', { recipeId });
export const apiCollectProduction = (jobId) => apiPost('/api/production/collect', { jobId });

export async function syncLoadFromServer() {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({ mode: 'load' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.ok ? data.state : null;
  } catch {
    return null;
  }
}

export async function syncSaveToServer(state) {
  const initData = getInitData();
  if (!initData) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({ mode: 'save', state }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.ok ? data : null;
  } catch {
    return null;
  }
}

export async function fetchLeaderboard() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/leaderboard`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.ok ? data.players : null;
  } catch {
    return null;
  }
}

export async function fetchReferralInfo() {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/referrals`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.ok ? data : null;
  } catch {
    return null;
  }
}


// Stage 3: Territories, Barn, Orders
export const apiExpandTerritory = (zoneId) => apiPost('/api/farm/expand-territory', { zoneId });
export const apiUpgradeBarn = () => apiPost('/api/barn/upgrade', {});
export const apiFulfillServerOrder = (orderId) => apiPost('/api/orders/fulfill', { orderId });
export const apiRefreshOrders = () => apiPost('/api/orders/refresh', {});

// Stage 4: Social System
export async function apiSearchFriends(q = '') {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/friends/search?q=${encodeURIComponent(q)}`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function apiGetFriendsList() {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/friends/list`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export const apiRequestFriend = (targetId) => apiPost('/api/friends/request', { targetId });
export const apiAcceptFriend = (friendId) => apiPost('/api/friends/accept', { friendId });
export const apiRemoveFriend = (friendId) => apiPost('/api/friends/remove', { friendId });

export async function apiVisitFarm(hostId) {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/visits/${encodeURIComponent(hostId)}`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export const apiHelpHostFarm = (hostId) => apiPost('/api/visits/help', { hostId });
export const apiSendGift = (receiverId) => apiPost('/api/gifts/send', { receiverId });
export const apiClaimGift = (giftId) => apiPost('/api/gifts/claim', { giftId });

// Stage 5: 5 Leaderboards & Competitions
export async function apiGetLeaderboards(type = 'xp') {
  try {
    const res = await fetch(`${API_BASE_URL}/api/leaderboards?type=${encodeURIComponent(type)}`);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function apiGetCompetition() {
  const initData = getInitData();
  if (!initData) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/competitions/current`, {
      headers: { 'X-Telegram-Init-Data': initData },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// Stage 6: Decorations & Prestige
export const apiBuyDecor = (decorId) => apiPost('/api/decor/buy', { decorId });
export const apiActivatePrestige = () => apiPost('/api/prestige/activate', {});


// Grand Projects & Global World Project
export const apiClaimProjectTask = (projectId, taskId) =>
  apiPost('/api/projects/claim-task', { projectId, taskId });
export const apiClaimGrandProject = (projectId) =>
  apiPost('/api/projects/claim-project', { projectId });
export const apiContributeGlobal = (itemId, amount) =>
  apiPost('/api/global/contribute', { itemId, amount });
