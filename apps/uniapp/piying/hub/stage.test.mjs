import test from 'node:test';
import assert from 'node:assert/strict';
import { createHubStage, SCENE_LABELS } from './stage.js';
import { point } from '../rig.js';

const manifest = {
  stage: { width: 900, height: 860, fit: { marginX: 44, marginY: 130, min: 0.3, max: 1 } },
  parts: {
    body: { src: 'assets/body.png', size: [100, 200] },
    arm: { src: 'assets/arm.png', size: [40, 120] },
  },
  nodes: [
    { id: 'root', part: 'body', parent: null, pivot: [50, 100], attach: [450, 430], tip: [50, 10], z: 1, angle: 0 },
    { id: 'child', part: 'arm', parent: 'root', pivot: [20, 10], attach: [50, 100], tip: [20, 110], z: 2, angle: 0 },
  ],
  poses: { rest: { angles: {} } },
};
const record = { id: 'test', title: '测试', baseUrl: 'http://localhost:8090/images/piying/characters/test/', manifest };

const sceneryIndex = JSON.stringify({
  pieces: [
    { name: 'pine', file: 'assets/pine.png', size: [100, 100], role: '松树 · 中景' },
    { name: 'arrow', file: 'assets/arrow.png', size: [300, 40], role: '流矢 · 飞行' },
  ],
});

globalThis.uni = {
  request(options) {
    queueMicrotask(() => {
      if (options.url.includes('scenery/index.json')) options.success({ statusCode: 200, data: sceneryIndex });
      else options.success({ statusCode: 404, data: '{}' });
    });
    return { abort() {} };
  },
};

function fakeCanvas() {
  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '',
    shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
    setTransform() {}, clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() {}, save() {}, restore() {}, translate() {}, scale() {}, strokeRect() {},
    setLineDash() {}, arc() {}, rect() {}, fill() {}, fillText() {}, drawImage() {},
    createRadialGradient() { return gradient; },
  };
  return {
    width: 0, height: 0,
    getContext: () => ctx,
    createImage() {
      return {
        width: 0, height: 0, _src: '',
        set src(value) {
          this._src = value;
          queueMicrotask(() => { this.width = 8; this.height = 8; this.onload?.(); });
        },
        get src() { return this._src; },
      };
    },
  };
}

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

async function makeStage(options = {}) {
  const states = [];
  const stage = await createHubStage(fakeCanvas(), { onState: s => states.push(s), ...options });
  await stage.mountCharacter(record);
  stage.resize(1000, 800, 1);
  return { stage, states };
}

function offsetOf(stage) {
  const scale = stage.rig.scale;
  return [(1000 - 900 * scale) / 2, 800 - (860 + 96) * scale];
}
const worldPoint = (stage, id, x, y) => {
  const [ox, oy] = offsetOf(stage);
  const [px, py] = point(stage.rig.W[id], x, y);
  return [px + ox, py + oy];
};

test('library maps labels and aspects from the scenery index', async () => {
  const { stage } = await makeStage();
  assert.equal(stage.library.length, 2);
  assert.equal(stage.library[0].label, SCENE_LABELS.pine);
  assert.equal(stage.library[1].aspect, 7.5);
  assert.ok(stage.library[0].src.includes('scenery/assets/pine.png'));
  assert.equal(stage.ready, true);
  stage.destroy();
});

test('fit follows manifest margins and zoom clamps to 0.55–1.9', async () => {
  const { stage, states } = await makeStage();
  const fit = Math.min((1000 - 44) / 900, (800 - 130) / 956);
  near(stage.rig.scale, fit);
  stage.zoomBy(0.1);
  near(stage.rig.scale, fit * 1.1);
  assert.equal(stage.zoomPercent, 110);
  for (let i = 0; i < 12; i++) stage.zoomBy(0.1);
  assert.equal(stage.zoom, 1.9);
  for (let i = 0; i < 30; i++) stage.zoomBy(-0.1);
  assert.equal(stage.zoom, 0.55);
  assert.equal(states.at(-1).zoomPercent, 55);
  stage.destroy();
});

test('centerRig puts the part bbox horizontal center at stage middle', async () => {
  const { stage } = await makeStage();
  const scale = stage.rig.scale;
  const [ox] = offsetOf(stage);
  let min = Infinity, max = -Infinity;
  for (const node of stage.rig.nodes) {
    const size = manifest.parts[node.part].size;
    for (const [x, y] of [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]]) {
      const px = point(stage.rig.W[node.id], x, y)[0] + ox;
      min = Math.min(min, px); max = Math.max(max, px);
    }
  }
  near((min + max) / 2, 500, 1);
  assert.ok(scale > 0);
  stage.destroy();
});

test('tapping a part shows handles, blank tap hides them', async () => {
  const { stage } = await makeStage();
  assert.equal(stage.handlesVisible, false);
  const [cx, cy] = worldPoint(stage, 'root', 50, 100);
  stage.pointerDown(cx, cy);
  stage.pointerUp();
  assert.equal(stage.handlesVisible, true);
  stage.pointerDown(4, 4);
  stage.pointerUp();
  assert.equal(stage.handlesVisible, false);
  stage.destroy();
});

test('joint handle drag rotates about the world pivot', async () => {
  const { stage } = await makeStage();
  const [cx, cy] = worldPoint(stage, 'root', 50, 100);
  stage.pointerDown(cx, cy);
  stage.pointerUp();
  const [hx, hy] = worldPoint(stage, 'child', 20, 110);
  const [ox, oy] = offsetOf(stage);
  const O = point(stage.rig.W.child, 20, 10);
  O[0] += ox; O[1] += oy;
  stage.pointerDown(hx, hy);
  const dx = hx - O[0], dy = hy - O[1];
  stage.pointerMove(O[0] - dy, O[1] + dx);
  stage.pointerUp();
  stage.draw(0);
  near(stage.rig.byId.child.angle, 90, 1e-6);
  near(stage.rig.byId.root.angle, 0, 1e-6);
  stage.destroy();
});

test('root handle drag moves stagePos by pointer delta over scale', async () => {
  const { stage } = await makeStage();
  const [cx, cy] = worldPoint(stage, 'root', 50, 100);
  stage.pointerDown(cx, cy);
  stage.pointerUp();
  const [hx, hy] = worldPoint(stage, 'root', 50, 10);
  const before = stage.rig.stagePos;
  stage.pointerDown(hx, hy);
  stage.pointerMove(hx + 30, hy + 20);
  stage.pointerUp();
  near(stage.rig.stagePos[0], before[0] + 30 / stage.rig.scale);
  near(stage.rig.stagePos[1], before[1] + 20 / stage.rig.scale);
  stage.destroy();
});

test('scenery add staggers sizes, layers below last picked, and supports scale/flip/remove', async () => {
  const { stage } = await makeStage();
  const pine = stage.addScene(stage.library[0]);
  assert.equal(stage.placed.length, 1);
  assert.equal(stage.selectedId, pine.id);
  assert.ok(pine.width >= 20 && pine.width <= 24);
  assert.ok(pine.x >= 25 && pine.x <= 31);
  stage.selectScene(pine.id);
  const arrow = stage.addScene(stage.library[1]);
  assert.ok(arrow.width >= 30 && arrow.width <= 34);
  assert.equal(stage.placed[0].id, arrow.id, 'new piece splices below last picked');
  stage.selectScene(arrow.id);
  assert.equal(stage.placed.at(-1).id, arrow.id, 'picked piece brought to front');
  const width = arrow.width;
  stage.sceneScale(0.15);
  near(arrow.width, width * 1.15);
  for (let i = 0; i < 20; i++) stage.sceneScale(0.15);
  assert.equal(arrow.width, 80);
  for (let i = 0; i < 40; i++) stage.sceneScale(-0.15);
  assert.equal(arrow.width, 5);
  stage.flipScene();
  assert.equal(arrow.flip, true);
  stage.removeScene(arrow.id);
  assert.equal(stage.placed.length, 1);
  assert.equal(stage.selectedId, null);
  stage.destroy();
});

test('scenery drag moves in percent and clamps to the stage', async () => {
  const { stage } = await makeStage();
  const piece = stage.addScene(stage.library[0]);
  const x0 = piece.x, y0 = piece.y;
  const cx = x0 / 100 * 1000, cy = y0 / 100 * 800;
  stage.pointerDown(cx, cy);
  stage.pointerMove(cx + 100, cy + 80);
  near(piece.x, x0 + 10);
  near(piece.y, y0 + 10);
  stage.pointerMove(cx + 10000, cy + 10000);
  assert.equal(piece.x, 100);
  assert.equal(piece.y, 100);
  stage.pointerUp();
  stage.destroy();
});

test('blank tap deselects scenery and start/stop drive the frame loop', async () => {
  let queued = null, cancelled = 0;
  const { stage } = await makeStage({
    requestFrame: cb => { queued = cb; return 7; },
    cancelFrame: () => { cancelled += 1; },
  });
  const piece = stage.addScene(stage.library[0]);
  stage.pointerDown(4, 4);
  stage.pointerUp();
  assert.equal(stage.selectedId, null);
  assert.equal(stage.placed.length, 1);
  stage.start();
  assert.equal(stage.running, true);
  queued(123);
  assert.equal(stage.running, true);
  stage.stop();
  assert.equal(stage.running, false);
  assert.equal(cancelled, 1);
  stage.destroy();
  assert.equal(piece.flip, false);
});