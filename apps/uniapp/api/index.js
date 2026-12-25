/**
 * 实现功能：小程序端 API 适配器（替代 V2 Web 的 fetch 版）
 * 职责：保持 V2 Web `src/api/index.js` 的公开接口与语义，让页面代码零改动：
 *   - 导出 default request（带 .get/.post/.put/.delete）、API_BASE_URL、ASSET_BASE_URL、BASE_URL、unwrapResponse
 *   - base 只从 VITE_API_BASE_URL 读（见 adapters/config.js），缺省同源
 *   - 拼 /api/v1 前缀
 *   - 解析 {code,data,message}：code===0||200 取 data，否则 throw
 *   - GET 的 data 由 uni.request 自动拼 query；跳过 undefined/null/''
 * 平台差异：fetch + AbortController → uni.request（timeout 由基础库处理）
 */
import { API_ORIGIN, resolveMaterialUrl } from '@/adapters/config.js';
import { getToken, clearToken } from '@/utils/token.js';

const API_PREFIX = '/api/v1';
const DEFAULT_TIMEOUT = 60000;

const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '');
const isAbsoluteUrl = (value = '') => /^https?:\/\//i.test(String(value));
const isRelativeUrl = (value = '') => String(value).startsWith('/');

/** 归一化 base：'/api' → '/api/v1'，'https://x' → 'https://x/api/v1' */
const normalizeApiBaseUrl = (value = '') => {
  const raw = trimTrailingSlash(value || API_PREFIX);
  if (!raw) return API_PREFIX;
  if (isRelativeUrl(raw)) {
    if (raw.endsWith(API_PREFIX)) return raw;
    if (raw.endsWith('/api')) return `${raw}/v1`;
    return raw;
  }
  if (raw.endsWith(API_PREFIX)) return raw;
  if (raw.endsWith('/api')) return `${raw}/v1`;
  return `${raw}${API_PREFIX}`;
};

export const API_BASE_URL = normalizeApiBaseUrl(API_ORIGIN || API_PREFIX);
export const ASSET_BASE_URL = API_BASE_URL.replace(new RegExp(`${API_PREFIX}$`), '');
/** 单源部署时 BASE_URL === ''；小程序里素材默认与 API 同源 */
export const BASE_URL = ASSET_BASE_URL;

/** 与 V2 Web 完全一致的 envelope 语义 */
export const unwrapResponse = (payload) => {
  if (
    payload
    && typeof payload === 'object'
    && Object.prototype.hasOwnProperty.call(payload, 'code')
    && (
      Object.prototype.hasOwnProperty.call(payload, 'data')
      || Object.prototype.hasOwnProperty.call(payload, 'message')
      || Object.prototype.hasOwnProperty.call(payload, 'msg')
    )
  ) {
    if (payload.code === 0 || payload.code === 200) {
      return payload.data ?? payload;
    }
    const error = new Error(payload.message || payload.msg || '请求失败');
    error.data = payload;
    throw error;
  }
  return payload;
};

/** GET 查询串：跳过 undefined/null/''（uni.request 对 GET 也会拼，但这里统一成显式串更可控） */
const buildQuery = (data) => {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  Object.keys(data).forEach((key) => {
    const item = data[key];
    if (item === undefined || item === null || item === '') return;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(item)}`);
  });
  return parts.length ? `?${parts.join('&')}` : '';
};

const buildRequestUrl = (url = '', data, method) => {
  const value = String(url || '');
  const path = isAbsoluteUrl(value) ? value : `${API_BASE_URL}${value.startsWith('/') ? value : `/${value}`}`;
  if (method !== 'GET') return path;
  const query = buildQuery(data);
  if (!query) return path;
  // buildQuery 返回带 "?" 的串；path 已有查询串时改成 "&" 续接
  return path.includes('?') ? `${path}&${query.slice(1)}` : `${path}${query}`;
};

const request = (input = {}, data, extraOptions = {}) => {
  const options = typeof input === 'string'
    ? { ...extraOptions, url: input, data, method: extraOptions.method || 'GET' }
    : { ...input, data: input.data ?? input.params ?? data, method: input.method || 'GET' };

  // 登录后自动带 token；未登录时退化为匿名请求（展馆内容不要求登录）
  const token = getToken();

  const method = String(options.method || 'GET').toUpperCase();
  const url = buildRequestUrl(options.url, options.data, method);
  const timeout = options.timeout || DEFAULT_TIMEOUT;

  return new Promise((resolve, reject) => {
    uni.request({
      url,
      method,
      timeout,
      data: method === 'GET' ? undefined : (options.data || {}),
      header: {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || options.header || {}),
      },
      success: (response) => {
        const status = response.statusCode;
        // 登录态失效：清掉本地 token，避免后续请求继续携带坏 token
        if (status === 401) {
          try {
            clearToken();
          } catch (error) {
            // storage 不可用时忽略
          }
        }
        if (status < 200 || status >= 300) {
          const error = new Error(`HTTP ${status}`);
          error.status = status;
          error.data = response.data;
          console.error('[api] http error:', url, status, response.data);
          reject(error);
          return;
        }
        try {
          resolve(unwrapResponse(response.data));
        } catch (error) {
          reject(error);
        }
      },
      fail: (error) => {
        const message = error?.errMsg || '';
        // 小程序网络失败不抛异常，这里显式打到控制台，便于定位是域名/协议/服务问题
        console.error('[api] request fail:', url, message || error);
        if (/timeout/i.test(message)) {
          reject(new Error('请求超时，请稍后重试'));
          return;
        }
        reject(new Error(message || '网络请求失败'));
      },
    });
  });
};

request.get = (url, data, options = {}) => request(url, data, { ...options, method: 'GET' });
request.post = (url, data, options = {}) => request(url, data, { ...options, method: 'POST' });
request.put = (url, data, options = {}) => request(url, data, { ...options, method: 'PUT' });
request.delete = (url, data, options = {}) => request(url, data, { ...options, method: 'DELETE' });

export { resolveMaterialUrl };
export default request;
