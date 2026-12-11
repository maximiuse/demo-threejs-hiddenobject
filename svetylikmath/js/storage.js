// Сохранение прогресса и текущей партии на устройстве.
const KEY = 'svetylikmath.v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

const data = Object.assign({ progress: {}, settings: { sound: true }, current: null }, load());

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* хранилище недоступно (приватный режим) — играем без сохранения */
  }
}

export const store = {
  stars(diff, level) {
    return data.progress[diff]?.[level] || 0;
  },
  setStars(diff, level, stars) {
    data.progress[diff] ??= {};
    data.progress[diff][level] = Math.max(stars, data.progress[diff][level] || 0);
    persist();
  },
  totalStars(diff) {
    return Object.values(data.progress[diff] || {}).reduce((a, b) => a + b, 0);
  },
  isUnlocked(diff, level) {
    return level === 1 || this.stars(diff, level - 1) > 0;
  },
  get settings() {
    return data.settings;
  },
  setSetting(name, value) {
    data.settings[name] = value;
    persist();
  },
  get current() {
    return data.current;
  },
  saveCurrent(current) {
    data.current = current;
    persist();
  },
  clearCurrent() {
    data.current = null;
    persist();
  },
};
