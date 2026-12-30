/**
 * Zero-login browser localStorage persistence
 */

const KEYS = {
  theme: 'soundwave_theme',
  history: 'soundwave_recent',
};

export function getStoredTheme() {
  try {
    return localStorage.getItem(KEYS.theme) || 'light';
  } catch {
    return 'light';
  }
}

export function setStoredTheme(theme) {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore storage quota errors
  }
}

export function getRecentSearches() {
  try {
    const raw = localStorage.getItem(KEYS.history);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(entry) {
  try {
    const list = getRecentSearches().filter((item) => item.label !== entry.label);
    list.unshift({ ...entry, ts: Date.now() });
    localStorage.setItem(KEYS.history, JSON.stringify(list.slice(0, 8)));
  } catch {
    // ignore
  }
}

export function clearRecentSearches() {
  try {
    localStorage.removeItem(KEYS.history);
  } catch {
    // ignore
  }
}
