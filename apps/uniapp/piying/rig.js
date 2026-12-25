/** 纯矩阵皮影骨骼：沿用 Web rig-engine 的 T/R/mul、父子装配及 null 隐藏语义。 */
export const T = (x, y) => [1, 0, 0, 1, x, y];
export const R = (deg) => {
  const r = deg * Math.PI / 180;
  const c = Math.cos(r), s = Math.sin(r);
  return [c, s, -s, c, 0, 0];
};
export function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
export const point = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const pair = value => Array.isArray(value) && value.length >= 2 && value.slice(0, 2).every(Number.isFinite);

export function createRig(manifest, options = {}) {
  if (!Array.isArray(manifest?.nodes) || !manifest.nodes.length) throw new Error('角色缺少骨骼节点');
  const byId = Object.create(null), W = Object.create(null), hidden = Object.create(null);
  let pending = manifest.nodes.map(node => {
    if (!node.id || byId[node.id]) throw new Error(`骨骼 ID 无效或重复：${node.id}`);
    if (!pair(node.pivot) || !pair(node.attach) || (node.tip && !pair(node.tip)) || !Number.isFinite(node.angle)) {
      throw new Error(`骨骼几何无效：${node.id}`);
    }
    const copy = { ...node, pivot: [...node.pivot], attach: [...node.attach], tip: [...(node.tip || node.pivot)] };
    byId[copy.id] = copy;
    return copy;
  });
  const nodes = [], placed = new Set();
  while (pending.length) {
    const ready = pending.filter(node => node.parent === null || placed.has(node.parent));
    if (!ready.length) throw new Error(`骨骼缺少父节点或存在环：${pending.map(node => node.id).join(', ')}`);
    for (const node of ready) { nodes.push(node); placed.add(node.id); }
    pending = pending.filter(node => !placed.has(node.id));
  }
  const root = nodes.find(node => node.parent === null);
  const rest = Object.fromEntries(nodes.map(node => [node.id, node.angle]));
  let stagePos = pair(options.stagePos) ? [...options.stagePos] : [...root.attach];
  let scale = options.scale ?? 1;
  let destroyed = false;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('骨骼缩放必须为正数');

  function refresh() {
    if (destroyed) return;
    for (const node of nodes) {
      const pivot = T(-node.pivot[0], -node.pivot[1]);
      if (node.parent === null) {
        W[node.id] = mul([scale, 0, 0, scale, 0, 0], mul(T(...stagePos), mul(R(node.angle), pivot)));
      } else {
        W[node.id] = mul(W[node.parent], mul(T(...node.attach), mul(R(node.angle), pivot)));
      }
    }
  }

  function setPose(key) {
    if (destroyed) return;
    const pose = manifest.poses?.[key];
    if (!pose) return;
    const angles = pose.angles || {};
    for (const node of nodes) {
      const value = Object.prototype.hasOwnProperty.call(angles, node.id) ? angles[node.id] : rest[node.id];
      hidden[node.id] = value === null;
      // 隐藏只作用于该部件，保留角度和子节点矩阵，与原引擎一致。
      if (value !== null) {
        if (!Number.isFinite(value)) throw new Error(`姿态角度无效：${key}/${node.id}`);
        node.angle = value;
      }
    }
    refresh();
  }

  function setAngles(angles, { apply = true } = {}) {
    if (destroyed || !angles) return;
    for (const [id, value] of Object.entries(angles)) {
      if (byId[id] && value != null && Number.isFinite(Number(value))) byId[id].angle = Number(value);
    }
    if (apply) refresh();
  }

  function setScale(value) {
    if (!Number.isFinite(value) || value <= 0) throw new Error('骨骼缩放必须为正数');
    scale = value;
    refresh();
    return scale;
  }

  function setStagePos(value) {
    if (pair(value)) { stagePos = [...value]; refresh(); }
    return [...stagePos];
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const store of [byId, W, hidden]) for (const id of Object.keys(store)) delete store[id];
    nodes.length = 0;
  }

  refresh();
  setPose(options.pose || 'rest');
  return {
    manifest, nodes, byId, W, hidden, setPose, setAngles, refresh, setScale, setStagePos, destroy,
    setNodeAngle: (id, value) => setAngles({ [id]: value }),
    reset: () => { stagePos = [...root.attach]; setPose('rest'); },
    get rootNode() { return root; },
    get scale() { return scale; },
    get stagePos() { return [...stagePos]; },
  };
}
