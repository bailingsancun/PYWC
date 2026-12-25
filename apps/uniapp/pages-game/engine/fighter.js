/**
 * 实现功能：横版动作游戏「影偶角色」封装（小程序 Canvas 2D 版）
 * 职责：把小程序端 headless rig（rig.js）与动作播放器（MoveAnimator）组合成可绘制实体；
 *       无 DOM 节点，所有绘制直接落到游戏 canvas 的 2D 上下文中。
 */
import { createRig } from './rig.js';
import { MoveAnimator } from './animator.js';
import { PPU } from './config.js';

const applyPoint = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** 残影贴图使用的离屏画布（基础库不支持时返回 null，残影自动跳过） */
const makeGhostCanvas = (size) => {
  try {
    if (typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function') {
      const node = wx.createOffscreenCanvas({ type: '2d', width: size, height: size });
      if (node && typeof node.getContext === 'function') return node;
    }
  } catch (error) { /* ignore */ }
  return null;
};

export class Fighter {
  constructor({ kind, manifest, baseUrl, resolveSrc, poses, moveset, canvas, heightUnits = 200 }) {
    this.kind = kind;
    this.facing = 1;
    this.x = 0;
    this.y = 0;
    this.canvas = canvas;
    this.rig = createRig(manifest, { baseUrl: baseUrl || '', resolveSrc, canvas, scale: 1 });
    this.rig.setIdle(false);
    this.animator = new MoveAnimator(this.rig, { poses, moveset });
    this.animator.repeat = false;

    // 稳定绘制顺序（按 z 升序）
    this.sortedNodes = [...this.rig.nodes].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
    this.measure(heightUnits);
  }

  /** 读取 rest 姿态的几何基准：转身中轴 x、脚底 y、头顶 y、统一缩放（与 Web 端一致） */
  measure(heightUnits = 200) {
    const rig = this.rig;
    rig.setPose('rest');
    const root = rig.rootNode;
    const rm = rig.W[root.id];
    this.axisX = rm[0] * root.pivot[0] + rm[2] * root.pivot[1] + rm[4];

    const tipY = (id) => {
      const node = rig.byId[id];
      const m = rig.W[id];
      if (!node || !m) return null;
      return applyPoint(m, node.tip[0], node.tip[1])[1];
    };
    let footY = null;
    for (const id of ['shinN', 'shinF', 'legN', 'legF']) {
      const y = tipY(id);
      if (y != null) footY = footY == null ? y : Math.max(footY, y);
    }
    if (footY == null) {
      let maxY = -Infinity;
      for (const node of rig.nodes) {
        const m = rig.W[node.id];
        if (!m) continue;
        maxY = Math.max(maxY, applyPoint(m, node.tip[0], node.tip[1])[1]);
      }
      footY = maxY;
    }
    let headTopY = null;
    for (const id of ['head', 'hair', 'helmet', 'hat']) {
      const y = tipY(id);
      if (y != null) headTopY = headTopY == null ? y : Math.min(headTopY, y);
    }
    if (headTopY == null) {
      let minY = Infinity;
      for (const node of rig.nodes) {
        const m = rig.W[node.id];
        if (!m) continue;
        minY = Math.min(minY, applyPoint(m, node.tip[0], node.tip[1])[1]);
      }
      headTopY = minY;
    }
    this.footY = footY;
    this.headTopY = headTopY;
    this.localHeight = Math.max(1, footY - headTopY);
    this.scale = (heightUnits * PPU) / this.localHeight;
  }

  async ready() {
    await this.rig.ready();
  }

  get action() {
    return this.animator.move?.id || '';
  }

  get effectiveFacing() {
    return this.facing * (this.animator.facing || 1);
  }

  play(moveId) {
    this.animator.load(moveId);
  }

  advance(dt) {
    this.animator.advance(dt);
  }

  seek(t) {
    this.animator.seek(t);
  }

  apply() {
    this.animator.apply();
  }

  localPixelToWorld(px, py) {
    const eff = this.effectiveFacing;
    const dxPx = -eff * (px - this.axisX) * this.scale;
    const dyPx = (py - this.footY) * this.scale;
    return { x: this.x + dxPx / PPU, y: this.y - dyPx / PPU };
  }

  nodePointWorld(nodeId, localX, localY) {
    const rig = this.rig;
    const node = rig.byId[nodeId];
    if (!node) return null;
    const override = this.animator._detachOverride;
    const m = override && override.node === nodeId ? override.matrix : rig.W[nodeId];
    if (!m) return null;
    const lx = localX ?? node.tip[0];
    const ly = localY ?? node.tip[1];
    const [px, py] = applyPoint(m, lx, ly);
    return this.localPixelToWorld(px, py);
  }

  /** 把当前姿势画到目标 ctx（要求 ctx 已平移到脚底基线；按当前 facing 绘制） */
  paintInto(g, facingOverride = null) {
    const rig = this.rig;
    const animator = this.animator;
    const eff = (facingOverride ?? this.facing) * (animator.facing || 1);
    const override = animator._detachOverride;
    g.save();
    g.scale(-eff * this.scale, this.scale);
    g.translate(-this.axisX, -this.footY);
    for (const node of this.sortedNodes) {
      const img = rig.imgs[node.id];
      if (!img || rig.hidden?.[node.id]) continue;
      const part = rig.manifest.parts[node.part];
      const w = part?.size?.[0] ?? img.naturalWidth ?? img.width ?? img.__w;
      const h = part?.size?.[1] ?? img.naturalHeight ?? img.height ?? img.__h;
      if (!w || !h) continue;
      const m = override && override.node === node.id ? override.matrix : rig.W[node.id];
      if (!m) continue;
      g.save();
      g.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      g.drawImage(img, 0, 0, w, h);
      g.restore();
    }
    g.restore();
  }

  /** 在世界画布上绘制（sx/sy 为脚底基线的屏幕坐标） */
  draw(ctx, sx, sy, alpha = 1, facingOverride = null) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(sx, sy);
    this.paintInto(ctx, facingOverride);
    ctx.restore();
  }

  /** 截取当前姿势的残影贴图（含冷色调），返回 { canvas, anchorX, anchorY }；不支持离屏画布时返回 null */
  captureGhostSprite(facingOverride = null) {
    const size = 560;
    const anchorX = 280;
    const anchorY = 500;
    const canvas = makeGhostCanvas(size);
    if (!canvas) return null;
    const g = canvas.getContext('2d');
    g.translate(anchorX, anchorY);
    this.paintInto(g, facingOverride);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(138, 208, 255, 0.66)';
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    g.fillRect(0, 0, size, size);
    return { canvas, anchorX, anchorY };
  }

  destroy() {
    try {
      this.rig.destroy();
    } catch (error) {
      /* ignore */
    }
  }
}

export async function createFighter(options) {
  const fighter = new Fighter(options);
  await fighter.ready();
  return fighter;
}
