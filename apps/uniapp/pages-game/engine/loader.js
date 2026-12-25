/**
 * 实现功能：小程序 Canvas 2D 图片加载器（rig.js / assets.js 共用）
 * 职责：
 *   - 依次尝试：绝对包路径 → 去掉前导 / → 分包相对路径（../static/...）→ wx.getImageInfo 取可用路径；
 *   - 同一 src 做全局 Promise 缓存（8 个小兵共享同一批部件图，不会重复解码）；
 *   - 加载完成后把清单里的原始尺寸写入 __w/__h 与 naturalWidth/naturalHeight（引擎按比例绘制时使用）。
 */
const imageCache = new Map();

export const imageCandidates = (src) => {
  const list = [src];
  if (typeof src === 'string' && src.startsWith('/')) {
    const noSlash = src.slice(1);
    if (!list.includes(noSlash)) list.push(noSlash);
    const parts = noSlash.split('/');
    if (parts[0] === 'pages-game' && parts.length > 1) {
      const rel = `../${parts.slice(1).join('/')}`;
      if (!list.includes(rel)) list.push(rel);
    }
  }
  return list;
};

export const loadCanvasImage = (canvas, src, w, h) => {
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve, reject) => {
    try {
      if (!canvas || typeof canvas.createImage !== 'function') {
        reject(new Error('canvas.createImage 不可用'));
        return;
      }
      const img = canvas.createImage();
      let infoW = w || 0;
      let infoH = h || 0;
      const candidates = imageCandidates(src);
      let idx = 0;
      let triedInfo = false;

      const done = () => {
        try {
          img.__w = infoW || img.width || 0;
          img.__h = infoH || img.height || 0;
        } catch (error) { /* ignore */ }
        try {
          img.naturalWidth = infoW || img.width || 0;
          img.naturalHeight = infoH || img.height || 0;
        } catch (error) { /* ignore */ }
        resolve(img);
      };

      const tryInfo = (i) => {
        if (typeof wx === 'undefined' || typeof wx.getImageInfo !== 'function' || i >= candidates.length) {
          reject(new Error(`图片加载失败：${src}`));
          return;
        }
        wx.getImageInfo({
          src: candidates[i],
          success: (info) => {
            try {
              if (info && info.width) infoW = info.width;
              if (info && info.height) infoH = info.height;
              if (info && info.path) img.src = info.path;
              else tryInfo(i + 1);
            } catch (error) {
              reject(new Error(`图片加载失败：${src}`));
            }
          },
          fail: () => tryInfo(i + 1),
        });
      };

      img.onload = done;
      img.onerror = () => {
        if (idx < candidates.length) {
          img.src = candidates[idx];
          idx += 1;
        } else if (!triedInfo) {
          triedInfo = true;
          tryInfo(0);
        } else {
          reject(new Error(`图片加载失败：${src}`));
        }
      };
      img.src = candidates[idx];
      idx += 1;
    } catch (error) {
      reject(new Error(`图片加载失败：${src}`));
    }
  });
  imageCache.set(src, promise);
  return promise;
};
