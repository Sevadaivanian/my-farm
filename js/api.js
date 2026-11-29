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
