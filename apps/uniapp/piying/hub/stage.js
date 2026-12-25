/**
 * 幕后互动舞台：Web CurtainHub 的原生 Canvas 移植。
 * 关节拖动 / 缩放 / 砌末摆放沿用 Web 版同一套矩阵与百分比模型；
 * 只绘制、不创建 DOM，页面侧不经过运行时样式绑定。
 */
import { createRig, T, mul, point } from '../rig.js';
import { piyingUrl, loadJson, loadImage, createResourceScope } from '../resources.js';

export const SCENE_LABELS = {
  citywall: '城楼', hill: '山石', pine: '松树', tent: '军帐', banner: '军旗',
  cloud: '云纹', fire: '火焰', black_mist: '黑雾', arrow: '流矢',
  arrow_front: '断矢前半', arrow_back: '断矢后半',
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** 「持剑拄地」剑尖超出虚拟画布，底部留白与 Web hub 一致 */
const EXTRA_BOTTOM = 96;
const HANDLE_HIT = 14;

const assetUrl = (baseUrl, src) => /^(?:https?:|data:|blob:|wxfile:|\/)/i.test(src)
  ? piyingUrl(src) : piyingUrl(`${String(baseUrl).replace(/\/+$/, '')}/${src}`);

export async function createHubStage(canvas, { onState, requestFrame, cancelFrame } = {}) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) throw new Error('无法取得 Canvas 2D 上下文');
  const scope = createResourceScope();
  const frame = requestFrame || (callback => setTimeout(() => callback(Date.now()), 16));
  const cancel = cancelFrame || (id => clearTimeout(id));
  let destroyed = false;

  const catalog = await loadJson(piyingUrl('scenery/index.json'), { scope });
  if (!Array.isArray(catalog.pieces)) throw new Error('场景索引无效');
  const library = catalog.pieces.map(piece => ({
    name: piece.name,
    label: SCENE_LABELS[piece.name] || String(piece.role || piece.name).split('·')[0].trim(),
    role: piece.role || '',
    aspect: piece.size?.[0] > 0 && piece.size?.[1] > 0 ? piece.size[0] / piece.size[1] : 1,
    src: piyingUrl(`scenery/${piece.file}`),
  }));
  const sceneryImages = {};
  await Promise.all(catalog.pieces.map(async piece => {
    sceneryImages[piece.name] = await loadImage(canvas, piyingUrl(`scenery/${piece.file}`), { scope });
  }));

  let rig = null, images = {}, base = {}, idleCfg = {}, t0 = Date.now();
  let cssW = 320, cssH = 180, dpr = 1, fitScale = 1, zoom = 1;
  let placed = [], selectedId = null, lastPickedId = '', handlesVisible = false;
  let drag = null, running = false, frameId = null, ready = false;
  let paper = null, vignette = null;

  const now = () => Date.now();
  const stageW = () => rig?.manifest.stage?.width || 900;
  const stageH = () => rig?.manifest.stage?.height || 860;
  const scale = () => rig?.scale || 1;
  const offset = () => [(cssW - stageW() * scale()) / 2, cssH - (stageH() + EXTRA_BOTTOM) * scale()];
  const world = node => mul(T(...offset()), rig.W[node.id]);
  const selected = () => placed.find(item => item.id === selectedId) || null;
  const tipText = () => (selected()
    ? '拖动组件挪位置 · 操作条可缩放 / 翻转 / 移除'
    : handlesVisible ? '拖动金色关节点调试动作 · 点空白收起'
      : '点皮影显示关节点 · 添加组件布置场景');

  function emit() {
    if (destroyed) return;
    const item = selected();
    onState?.({
      ready,
      zoomPercent: Math.round(zoom * 100),
      placedCount: placed.length,
      selected: item ? { id: item.id, label: item.label } : null,
      handlesVisible,
    });
  }

  /* ---------------- 骨骼 / 缩放 ---------------- */

  function applyAngles(time) {
    if (!rig) return;
    for (const node of rig.nodes) {
      const cfg = idleCfg[node.id];
      const sway = cfg ? cfg[0] * Math.sin(((time - t0) / 1000) * cfg[1] + cfg[2]) : 0;
      node.angle = (base[node.id] ?? node.angle) + sway;
    }
    rig.refresh();
  }

  /** 人物 + 武器包围盒水平居中，与 Web centerRig 同算法 */
  function centerRig() {
    if (!rig) return;
    let min = Infinity, max = -Infinity;
    for (const node of rig.nodes) {
      const size = rig.manifest.parts?.[node.part]?.size;
      const m = rig.W[node.id];
      if (!size || !m) continue;
      for (const [x, y] of [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]]) {
        const px = m[0] * x + m[2] * y + m[4];
        if (px < min) min = px;
        if (px > max) max = px;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return;
    const delta = ((stageW() * scale()) / 2 - (min + max) / 2) / scale();
    if (Math.abs(delta) < 1) return;
    const [px, py] = rig.stagePos;
    rig.setStagePos([px + delta, py]);
  }

  function applyFit() {
    if (!rig) return;
    const m = rig.manifest.stage?.fit || {};
    const w = cssW - (m.marginX ?? 44);
    const h = cssH - (m.marginY ?? 130);
    fitScale = clamp(Math.min(w / stageW(), h / (stageH() + EXTRA_BOTTOM)), m.min ?? 0.3, m.max ?? 1);
    rig.setScale(Math.max(0.1, fitScale * zoom));
    centerRig();
  }

  function resize(width, height, ratio) {
    cssW = Math.max(80, width);
    cssH = Math.max(60, height);
    dpr = Math.min(ratio || 1, 2);
    const pixelWidth = Math.round(cssW * dpr), pixelHeight = Math.round(cssH * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    paper = ctx.createRadialGradient(cssW * .46, cssH * .44, 10, cssW * .5, cssH * .5, Math.max(cssW, cssH) * .75);
    paper.addColorStop(0, '#fff8e6');
    paper.addColorStop(.46, '#f8eccf');
    paper.addColorStop(.78, '#eeddbd');
    paper.addColorStop(1, '#e6d2ac');
    vignette = ctx.createRadialGradient(cssW / 2, cssH / 2, Math.min(cssW, cssH) * .35, cssW / 2, cssH / 2, Math.max(cssW, cssH) * .72);
    vignette.addColorStop(0, 'rgba(150,110,60,0)');
    vignette.addColorStop(1, 'rgba(150,110,60,0.26)');
    applyFit();
    if (!running) draw(now());
  }

  function zoomBy(delta) {
    zoom = clamp(Number((zoom + delta).toFixed(2)), 0.55, 1.9);
    applyFit();
    emit();
  }

  async function mountCharacter(record) {
    if (destroyed) return;
    if (!record?.manifest || !record?.baseUrl) throw new Error('角色需要 manifest 和 baseUrl');
    ready = false;
    emit();
    rig?.destroy();
    rig = null;
    images = {};
    const manifest = record.manifest;
    const next = createRig(manifest);
    const parts = {};
    await Promise.all([...new Set(next.nodes.map(node => node.part))].map(async part => {
      const def = manifest.parts?.[part];
      if (!def?.src || !(def.size?.[0] > 0) || !(def.size?.[1] > 0)) throw new Error(`部件路径或尺寸无效：${part}`);
      parts[part] = await loadImage(canvas, assetUrl(record.baseUrl, def.src), { scope });
    }));
    if (destroyed) { next.destroy(); return; }
    rig = next;
    images = Object.fromEntries(rig.nodes.map(node => [node.id, parts[node.part]]));
    base = Object.fromEntries(rig.nodes.map(node => [node.id, node.angle]));
    idleCfg = manifest.idle || {};
    t0 = now();
    handlesVisible = false;
    drag = null;
    applyFit();
    ready = true;
    emit();
    if (!running) draw(now());
  }

  /* ---------------- 砌末 ---------------- */

  function addScene(piece) {
    const index = placed.length;
    const width = clamp((piece.aspect > 2 ? 30 : 20) + Math.random() * 4, 8, 40);
    const entry = {
      id: `${piece.name}-${Date.now().toString(36)}-${index}`,
      name: piece.name,
      label: piece.label,
      aspect: piece.aspect,
      x: 28 + ((index * 17) % 46) + (Math.random() * 6 - 3),
      y: 50 + ((index * 11) % 26) + (Math.random() * 6 - 3),
      width,
      flip: false,
    };
    // 新组件插在最后一次指针选中的组件下面，选中者始终压住新加的
    const anchor = lastPickedId ? placed.findIndex(item => item.id === lastPickedId) : -1;
    if (anchor >= 0) placed.splice(anchor, 0, entry);
    else placed.push(entry);
    selectedId = entry.id;
    emit();
    return entry;
  }

  function bringToFront(item) {
    const index = placed.indexOf(item);
    if (index < 0 || index === placed.length - 1) return;
    placed.splice(index, 1);
    placed.push(item);
  }

  function selectScene(id) {
    const item = placed.find(entry => entry.id === id);
    if (!item) return;
    selectedId = id;
    lastPickedId = id;
    bringToFront(item);
    emit();
  }

  function deselect() {
    selectedId = null;
    emit();
  }

  function removeScene(id) {
    placed = placed.filter(entry => entry.id !== id);
    if (selectedId === id) selectedId = null;
    if (lastPickedId === id) lastPickedId = '';
    emit();
  }

  function sceneScale(delta) {
    const item = selected();
    if (!item) return;
    item.width = clamp(item.width * (1 + delta), 5, 80);
  }

  function flipScene() {
    const item = selected();
    if (item) item.flip = !item.flip;
  }

  /* ---------------- 命中 / 拖动 ---------------- */

  function hitHandle(x, y) {
    if (!rig || !handlesVisible) return null;
    for (const node of rig.nodes) {
      if (rig.hidden[node.id]) continue;
      const [hx, hy] = point(world(node), node.tip[0], node.tip[1]);
      if (Math.hypot(x - hx, y - hy) <= HANDLE_HIT) return node;
    }
    return null;
  }

  function hitScene(x, y) {
    for (let index = placed.length - 1; index >= 0; index--) {
      const item = placed[index];
      const w = item.width / 100 * cssW, h = w / item.aspect;
      const cx = item.x / 100 * cssW, cy = item.y / 100 * cssH;
      if (x >= cx - w / 2 && x <= cx + w / 2 && y >= cy - h / 2 && y <= cy + h / 2) return item;
    }
    return null;
  }

  /** 旋转部件取外接矩形，判定偏宽松，与 Web hitsAnyPart 一致 */
  function hitPart(x, y) {
    if (!rig) return false;
    const [ox, oy] = offset();
    for (const node of rig.nodes) {
      if (rig.hidden[node.id]) continue;
      const size = rig.manifest.parts?.[node.part]?.size;
      const m = rig.W[node.id];
      if (!size || !m) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]]) {
        const [wx, wy] = point(m, px, py);
        minX = Math.min(minX, wx + ox); maxX = Math.max(maxX, wx + ox);
        minY = Math.min(minY, wy + oy); maxY = Math.max(maxY, wy + oy);
      }
      if (maxX - minX < 3 || maxY - minY < 3) continue;
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) return true;
    }
    return false;
  }

  function pointerDown(x, y) {
    if (destroyed || !ready) return;
    const handle = hitHandle(x, y);
    if (handle) {
      if (handle.parent === null) {
        drag = { mode: 'move', start: [x, y], base: rig.stagePos };
      } else {
        const [ox, oy] = offset();
        const O = point(rig.W[handle.id], handle.pivot[0], handle.pivot[1]);
        O[0] += ox; O[1] += oy;
        drag = { mode: 'rot', id: handle.id, O, startAng: Math.atan2(y - O[1], x - O[0]), base: base[handle.id] };
      }
      return;
    }
    const item = hitScene(x, y);
    if (item) {
      selectScene(item.id);
      drag = { mode: 'scene', id: item.id, startX: x, startY: y, x0: item.x, y0: item.y };
      return;
    }
    if (hitPart(x, y)) {
      if (!handlesVisible) { handlesVisible = true; emit(); }
      return;
    }
    handlesVisible = false;
    selectedId = null;
    emit();
  }

  function pointerMove(x, y) {
    if (!drag || destroyed) return;
    if (drag.mode === 'move') {
      rig.setStagePos([drag.base[0] + (x - drag.start[0]) / scale(), drag.base[1] + (y - drag.start[1]) / scale()]);
      return;
    }
    if (drag.mode === 'rot') {
      const cur = Math.atan2(y - drag.O[1], x - drag.O[0]);
      base[drag.id] = drag.base + ((cur - drag.startAng) * 180) / Math.PI;
      return;
    }
    const item = placed.find(entry => entry.id === drag.id);
    if (!item) return;
    item.x = clamp(drag.x0 + ((x - drag.startX) / cssW) * 100, 0, 100);
    item.y = clamp(drag.y0 + ((y - drag.startY) / cssH) * 100, 0, 100);
  }

  function pointerUp() {
    drag = null;
  }

  /* ---------------- 绘制 / 循环 ---------------- */

  function draw(time) {
    if (destroyed) return;
    applyAngles(time);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = paper || '#f2e3c4';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.strokeStyle = 'rgba(60,40,20,0.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 26; x < cssW; x += 26) { ctx.moveTo(x, 0); ctx.lineTo(x, cssH); }
    for (let y = 26; y < cssH; y += 26) { ctx.moveTo(0, y); ctx.lineTo(cssW, y); }
    ctx.stroke();

    for (const item of placed) {
      const image = sceneryImages[item.name];
      if (!image) continue;
      const w = item.width / 100 * cssW, h = w / item.aspect;
      const cx = item.x / 100 * cssW, cy = item.y / 100 * cssH;
      ctx.save();
      ctx.translate(cx, cy);
      if (item.flip) ctx.scale(-1, 1);
      ctx.shadowColor = 'rgba(70,40,12,0.22)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.restore();
      if (item.id === selectedId) {
        ctx.save();
        ctx.strokeStyle = 'rgba(150,96,30,0.7)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8);
        ctx.restore();
      }
    }

    if (rig) {
      const [ox, oy] = offset();
      for (const node of [...rig.nodes].sort((a, b) => a.z - b.z)) {
        if (rig.hidden[node.id]) continue;
        const image = images[node.id];
        const size = rig.manifest.parts[node.part]?.size;
        if (!image || !size) continue;
        const m = rig.W[node.id];
        ctx.setTransform(dpr * m[0], dpr * m[1], dpr * m[2], dpr * m[3], dpr * (m[4] + ox), dpr * (m[5] + oy));
        ctx.drawImage(image, 0, 0, size[0], size[1]);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (handlesVisible) {
        for (const node of rig.nodes) {
          if (rig.hidden[node.id]) continue;
          const [x, y] = point(world(node), node.tip[0], node.tip[1]);
          ctx.beginPath();
          if (node.parent === null) {
            ctx.rect(x - 6, y - 6, 12, 12);
            ctx.fillStyle = '#4a7dbf';
          } else {
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#d4af37';
          }
          ctx.fill();
          ctx.strokeStyle = drag?.id === node.id ? '#a13a22' : 'rgba(60,35,15,0.85)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = vignette || 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.fillStyle = 'rgba(110,74,36,0.62)';
    ctx.font = '11px "KaiTi", "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText(tipText(), cssW / 2, cssH - 8);
  }

  function step(time) {
    if (!running || destroyed) return;
    draw(time || now());
    frameId = frame(step);
  }

  function start() {
    if (running || destroyed) return;
    running = true;
    frameId = frame(step);
  }

  function stop() {
    running = false;
    if (frameId != null) cancel(frameId);
    frameId = null;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stop();
    rig?.destroy();
    rig = null;
    scope.destroy();
    placed = [];
  }

  return {
    library,
    get placed() { return placed; },
    get zoom() { return zoom; },
    get zoomPercent() { return Math.round(zoom * 100); },
    get ready() { return ready; },
    get handlesVisible() { return handlesVisible; },
    get selectedId() { return selectedId; },
    get rig() { return rig; },
    get running() { return running; },
    resize, zoomBy, mountCharacter, addScene, selectScene, deselect, removeScene, sceneScale, flipScene,
    pointerDown, pointerMove, pointerUp, start, stop, draw, destroy,
  };
}