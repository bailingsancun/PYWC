/**
 * 实现功能：小程序应用接口客户端（/api/app：登录 / 用户 / 小程序码 / 订阅消息）
 * 职责：与 AI 客户端（api/ai.js）并列，统一走 API_ORIGIN + /api/app 前缀；
 *       登录 token 自动带在 Authorization 头，401 时清本地登录态并抛可读错误。
 * 平台差异：与 api/index.js 相同，用 uni.request；二维码是图片，直接用 URL 交给 <image>。
 */
import { API_ORIGIN } from '@/adapters/config.js';
import { getToken, setToken, clearToken } from '@/utils/token.js';

const APP_PREFIX = '/api/app';
const APP_BASE = API_ORIGIN ? `${API_ORIGIN}${APP_PREFIX}` : APP_PREFIX;
const DEFAULT_TIMEOUT = 15000;

/** 与 api/index.js 一致的 envelope 解包 */
const unwrap = (payload) => {
  if (
    payload
    && typeof payload === 'object'
    && Object.prototype.hasOwnProperty.call(payload, 'code')
    && (Object.prototype.hasOwnProperty.call(payload, 'data') || Object.prototype.hasOwnProperty.call(payload, 'message'))
  ) {
    if (payload.code === 0 || payload.code === 200) return payload.data ?? payload;
    const error = new Error(payload.message || '请求失败');
    error.status = payload.code;
    error.data = payload;
    throw error;
  }
  return payload;
};

const request = (path, { method = 'GET', data, needToken = true, timeout = DEFAULT_TIMEOUT } = {}) => {
  const token = needToken ? getToken() : '';
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${APP_BASE}${path}`,
      method,
      timeout,
      data: method === 'GET' ? undefined : (data || {}),
      header: {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      success: (response) => {
        const status = response.statusCode;
        if (status === 401 && needToken) {
          clearToken();
        }
        if (status < 200 || status >= 300) {
          // 服务端业务错误也在 envelope 里，优先取 message
          const body = response.data && typeof response.data === 'object' ? response.data : null;
          const error = new Error(body?.message || `HTTP ${status}`);
          error.status = status;
          reject(error);
          return;
        }
        try {
          resolve(unwrap(response.data));
        } catch (error) {
          reject(error);
        }
      },
      fail: (error) => reject(new Error(error?.errMsg || '网络错误')),
    });
  });
};

/** 服务端能力与配置（mock 状态、订阅模板 ID） */
export const getAppConfig = () => request('/config', { needToken: false });

/** 微信登录：code 来自 uni.login */
export const loginByWechat = (code, extra = {}) => request('/auth/login', {
  method: 'POST',
  needToken: false,
  data: { code, ...extra },
});

/** 当前登录用户 */
export const fetchMe = () => request('/auth/me');

/** 更新昵称/头像（可选，静默登录不调用） */
export const updateProfile = (profile = {}) => request('/auth/profile', { method: 'POST', data: profile });

/** 场景码图片地址（公开接口，可直接给 <image src> 用；mine=1 时自动带 token 兜底） */
export const qrImageUrl = (scene, { width = 280, env = 'develop', mine = false } = {}) => {
  let query;
  if (mine) {
    const token = getToken();
    query = `mine=1&width=${width}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
  } else {
    query = `scene=${encodeURIComponent(scene)}&width=${width}&env=${env}`;
  }
  return `${APP_BASE}/qr?${query}`;
};

/** 服务端发送一条订阅消息（前端先 requestSubscribeMessage 拿到用户授权） */
export const sendSubscribe = (payload = {}) => request('/notify/subscribe', { method: 'POST', data: payload });

/** 最近订阅记录（登录后调用，个人中心展示） */
export const fetchSubscribeLogs = (limit = 10) => request(`/notify/logs?limit=${limit}`);

export default { getAppConfig, loginByWechat, fetchMe, updateProfile, qrImageUrl, sendSubscribe, fetchSubscribeLogs };
