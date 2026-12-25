import { createResourceScope, loadImage } from '../resources.js';

export const cancelledError = () => Object.assign(new Error('生成已取消'), { code: 'PIYING_CANCELLED' });

/** 不依赖小程序的 AbortController；同时中止 request 和 resources 的图片加载。 */
export function createWork() {
  let cancelled = false;
  const listeners = new Set();
  return {
    get cancelled() { return cancelled; },
    check() { if (cancelled) throw cancelledError(); },
    onCancel(fn) {
      if (cancelled) { fn(); return () => {}; }
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    cancel() {
      if (cancelled) return;
      cancelled = true;
      for (const fn of [...listeners]) fn();
      listeners.clear();
    },
  };
}

export function makeCanvas(width = 1, height = 1) {
  let canvas;
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function') {
    canvas = wx.createOffscreenCanvas({ type: '2d', width, height });
  }
  // #endif
  // #ifdef H5
  if (!canvas && typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
  }
  // #endif
  if (!canvas || !canvas.getContext('2d')) throw new Error('当前环境不支持离屏 Canvas 2D，请更新微信后重试');
  return canvas;
}

export function releaseCanvas(canvas) {
  if (canvas) { canvas.width = 1; canvas.height = 1; }
}

const unlink = path => new Promise(resolve => {
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined' && wx.getFileSystemManager) {
    try { wx.getFileSystemManager().unlink({ filePath: path, complete: resolve }); }
    catch (_) { resolve(); }
    return;
  }
  // #endif
  resolve();
});

/** 仅登记本次写入/导出的文件，绝不删除相册、原素材或其它会话文件。 */
export function createTempFiles() {
  const paths = new Set();
  let disposed = false;
  return {
    async keep(path) {
      if (disposed) { await unlink(path); throw cancelledError(); }
      paths.add(path);
      return path;
    },
    async remove(path) {
      if (paths.delete(path)) await unlink(path);
    },
    async dispose() {
      disposed = true;
      const owned = [...paths];
      paths.clear();
      await Promise.all(owned.map(unlink));
    },
  };
}

let sequence = 0;
export async function writeDataUrl(dataUrl, files, work) {
  work.check();
  const match = /^data:image\/(png|jpe?g);base64,([a-z\d+/=\s]+)$/i.exec(dataUrl);
  if (!match) throw new Error('图像必须是 PNG 或 JPEG base64 数据');
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined' && wx.getFileSystemManager) {
    const ext = match[1].toLowerCase() === 'png' ? 'png' : 'jpg';
    const path = `${wx.env.USER_DATA_PATH}/piying-ai-${Date.now().toString(36)}-${++sequence}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    try {
      await new Promise((resolve, reject) => wx.getFileSystemManager().writeFile({
        filePath: path, data: match[2], encoding: 'base64', success: resolve,
        fail: () => reject(new Error('临时图像写入失败，请检查可用空间')),
      }));
    } catch (error) { await unlink(path); throw error; }
    await files.keep(path);
    work.check();
    return path;
  }
  // #endif
  return dataUrl;
}

/** 有些基础库离屏 Canvas 没有 toDataURL；使用原生导出后读回 base64。 */
async function exportTemp(canvas, type, files, work) {
  work.check();
  const path = await new Promise((resolve, reject) => uni.canvasToTempFilePath({
    canvas, x: 0, y: 0, width: canvas.width, height: canvas.height,
    destWidth: canvas.width, destHeight: canvas.height, fileType: type, quality: 0.92,
    success: result => resolve(result.tempFilePath),
    fail: () => reject(new Error('Canvas 图片导出失败，请更新微信后重试')),
  }));
  if (!path) throw new Error('Canvas 未返回图片路径');
  await files.keep(path);
  work.check();
  return path;
}

export async function canvasDataUrl(canvas, mime, files, work) {
  work.check();
  try {
    const value = canvas.toDataURL?.(mime, 0.92);
    if (typeof value === 'string' && /^data:image\/(png|jpe?g);base64,.+/i.test(value)
      && (mime !== 'image/png' || value.startsWith('data:image/png;base64,'))) return value;
  } catch (_) { /* 微信基础库差异，继续尝试原生导出。 */ }
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined' && wx.getFileSystemManager) {
    const type = mime === 'image/png' ? 'png' : 'jpg';
    const path = await exportTemp(canvas, type, files, work);
    try {
      const data = await new Promise((resolve, reject) => wx.getFileSystemManager().readFile({
        filePath: path, encoding: 'base64', success: result => resolve(result.data),
        fail: () => reject(new Error('无法读取临时图像')),
      }));
      work.check();
      return `data:image/${type === 'jpg' ? 'jpeg' : 'png'};base64,${data}`;
    } finally { await files.remove(path); }
  }
  // #endif
  throw new Error('Canvas 无法导出图片（请检查素材服务跨域设置）');
}

export async function exportPng(canvas, files, work) {
  const dataUrl = await canvasDataUrl(canvas, 'image/png', files, work);
  if (!dataUrl.startsWith('data:image/png;base64,')) throw new Error('Canvas 未导出透明 PNG');
  return writeDataUrl(dataUrl, files, work);
}

/** H5 的 resources.loadImage 没有 crossOrigin 参数，先通过 CORS 请求转成同源 blob。 */
function h5ImageBlob(src, work) {
  return new Promise((resolve, reject) => {
    let task, settled = false, off = () => {};
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      off();
      if (error) reject(error); else resolve(value);
    };
    off = work.onCancel(() => {
      finish(cancelledError());
      try { task?.abort?.(); } catch (_) { /* 忽略已结束的请求。 */ }
    });
    if (settled) return;
    try {
      task = uni.request({
        url: src, method: 'GET', responseType: 'arraybuffer', timeout: 15000,
        success: response => {
          if (response.statusCode >= 200 && response.statusCode < 300) finish(null, response.data);
          else finish(new Error('模板图片读取失败'));
        },
        fail: () => finish(new Error('模板图片读取失败，请检查素材服务及跨域设置')),
      });
    } catch (error) { finish(error); }
  });
}

export async function withImage(canvas, src, files, work, use) {
  work.check();
  let path = src, temporary = '', blobUrl = '';
  const scope = createResourceScope();
  const off = work.onCancel(() => scope.destroy());
  try {
    // #ifdef MP-WEIXIN
    if (typeof wx !== 'undefined' && /^data:/i.test(src)) {
      path = temporary = await writeDataUrl(src, files, work);
    }
    // #endif
    // #ifdef H5
    if (typeof window !== 'undefined' && /^(?:https?:|\/\/)/i.test(src)) {
      const bytes = await h5ImageBlob(src, work);
      work.check();
      path = blobUrl = URL.createObjectURL(new Blob([bytes]));
    }
    // #endif
    const image = await loadImage(canvas, path, { scope });
    work.check();
    return await use(image);
  } finally {
    off();
    scope.destroy();
    if (temporary) await files.remove(temporary);
    // #ifdef H5
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    // #endif
  }
}

/** 相册选择的路径归平台所有；不复制/持久保存原照片。取消不是错误。 */
export function choosePhoto() {
  return new Promise((resolve, reject) => {
    const fail = error => /cancel/i.test(error?.errMsg || '') ? resolve(null) : reject(new Error('无法打开相册，请稍后重试'));
    // #ifdef MP-WEIXIN
    if (typeof wx !== 'undefined') {
      uni.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['original'],
        success: result => {
          const file = result.tempFiles?.[0];
          resolve(file ? { path: file.tempFilePath, size: file.size } : null);
        }, fail });
      return;
    }
    // #endif
    // #ifdef H5
    uni.chooseImage({ count: 1, sourceType: ['album'], sizeType: ['original'],
      success: result => {
        const file = result.tempFiles?.[0];
        resolve(file ? { path: file.path || result.tempFilePaths?.[0], size: file.size, type: file.type || '' } : null);
      }, fail });
    return;
    // #endif
    reject(new Error('当前平台暂不支持照片转换'));
  });
}
