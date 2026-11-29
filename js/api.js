// Frontend API client for Cloudflare Worker backend

export const API_BASE_URL = 'https://small-block-af75.sevadaivanian.workers.dev';

function getInitData() {
  return window.Telegram?.WebApp?.initData || '';
}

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
