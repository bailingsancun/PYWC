/** 离线验证：node piying/battle/verify-renderer.mjs [本地素材目录] [可选 Web src/piying 目录] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRig, T, R, mul, point } from '../rig.js';
import { piyingUrl, loadJson, loadImage, createResourceScope } from '../resources.js';
import { createRenderer, buildImpactCues } from './renderer.js';
import { sample, actors, combatPoses, resolvePose, blendPose, WIDTH, HEIGHT, DIALOGUE_END, CLOSEUP_START } from './score.js';

const near = (actual, expected, epsilon = 1e-9) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((n, index) => assert.ok(Math.abs(n - expected[index]) < epsilon, `${actual} != ${expected}`));
};
const fixture = {
  nodes: [
    { id: 'child', parent: 'root', pivot: [2, 3], attach: [7, 11], angle: 30 },
    { id: 'root', parent: null, pivot: [4, 5], attach: [100, 200], angle: 90 },
  ],
  poses: { rest: { angles: {} }, hide: { angles: { root: null, child: 70 } } },
};
const fixtureCopy = JSON.stringify(fixture);
const rig = createRig(fixture, { scale: 2 });
assert.deepEqual(rig.nodes.map(n => n.id), ['root', 'child']);
near(point(rig.W.root, 4, 5), [200, 400]);
near(point(rig.W.child, 2, 3), point(rig.W.root, 7, 11));
near(rig.W.child, mul(rig.W.root, mul(T(7, 11), mul(R(30), T(-2, -3)))));
const rootMatrix = [...rig.W.root];
rig.setPose('hide');
assert.equal(rig.hidden.root, true);
assert.equal(rig.hidden.child, false);
near(rig.W.root, rootMatrix);
rig.setPose('rest');
assert.equal(rig.hidden.root, false);
rig.setStagePos([50, 60]);
near(point(rig.W.root, 4, 5), [100, 120]);
assert.equal(JSON.stringify(fixture), fixtureCopy);
assert.throws(() => createRig({ nodes: fixture.nodes.map(n => ({ ...n, parent: 'missing' })) }), /父节点|环/);
rig.destroy(); rig.destroy();
assert.equal(Object.keys(rig.W).length, 0);
assert.deepEqual(buildImpactCues(() => null).map(cue => cue.time), [78]);

for (const url of ['http://localhost/a', 'https://example.test/a', 'data:image/png;base64,AA', 'blob:test', 'wxfile://tmp/a', '//example.test/a']) {
  assert.equal(piyingUrl(url), url);
}
assert.equal(piyingUrl('characters/general/'), piyingUrl('/images/piying/characters/general/'));

let requestAbortCount = 0;
globalThis.uni = { request(options) {
  queueMicrotask(() => options.success({ statusCode: 200, data: '{"ok":true}' }));
  return { abort() { requestAbortCount += 1; } };
} };
assert.deepEqual(await loadJson('/test'), { ok: true });
for (const response of [{ statusCode: 404, data: '{}' }, { statusCode: 200, data: '<html>' }, { statusCode: 200, data: 'null' }]) {
  uni.request = options => { queueMicrotask(() => options.success(response)); return { abort() {} }; };
  await assert.rejects(loadJson('/bad'));
}
uni.request = () => ({ abort() { requestAbortCount += 1; } });
await assert.rejects(loadJson('/timeout', { timeout: 5 }), /超时/);
const requestScope = createResourceScope();
const pendingRequest = loadJson('/cancel', { scope: requestScope });
requestScope.destroy();
await assert.rejects(pendingRequest, /取消/);
assert.equal(requestAbortCount, 2);

let testImage;
const imageCanvas = { createImage() {
  testImage = { width: 100, height: 200, _src: '', set src(value) { this._src = value; }, get src() { return this._src; } };
  return testImage;
} };
const imageScope = createResourceScope();
const pendingImage = loadImage(imageCanvas, '/image', { scope: imageScope });
testImage.onload();
assert.equal(await pendingImage, testImage);
assert.equal(testImage.onload, null);
imageScope.destroy();
assert.equal(testImage.src, '');
await assert.rejects(loadImage(imageCanvas, '/image-timeout', { timeout: 5 }), /超时/);
assert.equal(testImage.src, '');
const brokenImage = loadImage(imageCanvas, '/broken');
testImage.onerror();
await assert.rejects(brokenImage, /失败/);
assert.equal(testImage.src, '');
const cancelScope = createResourceScope();
const cancelledImage = loadImage(imageCanvas, '/cancel-image', { scope: cancelScope });
cancelScope.destroy();
await assert.rejects(cancelledImage, /取消/);
assert.equal(testImage.onload, null);

const assetRoot = path.resolve(process.argv[2] || fileURLToPath(new URL('../../../../storage/assets/legacy-import/images/piying/', import.meta.url)));
assert.ok(fs.existsSync(path.join(assetRoot, 'scenery/index.json')), `素材目录不存在：${assetRoot}；可传入任意本地素材目录，不需要 HTTP 服务`);
const localPath = url => {
  const stripped = String(url).replace(/^https?:\/\/[^/]+/, '');
  const piyingRelative = stripped.replace(/^\/(?:images\/)?piying\//, '');
  const imagesRelative = stripped.replace(/^\/images\//, '');
  const relative = piyingRelative !== stripped ? piyingRelative : imagesRelative;
  const root = piyingRelative !== stripped ? assetRoot : path.resolve(assetRoot, '..');
  assert.ok(!relative.includes('..') && !relative.includes('://'), `只允许读取本地素材：${relative}`);
  return path.join(root, relative);
};
const createdImages = [];
let imageFailure = '', imageStall = '';
class OfflineImage {
  constructor() { this._src = ''; this.intrinsicWidth = 0; this.intrinsicHeight = 0; createdImages.push(this); }
  get width() { return this.requestedWidth ?? this.intrinsicWidth; }
  set width(value) { this.requestedWidth = value; }
  get height() { return this.requestedHeight ?? this.intrinsicHeight; }
  set height(value) { this.requestedHeight = value; }
  get src() { return this._src; }
  set src(value) {
    this._src = value;
    if (!value) return;
    queueMicrotask(() => {
      if (this._src !== value || (imageStall && value.includes(imageStall))) return;
      try {
        if (imageFailure && value.includes(imageFailure)) throw new Error('模拟图片失败');
        const bytes = fs.readFileSync(localPath(value));
        assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
        this.intrinsicWidth = bytes.readUInt32BE(16);
        this.intrinsicHeight = bytes.readUInt32BE(20);
        this.onload?.();
      } catch (error) { this.onerror?.(error); }
    });
  }
}
globalThis.uni.request = options => {
  let aborted = false;
  queueMicrotask(() => {
    if (aborted) return;
    try { options.success({ statusCode: 200, data: fs.readFileSync(localPath(options.url), 'utf8') }); }
    catch (error) { options.fail({ errMsg: error.message }); }
  });
  return { abort() { aborted = true; } };
};
function recordingContext() {
  const trace = [], stack = [];
  let values = { globalAlpha: 1 }, recording = true;
  const push = entry => { if (recording) trace.push(entry); };
  const methods = {
    save() { push(['save']); stack.push({ ...values }); },
    restore() { assert.ok(stack.length); values = stack.pop(); push(['restore']); },
    measureText(value) { return { width: value.length * 32 }; },
    drawImage(image, ...args) {
      if (args.length === 2) args.push(image.width, image.height);
      push(['drawImage', image.src.replace(/^\/(?:images\/)?piying\//, ''), ...args]);
    },
  };
  const context = new Proxy({}, {
    get(_, key) {
      if (key in values) return values[key];
      if (key in methods) return methods[key];
      if (key === 'createRadialGradient') return (...args) => { push([key, ...args]); return { addColorStop: (...stops) => push(['addColorStop', ...stops]) }; };
      return (...args) => push([key, ...args]);
    },
    set(_, key, value) { values[key] = value; push([key, typeof value === 'object' ? 'gradient' : value]); return true; },
  });
  return { context, trace, clear() { trace.length = 0; }, setRecording(value) { recording = value; }, balanced() { assert.equal(stack.length, 0); } };
}
const recording = recordingContext();
const canvas = { width: WIDTH, height: HEIGHT, getContext: () => recording.context, createImage: () => new OfflineImage() };
const renderer = await createRenderer(canvas);
const cues = renderer.impactCues;
assert.ok(cues.length > 1);
for (let index = 0; index < cues.length; index += 1) {
  const cue = cues[index];
  assert.equal(cue.type, 'single');
  assert.equal(cue.time, DIALOGUE_END + cue.music);
  if (index) assert.ok(cue.time > cues[index - 1].time);
  if (cue.id === 'arrow-cut') { assert.deepEqual([cue.time, cue.x, cue.y], [78, 790, 400]); continue; }
  assert.equal(sample(cue.time).impact, true);
  recording.clear();
  renderer.render(sample(cue.time));
  near(renderer.contactPoint(), [cue.x, cue.y]);
  // 闪光仍是原始八顶点，不是圆点或示意图。
  const flash = recording.trace.findIndex(entry => entry[0] === 'fillStyle' && entry[1] === '#fffdf0');
  assert.ok(flash >= 0);
  assert.deepEqual(recording.trace.slice(flash + 1, flash + 10).map(entry => entry[0]), ['beginPath', 'moveTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo']);
}

// 与候选枚举无关的整段 1ms 扫描，核对没有无闪光节点，也没有漏掉连续接触段。
const manifests = Object.fromEntries(Object.keys(actors).map(id => [id, JSON.parse(fs.readFileSync(path.join(assetRoot, actors[id].baseUrl, 'manifest.json'), 'utf8'))]));
const checkRigs = Object.fromEntries(Object.keys(actors).map(id => [id, createRig(manifests[id])]));
const banks = Object.fromEntries(Object.keys(actors).map(id => [id, Object.fromEntries(Object.keys(combatPoses[id]).map(name => [name, resolvePose(manifests[id], id, name)]))]));
function independentContact(state) {
  const endpoints = {};
  for (const id of Object.keys(actors)) {
    const config = actors[id], model = checkRigs[id], motion = state[id];
    model.setAngles(blendPose(banks[id][motion.from], banks[id][motion.to], motion.blend));
    const root = model.rootNode.attach;
    const foot = Math.max(...['shinN', 'shinF'].map(key => point(model.W[key], ...model.byId[key].tip)[1]));
    const y = 759 - motion.lift - (foot - root[1]) * config.scale;
    const offset = config.weaponOffset || [0, 0];
    const local = id === 'general' ? [[49, 215], [49, 540]] : [[46, 20], [46, 750]];
    endpoints[id] = local.map(([x, yLocal]) => {
      const p = point(model.W[config.weapon], x + offset[0], yLocal + offset[1]);
      return [motion.x + (p[0] - root[0]) * config.scale * config.facing, y + (p[1] - root[1]) * config.scale];
    });
  }
  const [a, b] = endpoints.general, [c, d] = endpoints.warrior;
  const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], ca = [c[0] - a[0], c[1] - a[1]];
  const den = cross(r, s);
  if (Math.abs(den) < .01) return null;
  const t = cross(ca, s) / den, u = cross(ca, r) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
const segments = [];
let segment = null;
for (let ms = 0; ms <= CLOSEUP_START * 1000; ms += 1) {
  const music = ms / 1000, state = sample(DIALOGUE_END + music);
  const visible = state.impact && independentContact(state);
  if (visible) {
    if (!segment) { segment = { first: music, last: music }; segments.push(segment); }
    segment.last = music;
  } else segment = null;
}
assert.equal(cues.length, segments.length + 1);
segments.forEach((value, index) => assert.ok(Math.abs(cues[index].music - (value.first + value.last) / 2) < .002));
for (const model of Object.values(checkRigs)) model.destroy();

Object.defineProperty(canvas, 'width', { get: () => WIDTH * 2, set: () => assert.fail('render 不得 resize') });
Object.defineProperty(canvas, 'height', { get: () => HEIGHT * 3, set: () => assert.fail('render 不得 resize') });
recording.clear();
renderer.render(sample(78.05));
assert.deepEqual(recording.trace[0], ['setTransform', 2, 0, 0, 3, 0, 0]);
recording.balanced();
// 双击 QTE 圆环：收拢外圈 + 判定圈 + Web 标签页图标中心，首击后切换提示；不得加深色遮罩。
recording.clear();
renderer.render(sample(35.6), { type: 'double', name: '蓄力刺击', progress: .5, firstTap: false });
assert.ok(recording.trace.some(entry => entry[0] === 'arc'), '双击 QTE 必须画圆环');
assert.ok(recording.trace.some(entry => entry[0] === 'drawImage' && /icon_fav_yunwen_tuanhua/.test(entry[1])), '校准中心必须是 Web 标签页图标');
assert.ok(recording.trace.some(entry => entry[0] === 'fillText' && entry[1] === '快速双击'));
assert.ok(!recording.trace.some(entry => entry[0] === 'fillStyle' && entry[1] === 'rgba(28,17,12,0.55)'), '校准不得加深色遮罩');
recording.clear();
renderer.render(sample(35.6), { type: 'double', name: '蓄力刺击', progress: .5, firstTap: true });
assert.ok(recording.trace.some(entry => entry[0] === 'fillText' && entry[1] === '再点一下'));
recording.clear();
renderer.render(sample(78), { type: 'single', progress: .5, firstTap: false });
assert.ok(recording.trace.some(entry => entry[0] === 'arc'), '单击 QTE 必须画圆环');
assert.ok(recording.trace.some(entry => entry[0] === 'drawImage' && /icon_fav_yunwen_tuanhua/.test(entry[1])));
assert.ok(recording.trace.some(entry => entry[0] === 'fillText' && entry[1] === '完美时机'));
recording.balanced();
renderer.destroy(); renderer.destroy();
assert.equal(renderer.contactPoint(), null);
assert.ok(createdImages.every(image => image.src === '' && !image.onload && !image.onerror));

const hero = { manifest: manifests.general, baseUrl: 'characters/general', portrait: piyingUrl('characters/general/assets/portrait.png') };
const heroCopy = JSON.stringify(hero);
const heroRenderer = await createRenderer(canvas, { hero });
assert.equal(JSON.stringify(hero), heroCopy);
assert.deepEqual(heroRenderer.impactCues, cues);
heroRenderer.destroy();
const smallerHero = JSON.parse(heroCopy);
smallerHero.manifest.stage.height *= 2;
const smallerRenderer = await createRenderer(canvas, { hero: smallerHero });
assert.ok(smallerRenderer.impactCues.length < cues.length, '必须按更换后的真实骨骼重新筛选交点');
for (const cue of smallerRenderer.impactCues.filter(cue => cue.id !== 'arrow-cut')) {
  smallerRenderer.render(sample(cue.time));
  near(smallerRenderer.contactPoint(), [cue.x, cue.y]);
}
smallerRenderer.destroy();
imageFailure = 'upperarm.png';
imageStall = 'forearm.png';
await assert.rejects(createRenderer(canvas, { hero }), /图片加载失败/);
imageFailure = imageStall = '';
assert.equal(JSON.stringify(hero), heroCopy);
assert.ok(createdImages.every(image => image.src === '' && !image.onload && !image.onerror));

// 可选：执行当前 Web 源（只读），用假 DOM 和 PNG 头离线对照每一条 Canvas 命令。
if (process.argv[3]) {
  const sourceRoot = path.resolve(process.argv[3]);
  const source = relative => fs.readFileSync(path.join(sourceRoot, relative), 'utf8');
  const scoreSource = source('battle/score.js');
  const originalScore = vm.runInNewContext(`${scoreSource.replace(/export /g, '')}\n({ sample, WIDTH, HEIGHT, actors, combatPoses, resolvePose, blendPose, ease, clamp, cutMotionTime, CUT_TIME, CLOSEUP_START, CLOSEUP_END });`);
  for (let ms = 0; ms <= 84200; ms += 13) assert.equal(JSON.stringify(sample(ms / 1000)), JSON.stringify(originalScore.sample(ms / 1000)));
  class DomImage extends OfflineImage {
    constructor() { super(); this.style = {}; }
    get complete() { return this.intrinsicWidth > 0; }
    get naturalWidth() { return this.intrinsicWidth; }
  }
  const element = () => ({
    style: {}, dataset: {}, classList: { add() {}, toggle() {} },
    appendChild() {}, append() {}, remove() {}, replaceChildren() {}, addEventListener() {}, removeEventListener() {},
  });
  const document = { createElement: name => name === 'img' ? new DomImage() : element(), getElementById: () => null, head: element() };
  const globals = { document, window: {}, performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, console, EventTarget, Image: DomImage };
  const webRig = vm.runInNewContext(`${source('rig-engine.js').replace(/export /g, '')}\ncreateRig;`, globals);
  for (const id of Object.keys(actors)) {
    const manifest = manifests[id];
    const webModel = webRig(element(), manifest, { scale: 1, baseUrl: piyingUrl(actors[id].baseUrl), interactive: false, keyTarget: new EventTarget() });
    const pureModel = createRig(manifest);
    await webModel.ready();
    for (const pose of Object.keys(manifest.poses)) {
      webModel.setPose(pose); pureModel.setPose(pose);
      for (const node of pureModel.nodes) {
        near(pureModel.W[node.id], webModel.W[node.id]);
        assert.equal(pureModel.hidden[node.id], webModel.imgs[node.id].style.display === 'none');
      }
    }
    webModel.destroy(); pureModel.destroy();
  }
  const webCreateRenderer = vm.runInNewContext(`${source('battle/renderer.js').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '')}\ncreateRenderer;`, {
    ...globals, ...originalScore, createRig: webRig, piyingUrl,
    fetch: async url => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(localPath(url), 'utf8')) }),
  });
  const oldRecording = recordingContext(), newRecording = recordingContext();
  const oldCanvas = { width: WIDTH, height: HEIGHT, getContext: () => oldRecording.context };
  const newCanvas = { width: WIDTH, height: HEIGHT, getContext: () => newRecording.context, createImage: () => new OfflineImage() };
  const oldRenderer = await webCreateRenderer(oldCanvas, element());
  const newRenderer = await createRenderer(newCanvas);
  const times = [0, .5, 5.9, 6, 7, 11, 12, 16.9, 17, 18, 34.5, 35.5, 36, 36.5, 37, 37.1, 38, 49.6, 50.5, 51.8, 52.2, 54, 56.5, 57, 58, 60, 65, 76.7, 76.8, 77, 77.99, 78, 78.05, 78.139, 78.14, 78.79, 79.9, 80, 81.5, 83.5, 84.2, ...cues.map(cue => cue.time)];
  for (const time of times) {
    oldRecording.clear(); newRecording.clear();
    oldRenderer.render(sample(time)); newRenderer.render(sample(time));
    if (time < DIALOGUE_END) {
      // 对白排版为可读性刻意重排（不透明底 + 近黑墨色 + 光晕），不再逐命令对照 Web；只校验对比度要素。
      const flat = newRecording.trace;
      assert.ok(flat.some(entry => entry[0] === 'fillStyle' && entry[1] === '#f6ecd6'), '对白底必须不透明');
      assert.ok(flat.some(entry => entry[0] === 'fillStyle' && entry[1] === '#2e1a0e'), '对白正文必须近黑墨色');
      assert.ok(flat.some(entry => entry[0] === 'shadowColor'), '对白正文必须有浅色光晕');
      assert.ok(flat.some(entry => entry[0] === 'fillText'), '对白正文必须绘制');
    } else {
      assert.deepEqual(newRecording.trace, oldRecording.trace, `Canvas 命令偏差 time=${time}`);
    }
    oldRecording.balanced(); newRecording.balanced();
  }
  oldRenderer.destroy(); newRenderer.destroy();
  console.log(`Web 原源码对照通过：时间轴、骨骼及 ${times.length} 个完整画面的 Canvas 命令一致`);
}
console.log(`离线验证通过：骨骼、加载/超时/取消/失败释放、DPR、自定义主角；${cues.length} 个节点（兵刃 ${cues.length - 1} + 断矢 1）`);
console.log(`绝对秒：${cues.map(cue => cue.time.toFixed(4)).join(', ')}`);
