import { API_ORIGIN } from '../../adapters/config.js';
import { piyingUrl } from '../resources.js';
import { createRig, point } from '../rig.js';
import { createTempFiles, createWork, cancelledError, exportPng, makeCanvas, releaseCanvas, withImage } from './canvas.js';
import { prepareImagePayload } from './palette.js';
import { assignSlots, fitPartToSlot, segmentPartsSheet, SLOTS } from './chroma.js';

export const REQUEST_TIMEOUT_MS = 330000;
export const LOCAL_LABEL = '本地配色模板（未使用 AI 生图）';
const COSTUME = { torso: 0, skirt: 1, cape: 2, upperarm: 0, forearm: 0, thigh: 1, lowerleg: 1 };
const assetUrl = (baseUrl, src) => /^(?:https?:|data:|blob:|wxfile:|\/)/i.test(src)
  ? src : piyingUrl(`${baseUrl.replace(/\/+$/, '')}/${src}`);
const serviceError = message => Object.assign(new Error(message), { code: 'PIYING_SERVICE' });

export function requestServer({ image, mode, features }, work) {
  work.check();
  return new Promise((resolve, reject) => {
    let task = null, settled = false, off = () => {};
    const timer = setTimeout(() => finish(serviceError('请求超时'), null, true), REQUEST_TIMEOUT_MS);
    function finish(error, value, abort = false) {
      if (settled) return;
      settled = true;
      clearTimeout(timer); off();
      const pending = task; task = null;
      if (abort) { try { pending?.abort?.(); } catch (_) { /* 已结束的请求无需再取消。 */ } }
      if (error) reject(error); else resolve(value);
    }
    off = work.onCancel(() => finish(cancelledError(), null, true));
    if (settled) return;
    try {
      task = uni.request({
        url: `${API_ORIGIN}/api/ai/piying`, method: 'POST', timeout: REQUEST_TIMEOUT_MS,
        header: { 'Content-Type': 'application/json', Accept: 'application/json' },
        data: { image, mode, features }, dataType: 'json',
        success(response) {
          if (settled) return;
          try {
            if (!(response.statusCode >= 200 && response.statusCode < 300)) throw serviceError(`HTTP ${response.statusCode}`);
            const payload = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
            if (Number(payload?.code) !== 200 || !payload.data || typeof payload.data !== 'object') throw serviceError('服务返回数据无效');
            const data = payload.data;
            if (data.refusal) {
              throw Object.assign(new Error(String(data.reason || '照片中无法辨认头部、躯干和至少两条肢体，请换一张清晰人物图').slice(0, 300)), { code: 'PIYING_REFUSED' });
            }
            finish(null, data);
          } catch (error) {
            finish(error.code ? error : serviceError('服务返回数据无效'));
          }
        },
        fail(error) {
          // 用户取消只能终止，绝不借此进入本地回退。
          if (work.cancelled || /abort|cancel/i.test(error?.errMsg || '')) finish(cancelledError());
          else finish(serviceError(/timeout/i.test(error?.errMsg || '') ? '请求超时' : '网络连接失败'));
        },
      });
    } catch (_) { finish(serviceError('无法发起请求')); }
  });
}

function cloneGeneral(general) {
  if (!general?.baseUrl || !general.manifest) throw new Error('将官模板尚未就绪，请稍后重试');
  const manifest = JSON.parse(JSON.stringify(general.manifest));
  for (const key of [...SLOTS.map(slot => slot.key), 'sword']) {
    const part = manifest.parts?.[key];
    if (!part?.src || !Array.isArray(part.size) || part.size.length !== 2
      || !part.size.every(value => Number.isInteger(value) && value > 0 && value <= 4096)) {
      throw new Error(`将官模板缺少有效 PNG 部件：${key}`);
    }
  }
  // 提前校验父子关系，不先上传再发现模板不可用。
  const rig = createRig(manifest);
  try {
    if (['shinN', 'shinF', 'uArmN', 'fArmN', 'handN', 'sword'].some(id => !rig.byId[id])) throw new Error('将官模板缺少武戏关节');
  } finally { rig.destroy(); }
  return manifest;
}

async function tintTemplate(manifest, general, palette, files, scratch, work) {
  const canvas = makeCanvas();
  try {
    // 九个身体槽位 + 原长剑，未染色的头、手、剑也导出成可直接加载的 PNG。
    for (const [key, part] of Object.entries(manifest.parts)) {
      work.check();
      canvas.width = part.size[0]; canvas.height = part.size[1];
      await withImage(canvas, assetUrl(general.baseUrl, part.src), scratch, work, image => {
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        if (Object.prototype.hasOwnProperty.call(COSTUME, key)) {
          ctx.globalCompositeOperation = 'source-atop';
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = palette[COSTUME[key] % palette.length];
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        }
      });
      part.src = await exportPng(canvas, files, work);
    }
  } finally { releaseCanvas(canvas); }
}

async function portraitAtRest(manifest, files, scratch, work) {
  const rig = createRig(manifest, { pose: 'rest' });
  let canvas;
  try {
    const nodes = [...rig.nodes].filter(node => !rig.hidden[node.id]).sort((a, b) => (a.z || 0) - (b.z || 0));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const node of nodes) {
      const [w, h] = manifest.parts[node.part].size;
      for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) {
        const p = point(rig.W[node.id], x, y);
        minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]);
      }
    }
    if (!(maxX > minX && maxY > minY)) throw new Error('无法装配预览');
    canvas = makeCanvas(512, 768);
    const ctx = canvas.getContext('2d'), scale = Math.min(464 / (maxX - minX), 720 / (maxY - minY));
    // 根据包含剑在内的所有角点居中，透明底，不采用服务器定妆图冒充可动角色。
    ctx.translate((512 - (maxX - minX) * scale) / 2, (768 - (maxY - minY) * scale) / 2);
    ctx.scale(scale, scale); ctx.translate(-minX, -minY);
    for (const node of nodes) {
      work.check();
      const part = manifest.parts[node.part];
      await withImage(canvas, part.src, scratch, work, image => {
        ctx.save(); ctx.transform(...rig.W[node.id]);
        ctx.drawImage(image, 0, 0, ...part.size); ctx.restore();
      });
    }
    return await exportPng(canvas, files, work);
  } finally { rig.destroy(); releaseCanvas(canvas); }
}

async function convert({ file, general, mode = 'fast', title = '', onProgress = () => {} }, work) {
  const files = createTempFiles(), scratch = createTempFiles();
  let payload = null, server = null;
  try {
    work.check();
    const manifest = cloneGeneral(general);
    mode = mode === 'refined' ? 'refined' : 'fast';
    onProgress('preprocess', '正在读取照片并提取配色…');
    payload = await prepareImagePayload(file, scratch, work);
    work.check();
    const features = { palette: payload.palette, headwear: '', facialHair: '', costume: '', motifs: '', weapon: 'a long straight sword' };
    let reason = '服务未返回可用的零件图';
    onProgress('request', mode === 'refined' ? '正在请求精致模式（定妆图 + 零件图），可随时取消…' : '正在请求快速模式（零件图），可随时取消…');
    try {
      server = await requestServer({ image: payload.dataUrl, mode, features }, work);
    } catch (error) {
      if (error.code === 'PIYING_CANCELLED' || error.code === 'PIYING_REFUSED') throw error;
      work.check();
      reason = `AI 服务不可用（${error.message}）`;
    } finally { payload.dataUrl = ''; }
    work.check();
    onProgress('template', '正在保留将官关节与长剑，制作 PNG 配色模板…');
    await tintTemplate(manifest, general, payload.palette, files, scratch, work);
    let used = 0;
    let partsSheet = null;
    const source = Array.isArray(server?.images) ? server.images.find(item => item?.kind === 'parts')?.dataUrl : null;
    if (source) {
      const staged = {};
      try {
        onProgress('segment', '正在抠取零件并匹配九个关节槽位…');
        const sheet = await segmentPartsSheet(source, scratch, work, {
          maxParts: mode === 'refined' ? 18 : 14, minAreaRatio: mode === 'refined' ? 0.001 : 0.0016,
        });
        work.check();
        partsSheet = { width: sheet.width, height: sheet.height, count: sheet.parts.length };
        const assigned = assignSlots(sheet.parts), keys = Object.keys(assigned);
        if (keys.length >= 3) {
          for (const key of keys) {
            staged[key] = await fitPartToSlot(sheet, assigned[key], ...manifest.parts[key].size, files, work);
          }
          work.check();
          // 全部成功才覆盖；任一裁剪失败时不会留下半套 AI 零件。
          for (const key of keys) {
            await files.remove(manifest.parts[key].src);
            manifest.parts[key].src = staged[key];
          }
          used = keys.length;
        } else { reason = '可匹配的独立零件不足 3 个，已整体回退'; }
      } catch (error) {
        await Promise.all(Object.values(staged).map(src => files.remove(src)));
        if (error.code === 'PIYING_CANCELLED') throw error;
        work.check();
        reason = `零件图处理失败（${error.message}），已整体回退`;
      }
    }
    work.check();
    const provider = used ? String(server?.provider || 'image').slice(0, 80) : 'local-template';
    const message = used
      ? `已采用 AI 生图的 ${used} 个零件；其余使用本地配色模板，保留原关节与长剑。`
      : `${LOCAL_LABEL}。${reason}；仅参考照片配色，未识别人像。`;
    server = null;
    const id = `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    const displayTitle = Array.from(String(title).trim()).slice(0, 16).join('') || (used ? '我的皮影' : '配色皮影');
    manifest.name = id; manifest.title = displayTitle; manifest.description = message;
    onProgress('preview', '正在按原骨架装配透明 PNG 预览…');
    const portrait = await portraitAtRest(manifest, files, scratch, work);
    work.check();
    return { id, title: displayTitle, kind: 'ai', baseUrl: general.baseUrl, portrait, manifest,
      meta: { message, provider, mode, partsSheet }, dispose: files.dispose };
  } catch (error) {
    await files.dispose();
    work.check();
    throw error;
  } finally {
    if (payload) payload.dataUrl = '';
    payload = null; server = null;
    await scratch.dispose();
  }
}

export function createAiTask(options) {
  const work = createWork();
  const promise = Promise.resolve().then(() => convert(options, work)).then(async record => {
    if (work.cancelled) { await record.dispose(); throw cancelledError(); }
    return record;
  });
  return { cancel: () => work.cancel(), promise };
}
