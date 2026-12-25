import { canvasDataUrl, makeCanvas, releaseCanvas, withImage } from './canvas.js';

export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
export const MAX_PHOTO_SIDE = 1024;

export function photoSize(width, height) {
  if (!(width > 0 && height > 0)) throw new Error('图片尺寸无效');
  const ratio = Math.min(1, MAX_PHOTO_SIDE / Math.max(width, height));
  const size = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
  if (Math.min(...size) < 180) throw new Error('图片分辨率太低或过于狭长（缩放后短边至少 180px）');
  return size;
}

/** 与 Web 一致的量化主色采样；灰阶照片用实际灰色，不捏造人物特征。 */
export function extractPalette({ data, width, height }, count = 4) {
  const buckets = new Map();
  let gray = 0, samples = 0;
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 180) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      gray += (r + g + b) / 3;
      samples++;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if ((max > 246 && min > 236) || max < 26 || max - min < 16) continue;
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
      bucket.r += r; bucket.g += g; bucket.b += b; bucket.n++;
      buckets.set(key, bucket);
    }
  }
  const colors = [...buckets.values()].sort((a, b) => b.n - a.n)
    .map(item => [item.r, item.g, item.b].map(value => Math.round(value / item.n)));
  const picked = [];
  for (const color of colors) {
    if (picked.length >= count) break;
    if (picked.every(other => color.reduce((sum, value, i) => sum + Math.abs(value - other[i]), 0) > 60)) picked.push(color);
  }
  if (!picked.length) picked.push(Array(3).fill(samples ? Math.round(gray / samples) : 128));
  return picked.map(color => `#${color.map(value => value.toString(16).padStart(2, '0')).join('')}`);
}

function photoInfo(invoke, options, work, message) {
  return new Promise((resolve, reject) => {
    let settled = false, off = () => {};
    const finish = (error, value) => {
      if (settled) return;
      settled = true; off();
      if (error) reject(error); else resolve(value);
    };
    off = work.onCancel(() => {
      try { work.check(); } catch (error) { finish(error); }
    });
    if (settled) return;
    try {
      invoke({ ...options, success: value => finish(null, value), fail: () => finish(new Error(message)) });
    } catch (_) { finish(new Error(message)); }
  });
}

export async function prepareImagePayload(file, files, work) {
  work.check();
  if (!file?.path) throw new Error('请先选择一张人物照片');
  if (file.type && !/^image\/(png|jpe?g|webp)$/i.test(file.type)) throw new Error('请选择 JPG、PNG 或 WebP 图片');
  let size = file.size;
  if (!Number.isFinite(size)) {
    size = (await photoInfo(options => uni.getFileInfo(options), { filePath: file.path }, work, '无法读取照片大小')).size;
  }
  work.check();
  if (!(size > 0) || size > MAX_PHOTO_BYTES) throw new Error('照片大小需在 0～12MB 之间，请先压缩后重试');
  const info = await photoInfo(options => uni.getImageInfo(options), { src: file.path }, work, '图片解码失败，请换一张 JPG、PNG 或 WebP');
  work.check();
  if (info.type && !/^(png|jpe?g|webp)$/i.test(info.type)) throw new Error('请选择 JPG、PNG 或 WebP 图片');
  photoSize(info.width, info.height);
  const canvas = makeCanvas();
  try {
    return await withImage(canvas, file.path, files, work, async image => {
      const [width, height] = photoSize(image.naturalWidth || image.width, image.naturalHeight || image.height);
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, width, height);
      const palette = extractPalette(ctx.getImageData(0, 0, width, height));
      // JPEG 不能保留透明度：铺白只用于上传，主色仍从原像素采样。
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      const dataUrl = await canvasDataUrl(canvas, 'image/jpeg', files, work);
      work.check();
      return { dataUrl, width, height, palette };
    });
  } finally { releaseCanvas(canvas); }
}
