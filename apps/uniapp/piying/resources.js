import { resolveMaterialUrl } from '../adapters/config.js';

const ABSOLUTE = /^(?:https?:|data:|blob:|wxfile:|\/\/)/i;
const DEFAULT_TIMEOUT = 15000;
const timeoutValue = value => Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT;

/** 素材属于 PiYingGameWeChat 的 HTTP 服务，不导入、不压缩、不打入小程序包。 */
export function piyingUrl(path = '') {
  const value = String(path || '').trim();
  if (ABSOLUTE.test(value)) return value;
  const relative = value.replace(/^\/+/, '');
  return resolveMaterialUrl(relative.startsWith('images/piying/')
    ? `/${relative}` : `/images/piying/${relative}`);
}

function releaseImage(image) {
  image.onload = null;
  image.onerror = null;
  try { image.src = ''; } catch (_) { /* 部分 CanvasImage 不接受空路径，去掉引用即可释放。 */ }
}

/** 每次创建 renderer 独立持有；失败时中止同组未完成请求，释放已完成图片。 */
export function createResourceScope() {
  let destroyed = false;
  const pending = new Set(), images = new Set();
  return {
    track(cancel) {
      if (destroyed) { cancel(); return () => {}; }
      pending.add(cancel);
      return () => pending.delete(cancel);
    },
    keep(image) {
      if (destroyed) releaseImage(image);
      else images.add(image);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const cancel of Array.from(pending)) cancel();
      pending.clear();
      for (const image of images) releaseImage(image);
      images.clear();
    },
  };
}

export function loadJson(url, { timeout = DEFAULT_TIMEOUT, scope } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false, task = null, untrack = () => {};
    const duration = timeoutValue(timeout);
    const timer = setTimeout(() => fail(new Error(`JSON 加载超时：${url}`), true), duration);
    function finish(error, value, abort = false) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      untrack();
      const request = task;
      task = null;
      if (abort && request && typeof request.abort === 'function') {
        try { request.abort(); } catch (_) { /* 保留最初的错误。 */ }
      }
      if (error) reject(error); else resolve(value);
    }
    function fail(error, abort = false) { finish(error, undefined, abort); }
    if (scope) untrack = scope.track(() => fail(new Error(`JSON 加载已取消：${url}`), true));
    if (settled) return;
    try {
      if (typeof uni === 'undefined' || typeof uni.request !== 'function') throw new Error('当前环境不支持 uni.request');
      task = uni.request({
        url, method: 'GET', dataType: 'text', responseType: 'text', timeout: duration,
        success(response) {
          if (settled) return;
          try {
            if (!(response.statusCode >= 200 && response.statusCode < 300)) {
              throw new Error(`无法读取 ${url} (${response.statusCode})`);
            }
            const data = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
            if (!data || typeof data !== 'object' || Object.prototype.toString.call(data) === '[object ArrayBuffer]') {
              throw new Error('JSON 根节点必须是对象或数组');
            }
            finish(null, data);
          } catch (error) { fail(new Error(`JSON 无效：${url}；${error.message}`)); }
        },
        fail: error => fail(new Error(`JSON 加载失败：${url}；${error?.errMsg || '请求失败'}`)),
      });
    } catch (error) { fail(error, true); }
  });
}

export function loadImage(canvas, url, { timeout = DEFAULT_TIMEOUT, scope } = {}) {
  return new Promise((resolve, reject) => {
    let image;
    try {
      // #ifdef MP-WEIXIN
      if (canvas && typeof canvas.createImage === 'function') image = canvas.createImage();
      // #endif
      // #ifdef H5
      if (!image && typeof Image !== 'undefined') {
        image = new Image();
        // 素材服务带 CORS 头；声明 anonymous 才能让画布可读回（关节手柄像素验证等）。
        image.crossOrigin = 'anonymous';
      }
      // #endif
      if (!image) throw new Error('需要微信 Canvas 2D 节点或 H5 Image');
    } catch (error) { reject(error); return; }
    let settled = false, untrack = () => {};
    const timer = setTimeout(() => finish(new Error(`图片加载超时：${url}`)), timeoutValue(timeout));
    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      untrack();
      image.onload = null;
      image.onerror = null;
      if (error) { releaseImage(image); reject(error); }
      else { if (scope) scope.keep(image); resolve(image); }
    }
    if (scope) untrack = scope.track(() => finish(new Error(`图片加载已取消：${url}`)));
    if (settled) return;
    image.onload = () => {
      if (!(image.width > 0 && image.height > 0)) finish(new Error(`图片尺寸无效：${url}`));
      else finish();
    };
    image.onerror = () => finish(new Error(`图片加载失败：${url}`));
    try { image.src = url; } catch (error) { finish(error); }
  });
}
