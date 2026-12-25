/**
 * 实现功能：本地存储（等价 localStorage 语义，但走 uni 同步存储）
 * 职责：给需要显式替换 `window.localStorage` 的页面用；已由 shim.js 全局垫底，
 *       这里提供更明确的 API 与命名空间隔离。
 */
const ns = (key = '') => `dsh:v2:${String(key)}`;

export const getItem = (key, fallback = '') => {
  try {
    const value = uni.getStorageSync(ns(key));
    return value === '' || value === undefined || value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
};

export const setItem = (key, value) => {
  try {
    uni.setStorageSync(ns(key), value);
    return true;
  } catch (error) {
    return false;
  }
};

export const removeItem = (key) => {
  try {
    uni.removeStorageSync(ns(key));
    return true;
  } catch (error) {
    return false;
  }
};

export const getJson = (key, fallback = null) => {
  const raw = getItem(key, '');
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
};

export const setJson = (key, value) => setItem(key, JSON.stringify(value));
