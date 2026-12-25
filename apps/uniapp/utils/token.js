/**
 * 实现功能：登录态 token 的本地存取（单源）
 * 职责：小程序端所有请求共用；与 UI 无关，避免 api 层与 store 层互相依赖。
 * 说明：storage 键带上皮影云幕前缀，避免与旧版其他 key 冲突。
 */
const TOKEN_KEY = 'cs_app_token';
const USER_KEY = 'cs_app_user';

export const getToken = () => {
  try {
    return uni.getStorageSync(TOKEN_KEY) || '';
  } catch (error) {
    return '';
  }
};

export const setToken = (token = '') => {
  try {
    if (token) uni.setStorageSync(TOKEN_KEY, token);
    else uni.removeStorageSync(TOKEN_KEY);
  } catch (error) {
    // storage 不可用时忽略，登录态只在本次会话有效
  }
};

export const clearToken = () => setToken('');

export const getCachedUser = () => {
  try {
    const raw = uni.getStorageSync(USER_KEY);
    return raw && typeof raw === 'object' ? raw : null;
  } catch (error) {
    return null;
  }
};

export const setCachedUser = (user = null) => {
  try {
    if (user) uni.setStorageSync(USER_KEY, user);
    else uni.removeStorageSync(USER_KEY);
  } catch (error) {
    // 同上
  }
};
