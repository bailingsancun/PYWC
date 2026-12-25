/**
 * 实现功能：地区参数的持久化与规范化（小程序版）
 * 职责：把 V2 Web 的 window.localStorage / CustomEvent 换成 uni 存储与 uni 事件总线，
 *       行为保持一致；DEFAULT_REGION 保留 '陕西'（无行政后缀），后缀容错由 shim 承担。
 */

export const DEFAULT_REGION = '陕西';

const STORAGE_KEY = 'currentRegion';

/** 地区变更事件名（uni.$emit/$on） */
export const REGION_CHANGE_EVENT = 'cloud-shadow:region-change';

/** 兼容 URL 编码、空参数与旧缓存 */
export function normalizeRegion(region) {
  if (!region) return '';
  try {
    return decodeURIComponent(region);
  } catch {
    return region;
  }
}

const readStored = () => {
  try {
    const value = uni.getStorageSync(STORAGE_KEY);
    return value === '' || value === undefined || value === null ? '' : String(value);
  } catch (error) {
    return '';
  }
};

export function saveRegion(region) {
  const normalizedRegion = normalizeRegion(region);
  if (normalizedRegion) {
    try {
      uni.setStorageSync(STORAGE_KEY, normalizedRegion);
    } catch (error) {
      // 存储写满时忽略
    }
    try {
      uni.$emit?.(REGION_CHANGE_EVENT, normalizedRegion);
    } catch (error) {
      // 极旧基础库没有 $emit 时静默降级
    }
  }
  return normalizedRegion || getCurrentRegion();
}

export function getCurrentRegion() {
  return normalizeRegion(readStored()) || DEFAULT_REGION;
}
