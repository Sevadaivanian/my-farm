// Telegram Mini App SDK integration with safe browser fallback + server sync

import { syncLoadFromServer, syncSaveToServer } from './api.js?v=20261129d';

const STORAGE_KEY = 'moya_ferma_save_v1';

class TelegramBridge {
  constructor() {
    this.tg = window.Telegram?.WebApp || null;
    this.isTelegram = Boolean(this.tg && this.tg.initDataUnsafe);
  }

  init() {
    if (!this.tg) return;
    try {
      this.tg.ready();
      this.tg.expand();
      if (this.tg.setHeaderColor) {
        this.tg.setHeaderColor('#2a5c1d');
      }
      if (this.tg.setBackgroundColor) {
        this.tg.setBackgroundColor('#2b6b1e');
      }
      if (this.tg.disableVerticalSwipes) {
        this.tg.disableVerticalSwipes();
      }
    } catch {
      // Ignore unsupported Telegram WebApp methods in older clients
    }
  }

  getUserName() {
    const user = this.tg?.initDataUnsafe?.user;
    if (!user) return 'Фермер';
    return user.first_name || user.username || 'Фермер';
  }

  haptic(type = 'light') {
    const hf = this.tg?.HapticFeedback;
    if (!hf) return;
    try {
      if (type === 'success' || type === 'warning' || type === 'error') {
        hf.notificationOccurred(type);
      } else {
        hf.impactOccurred(type);
      }
    } catch {
      // Ignore
    }
  }

  async loadState() {
    // Try backend server first if running inside Telegram with initData
    const serverState = await syncLoadFromServer();
    if (serverState) return serverState;

    // Try Telegram CloudStorage next if available, then localStorage
    const cloud = this.tg?.CloudStorage;
    if (cloud && typeof cloud.getItem === 'function') {
      try {
        const value = await new Promise((resolve) => {
          cloud.getItem(STORAGE_KEY, (err, res) => {
            if (err || !res) resolve(null);
            else resolve(res);
          });
        });
        if (value) return JSON.parse(value);
      } catch {
        // Fallback to localStorage
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  saveState(state) {
    const serialized = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }

    const cloud = this.tg?.CloudStorage;
    if (cloud && typeof cloud.setItem === 'function') {
      try {
        cloud.setItem(STORAGE_KEY, serialized);
      } catch {
        // Ignore
      }
    }

    // Debounced background sync to Cloudflare Worker
    clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(async () => {
      const res = await syncSaveToServer(state);
      if (res?.referralBonus > 0) {
        state.coins = (state.coins || 0) + res.referralBonus;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
          // Ignore
        }
        window.dispatchEvent(new CustomEvent('ferma:referralBonus', { detail: res.referralBonus }));
      }
    }, 800);
  }
}

export const telegram = new TelegramBridge();
