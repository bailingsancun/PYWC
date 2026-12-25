/**
 * 实现功能：主角动作播放器（横版动作小游戏的动画核心）
 * 职责：把 moveset 的关键帧按时间采样成关节角度（相邻帧用 smoothstep 插值），
 *       写入 rig（rig.setAngles）。同时提供判定窗口 / 无敌 / 霸体 / 取消窗口 / 位移等状态查询。
 * 说明：
 *   - rig 的 idle 必须关闭（setIdle(false)），否则 rig 自身的呼吸摆动会覆盖本播放器的角度；
 *   - 本模块只做动画与数据，不含物理/受击/镜头，游戏循环另行接入；
 *   - 蓄力重击（charge + release）在构造时被规范化成一条「蓄力 N 秒 + 释放」的预览时间轴。
 */
import { clamp, ease } from './score.js';

/** 把「蓄力 + 释放」型动作规范成普通的 keyframes 时间轴（蓄力段固定为 previewCharge） */
function normalizeMove(move) {
  if (!move || !move.charge || !move.release) return move;
  const hold = Number(move.previewCharge ?? move.charge.fullAt ?? 1.0);
  const release = move.release;
  return {
    ...move,
    duration: hold + release.duration,
    loop: false,
    keyframes: [
      { t: 0, pose: move.charge.pose },
      { t: hold, pose: move.charge.pose },
      // release 自带的 t=0 帧（蓄力姿态）与上面的 hold 帧重复，跳过避免时间不递增
      ...(release.keyframes || []).filter((k) => k.t > 0).map((k) => ({ t: hold + k.t, pose: k.pose })),
    ],
    hitboxes: (release.hitboxes || []).map((h) => ({ ...h, start: hold + h.start, end: hold + h.end })),
    cancel: release.cancel
      ? { ...release.cancel, start: hold + release.cancel.start, end: hold + release.cancel.end }
      : null,
    rootMotion: [
      ...(move.charge.rootMotion || []),
      ...(release.rootMotion || []).map((r) => ({ ...r, t: hold + r.t })),
    ],
    invuln: release.invuln || null,
    armor: release.armor || null,
    chargeHold: hold,
    chargeRange: move.charge,
  };
}

const inRange = (range, t) => Array.isArray(range) && t >= range[0] && t <= range[1];

/** 矩阵分量插值（平移线性、旋转走最短角、缩放线性）；矩阵为 [a,b,c,d,e,f]（旋转+等比缩放+平移） */
function blendMatrix(a, b, k) {
  const sa = Math.hypot(a[0], a[1]) || 1;
  const sb = Math.hypot(b[0], b[1]) || 1;
  const ra = Math.atan2(a[1], a[0]);
  const rb = Math.atan2(b[1], b[0]);
  let dr = rb - ra;
  while (dr > Math.PI) dr -= Math.PI * 2;
  while (dr < -Math.PI) dr += Math.PI * 2;
  const r = ra + dr * k;
  const s = sa + (sb - sa) * k;
  const c = Math.cos(r) * s;
  const sn = Math.sin(r) * s;
  return [c, sn, -sn, c, a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k];
}

/** 关于垂直中线镜像（x → W - x）：把面向翻转时固定的世界矩阵换算到翻转后的内部坐标 */
function mirrorX(m, width) {
  return [-m[0], m[1], -m[2], m[3], width - m[4], m[5]];
}

export class MoveAnimator {
  /**
   * @param {object} rig createRig 返回的实例
   * @param {{ poses: object, moveset: object }} options
   */
  constructor(rig, { poses, moveset }) {
    this.rig = rig;
    this.poses = poses || {};
    this.moveset = moveset || {};
    this.nodeIds = rig.manifest.nodes.map((node) => node.id);
    /** manifest 里节点的原始角度就是 rest（rig.nodes 会被 setAngles 改写，不能当 rest） */
    this.rest = {};
    for (const node of rig.manifest.nodes) this.rest[node.id] = Number(node.angle) || 0;

    this.move = null;
    this.time = 0;
    /** 非循环动作用：true = 播完自动重播（预览页的「循环」开关） */
    this.repeat = false;
    /** 当前朝向（+1 = 游戏前进方向 / 右；-1 = 转身向左），由 moveset 的 flips 时间点切换 */
    this.facing = 1;
    /** 剑脱离手时固定下来的世界矩阵（rig 内部坐标） */
    this._detachCache = null;
    /** 当前帧的武器脱离覆盖矩阵 { node, matrix }（游戏本体绘制时读取；无则 null） */
    this._detachOverride = null;
  }

  /** 切换动作（时间归零并立即刷新姿态） */
  load(id) {
    const raw = this.moveset[id] || null;
    this.move = raw ? normalizeMove(raw) : null;
    this.time = 0;
    this.facing = 1;
    this._detachCache = null;
    this._detachOverride = null;
    this.apply();
    return this.move;
  }

  get duration() {
    return this.move?.duration || 0;
  }

  get looping() {
    return Boolean(this.move?.loop || this.repeat);
  }

  /** 推进时间；循环动作取模，非循环动作播完停在末帧（repeat 时回到开头） */
  advance(dt) {
    if (!this.move) return;
    const duration = Math.max(1e-6, this.move.duration);
    let next = this.time + Math.max(0, dt);
    if (this.looping) {
      next %= duration;
      if (next < 0) next += duration;
    } else if (next >= duration) {
      next = duration;
    }
    this.time = next;
    this.apply();
  }

  seek(t) {
    if (!this.move) return;
    const duration = Math.max(0, this.move.duration);
    this.time = Math.min(duration, Math.max(0, Number(t) || 0));
    this.apply();
  }

  restart() {
    this.time = 0;
    this.apply();
  }

  /** 采样当前时间对应的姿态（角度表 + 所处关键帧段） */
  sample(t = this.time) {
    const move = this.move;
    const frames = move?.keyframes || [];
    if (!frames.length) return { angles: {}, from: '', to: '', blend: 0, index: 0 };
    if (frames.length === 1) {
      const pose = frames[0].pose;
      return { angles: this._resolvePose(pose, pose, 0), from: pose, to: pose, blend: 0, index: 0 };
    }

    let index = 0;
    if (t >= frames[frames.length - 1].t) {
      index = frames.length - 2;
    } else if (t > frames[0].t) {
      index = frames.findIndex((frame, i) => i < frames.length - 1 && t >= frame.t && t < frames[i + 1].t);
      if (index < 0) index = frames.length - 2;
    }
    const a = frames[index];
    const b = frames[index + 1];
    const span = Math.max(1e-6, b.t - a.t);
    const blend = ease(clamp((t - a.t) / span));
    return {
      angles: this._resolvePose(a.pose, b.pose, blend),
      from: a.pose,
      to: b.pose,
      blend,
      index,
    };
  }

  /** 两个姿态按 blend 混合；未在这两个姿态里出现的节点回落 rest */
  _resolvePose(fromPose, toPose, blend) {
    const a = this.poses[fromPose] || {};
    const b = this.poses[toPose] || {};
    const angles = {};
    for (const id of this.nodeIds) {
      const va = Number.isFinite(a[id]) ? a[id] : this.rest[id] ?? 0;
      const vb = Number.isFinite(b[id]) ? b[id] : this.rest[id] ?? 0;
      angles[id] = va + (vb - va) * blend;
    }
    return angles;
  }

  apply() {
    if (!this.move) return;
    const sampled = this.sample(this.time);
    this.rig.setAngles(sampled.angles);
    this._applyFacing();
    this._applyDetach();
  }

  /** 按 moveset 的 flips 时间点切换朝向 */
  _applyFacing() {
    const flips = this.move?.flips || [];
    let facing = 1;
    for (const t of flips) {
      if (this.time >= t) facing = -facing;
    }
    this.facing = facing;
  }

  /** 剑脱离手：在 detach 区间内固定在世界坐标（留在敌人体内），拔出时插值回手 */
  _applyDetach() {
    this._detachOverride = null;
    const d = this.move?.detach;
    if (!d) return;
    const nodeId = d.node || 'sword';
    const img = this.rig.imgs?.[nodeId];
    if (!img) return;
    const fixed = this._detachMatrix();
    if (!fixed) return;
    const t = this.time;
    let m = null;
    if (t >= d.at && t < d.until) {
      m = fixed;
    } else if (t >= d.until && t < d.until + (d.fade || 0)) {
      const hand = this.rig.W?.[nodeId];
      if (hand) m = blendMatrix(fixed, hand, ease((t - d.until) / Math.max(1e-6, d.fade || 0)));
    }
    if (!m) return;
    if (this.facing < 0) {
      // 以角色中轴线镜像（而非舞台中线）：预览里转身时整幅 figure 以中轴补偿平移，
      // 剑的固定位置绕同一根轴镜像才能在屏幕上原地不动。
      const axis = this._axisX();
      m = mirrorX(m, axis * 2);
    }
    this._detachOverride = { node: nodeId, matrix: m };
    if (img && img.style) img.style.transform = `matrix(${m[0]},${m[1]},${m[2]},${m[3]},${m[4]},${m[5]})`;
  }

  /** 角色中轴在舞台内的 x（根节点 pivot 的世界位置，rig 内部像素） */
  _axisX() {
    const root = this.rig.rootNode || this.rig.nodes?.find((n) => n.parent === null);
    const m = root ? this.rig.W?.[root.id] : null;
    if (!root || !m) {
      const width = this.rig.stageEl ? this.rig.stageEl.getBoundingClientRect().width : 0;
      return width / 2;
    }
    return m[0] * root.pivot[0] + m[2] * root.pivot[1] + m[4];
  }

  /** 记录剑在 detach.at 时刻的世界矩阵（rig 内部坐标），按动作+缩放缓存 */
  _detachMatrix() {
    const d = this.move?.detach;
    if (!d) return null;
    const nodeId = d.node || 'sword';
    const key = `${this.move.id}:${d.at}:${this.rig.scale}`;
    if (this._detachCache && this._detachCache.key === key) return this._detachCache.m;
    const saved = {};
    for (const n of this.rig.nodes) saved[n.id] = n.angle;
    const sampled = this.sample(d.at);
    this.rig.setAngles(sampled.angles);
    const raw = this.rig.W?.[nodeId];
    const m = raw ? [...raw] : null;
    this.rig.setAngles(saved);
    this._detachCache = { key, m };
    return m;
  }

  /** 当前时间下激活的判定框 */
  activeHitboxes(t = this.time) {
    return (this.move?.hitboxes || []).filter((hit) => t >= hit.start && t <= hit.end);
  }

  /**
   * 按 rootMotion 关键帧插值得到的建议位移。
   * x：水平（+ 为前进方向）；y：垂直（屏幕坐标，+ 向下 / - 向上）。
   */
  rootMotionAt(t = this.time) {
    const rows = this.move?.rootMotion || [];
    if (!rows.length) return { x: 0, y: 0 };
    const read = (row) => ({ x: row.x ?? 0, y: row.y ?? 0 });
    if (t <= rows[0].t) return read(rows[0]);
    for (let i = 0; i < rows.length - 1; i += 1) {
      const a = rows[i];
      const b = rows[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
        return {
          x: (a.x ?? 0) + ((b.x ?? 0) - (a.x ?? 0)) * k,
          y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * k,
        };
      }
    }
    return read(rows[rows.length - 1]);
  }

  /** 给界面用的完整状态快照 */
  getState() {
    const move = this.move;
    if (!move) {
      return {
        id: '', name: '', type: '', time: 0, duration: 0, repeat: this.repeat,
        poseLabel: '', hitboxes: [], invuln: false, armor: false, cancel: false,
        rootX: 0, rootY: 0, charging: false, chargeFull: false, facing: 1,
      };
    }
    const t = this.time;
    const sampled = this.sample(t);
    const hitboxes = this.activeHitboxes(t);
    const motion = this.rootMotionAt(t);
    const charging = Boolean(move.chargeHold && t <= move.chargeHold);
    return {
      id: move.id,
      name: move.name,
      type: move.type,
      time: t,
      duration: move.duration,
      repeat: this.repeat,
      from: sampled.from,
      to: sampled.to,
      blend: sampled.blend,
      poseLabel: sampled.from === sampled.to ? sampled.from : `${sampled.from} → ${sampled.to}`,
      hitboxes,
      invuln: inRange(move.invuln, t),
      armor: inRange(move.armor, t),
      cancel: Boolean(move.cancel && t >= move.cancel.start && t <= move.cancel.end),
      rootX: motion.x,
      rootY: motion.y,
      facing: this.facing,
      charging,
      chargeFull: Boolean(move.chargeRange && charging && t >= (move.chargeRange.fullAt ?? move.chargeHold)),
      note: move.note || '',
    };
  }
}
