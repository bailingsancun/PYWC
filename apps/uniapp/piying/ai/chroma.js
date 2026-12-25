import { exportPng, makeCanvas, releaseCanvas, withImage } from './canvas.js';

export const MAX_SHEET_SIDE = 1280;
export const MAX_COMPONENTS = 2048;
export const SLOTS = [
  { key: 'torso', aspect: 0.7 }, { key: 'skirt', aspect: 1.45 },
  { key: 'head', aspect: 0.75 }, { key: 'cape', aspect: 0.7 },
  { key: 'thigh', aspect: 0.52 }, { key: 'lowerleg', aspect: 0.66 },
  { key: 'upperarm', aspect: 0.32 }, { key: 'forearm', aspect: 0.32 },
  { key: 'hand', aspect: 0.55 },
];

export function assignSlots(parts) {
  const sorted = [...parts].sort((a, b) => b.area - a.area), used = new Set(), assigned = {};
  for (const slot of SLOTS) {
    let best = null, bestScore = Infinity;
    for (const part of sorted) {
      if (used.has(part)) continue;
      const score = Math.abs(Math.log(Math.max(0.05, part.aspect || part.width / part.height) / slot.aspect));
      if (score < bestScore) { best = part; bestScore = score; }
    }
    if (best && bestScore <= Math.log(2.4)) { assigned[slot.key] = best; used.add(best); }
  }
  return assigned;
}

function estimateBackground(data, width, height) {
  const sum = [0, 0, 0];
  let count = 0;
  for (const [sx, sy] of [[0, 0], [Math.max(0, width - 6), 0], [0, Math.max(0, height - 6)], [Math.max(0, width - 6), Math.max(0, height - 6)]]) {
    for (let y = sy; y < Math.min(sy + 6, height); y++) {
      for (let x = sx; x < Math.min(sx + 6, width); x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] < 24) continue;
        for (let k = 0; k < 3; k++) sum[k] += data[i + k];
        count++;
      }
    }
  }
  return count ? sum.map(value => value / count) : [255, 0, 255];
}

/** 边缘背景洪泛 + 四邻域连通块。复用队列，噪声域封顶，不修改输入像素。 */
export function segmentPixels({ data, width, height }, { tolerance = 96, minAreaRatio = 0.0012, maxParts = 16 } = {}) {
  if (!(width > 0 && height > 0) || Math.max(width, height) > MAX_SHEET_SIDE || data.length !== width * height * 4) {
    throw new Error('零件图像素尺寸无效');
  }
  const total = width * height, color = estimateBackground(data, width, height);
  const bg = new Uint8Array(total), queue = new Int32Array(total), labels = new Int32Array(total).fill(-1);
  let top = 0;
  const pushBg = pixel => {
    if (bg[pixel]) return;
    const i = pixel * 4;
    if (data[i + 3] < 24 || Math.abs(data[i] - color[0]) + Math.abs(data[i + 1] - color[1]) + Math.abs(data[i + 2] - color[2]) <= tolerance) {
      bg[pixel] = 1; queue[top++] = pixel;
    }
  };
  for (let x = 0; x < width; x++) { pushBg(x); pushBg((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { pushBg(y * width); pushBg(y * width + width - 1); }
  while (top) {
    const p = queue[--top], x = p % width;
    if (x) pushBg(p - 1);
    if (x < width - 1) pushBg(p + 1);
    if (p >= width) pushBg(p - width);
    if (p < total - width) pushBg(p + width);
  }
  const stats = [];
  let label = 0;
  for (let p = 0; p < total && label < MAX_COMPONENTS; p++) {
    if (bg[p] || labels[p] !== -1 || data[p * 4 + 3] < 24) continue;
    let head = 0, tail = 0, minX = width, maxX = 0, minY = height, maxY = 0;
    queue[tail++] = p; labels[p] = label;
    const visit = next => {
      if (bg[next] || labels[next] !== -1 || data[next * 4 + 3] < 24) return;
      labels[next] = label; queue[tail++] = next;
    };
    while (head < tail) {
      const current = queue[head++], x = current % width, y = Math.floor(current / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      if (x) visit(current - 1);
      if (x < width - 1) visit(current + 1);
      if (current >= width) visit(current - width);
      if (current < total - width) visit(current + width);
    }
    const partWidth = maxX - minX + 1, partHeight = maxY - minY + 1;
    stats.push({ label, area: tail, x: minX, y: minY, width: partWidth, height: partHeight, aspect: partWidth / partHeight });
    label++;
  }
  const minArea = Math.max(64, total * minAreaRatio);
  const parts = stats.sort((a, b) => b.area - a.area).filter(part => part.area >= minArea).slice(0, maxParts);
  return { data, width, height, labels, parts, componentCount: label };
}

export async function segmentPartsSheet(src, files, work, options) {
  if (!/^data:image\/(png|jpe?g);base64,/i.test(src) || src.length > 40 * 1024 * 1024) throw new Error('零件图格式或大小不受支持');
  const canvas = makeCanvas();
  try {
    return await withImage(canvas, src, files, work, image => {
      const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
      const ratio = Math.min(1, MAX_SHEET_SIDE / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * ratio)); canvas.height = Math.max(1, Math.round(h * ratio));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      work.check();
      return segmentPixels(ctx.getImageData(0, 0, canvas.width, canvas.height), options);
    });
  } finally { releaseCanvas(canvas); }
}

/** 在原槽位尺寸内等比居中；保留透明孔洞和半透明像素，不改变关节几何。 */
export async function fitPartToSlot(sheet, part, width, height, files, work) {
  work.check();
  const crop = makeCanvas(part.width, part.height), target = makeCanvas(width, height);
  try {
    const ctx = crop.getContext('2d'), out = ctx.createImageData(part.width, part.height);
    for (let y = 0; y < part.height; y++) {
      for (let x = 0; x < part.width; x++) {
        const p = (y + part.y) * sheet.width + x + part.x;
        if (sheet.labels[p] !== part.label) continue;
        const to = (y * part.width + x) * 4;
        for (let k = 0; k < 4; k++) out.data[to + k] = sheet.data[p * 4 + k];
      }
    }
    ctx.putImageData(out, 0, 0);
    const scale = Math.min(width / part.width, height / part.height), w = part.width * scale, h = part.height * scale;
    target.getContext('2d').drawImage(crop, (width - w) / 2, (height - h) / 2, w, h);
    return await exportPng(target, files, work);
  } finally { releaseCanvas(crop); releaseCanvas(target); }
}
