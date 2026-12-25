/**
 * 实现功能：小程序端 headless 皮影关节装配（Canvas 2D，无 DOM）
 * 职责：复刻 Web 端 rig-engine.js 的关节矩阵/姿态计算，图片用 canvas.createImage() 加载并全局缓存；
 *       供 fighter.js 在 Canvas 2D 上直接绘制（不创建任何 DOM 节点）。
 */
import { loadCanvasImage } from './loader.js';

const T = (x, y) => [1, 0, 0, 1, x, y];
const R = (deg) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, 0, 0];
};
function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

const defaultResolveSrc = (baseUrl) => (key, def) => {
  let src = String(def?.src ?? '').split('?')[0];
  if (!src) return '';
  if (/^(data:|blob:|https?:|\/\/)/i.test(src) || src.startsWith('/')) return src;
  return `${baseUrl || ''}${src}`;
};

export function createRig(manifest, options = {}) {
  const canvas = options.canvas;
  const stageW = manifest.stage?.width || 900;
  const stageH = manifest.stage?.height || 860;
  const resolveSrc = options.resolveSrc || defaultResolveSrc(options.baseUrl);

  const nodes = manifest.nodes.map((n) => ({
    ...n,
    pivot: [...n.pivot],
    attach: [...n.attach],
    tip: [...(n.tip || n.pivot)],
  }));
  // 拓扑排序：父先于子（与 Web 端一致）
  {
    const placed = new Set();
    const sorted = [];
    let pending = nodes.slice();
    while (pending.length) {
      const ready = pending.filter((n) => n.parent === null || placed.has(n.parent));
      if (!ready.length) break;
      for (const n of ready) {
        placed.add(n.id);
        sorted.push(n);
      }
      pending = pending.filter((n) => !placed.has(n.id));
    }
    nodes.length = 0;
    nodes.push(...sorted, ...pending);
  }
  const byId = {};
  nodes.forEach((n) => { byId[n.id] = n; });
  const root = nodes.find((n) => n.parent === null) || nodes[0];
  const REST = {};
  nodes.forEach((n) => { REST[n.id] = n.angle; });
  const poses = manifest.poses || { rest: { label: '默认', angles: {} } };
  const idleCfg = manifest.idle || {};

  const imgs = {};
  const hidden = {};
  const W = {};
  let stagePos = options.stagePos ? [...options.stagePos] : [...root.attach];
  let scale = options.scale || 1;
  let idleOn = false;
  let t0 = Date.now();

  const pending = [];
  [...nodes].sort((a, b) => a.z - b.z).forEach((n) => {
    const def = manifest.parts?.[n.part];
    if (!def) return;
    const src = resolveSrc(n.part, def);
    if (!src) return;
    const w = def.size?.[0] || 0;
    const h = def.size?.[1] || 0;
    pending.push(loadCanvasImage(canvas, src, w, h).then((img) => { imgs[n.id] = img; }));
  });

  function effAngle(n, now) {
    let a = n.angle;
    if (idleOn && idleCfg[n.id]) {
      const [amp, sp, ph] = idleCfg[n.id];
      a += amp * Math.sin(((now - t0) / 1000) * sp + ph);
    }
    return a;
  }

  function compute(now) {
    nodes.forEach((n) => {
      const ang = effAngle(n, now);
      if (n.parent === null) {
        W[n.id] = mul(
          [scale, 0, 0, scale, 0, 0],
          mul(T(stagePos[0], stagePos[1]), mul(R(ang), T(-n.pivot[0], -n.pivot[1]))),
        );
      } else {
        const local = mul(T(n.attach[0], n.attach[1]), mul(R(ang), T(-n.pivot[0], -n.pivot[1])));
        W[n.id] = mul(W[n.parent], local);
      }
    });
  }

  function refresh() {
    compute(Date.now());
  }

  function setPose(key) {
    const p = poses[key];
    if (!p) return;
    const angles = p.angles || {};
    nodes.forEach((n) => {
      const v = n.id in angles ? angles[n.id] : REST[n.id];
      if (v === null) {
        hidden[n.id] = true;
      } else {
        hidden[n.id] = false;
        n.angle = v;
      }
    });
    refresh();
    if (options.onPose) options.onPose(key);
  }

  function setAngles(angles, { apply: applyNow = true } = {}) {
    if (!angles) return;
    for (const [id, value] of Object.entries(angles)) {
      const n = byId[id];
      if (!n || value === null || value === undefined || Number.isNaN(Number(value))) continue;
      n.angle = Number(value);
    }
    if (applyNow && !idleOn) refresh();
  }

  function setNodeAngle(id, value) {
    const n = byId[id];
    if (!n) return;
    n.angle = Number(value);
    if (!idleOn) refresh();
  }

  function reset() {
    stagePos = [...root.attach];
    setPose('rest');
  }

  function setIdle(on) {
    idleOn = on === undefined ? !idleOn : !!on;
    if (idleOn) t0 = Date.now();
    refresh();
  }

  function setScale(s) {
    scale = Number(s) || scale;
    refresh();
  }

  function setStagePos(pos) {
    if (Array.isArray(pos)) stagePos = [...pos];
    refresh();
  }

  function exportAngles() {
    const o = {};
    for (const n of nodes) o[n.id] = n.angle;
    return o;
  }

  function ready() {
    return Promise.all(pending).then(() => true);
  }

  function destroy() {
    // 图片对象由全局缓存共享，不在此释放
  }

  setPose(options.pose || 'rest');

  return {
    manifest,
    nodes,
    byId,
    W,
    imgs,
    hidden,
    poses: Object.keys(poses).map((k) => ({ key: k, label: poses[k].label || k })),
    setPose,
    setAngles,
    setNodeAngle,
    refresh,
    reset,
    setIdle,
    setScale,
    setStagePos,
    exportAngles,
    ready,
    destroy,
    stageEl: { getBoundingClientRect: () => ({ width: stageW * scale, height: stageH * scale }) },
    get scale() {
      return scale;
    },
    get idle() {
      return idleOn;
    },
    get rootNode() {
      return root;
    },
  };
}
