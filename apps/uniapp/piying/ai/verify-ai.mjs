/** 离线验证：node <绝对路径>/piying/ai/verify-ai.mjs；所有 request/文件写入均为内存 mock。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { compile as compileMp } from '@dcloudio/uni-mp-compiler';
import { initPreContext, preJs } from '@dcloudio/uni-cli-shared';
import { assignSlots, segmentPixels, MAX_COMPONENTS } from './chroma.js';
import { extractPalette, photoSize, MAX_PHOTO_BYTES } from './palette.js';
import { createAiTask, requestServer, REQUEST_TIMEOUT_MS, LOCAL_LABEL } from './curtainAi.js';
import { canvasDataUrl, choosePhoto, createTempFiles, createWork, withImage, writeDataUrl } from './canvas.js';

const pixels = (w, h, color = [255, 0, 255, 255]) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set(color, i);
  return { width: w, height: h, data };
};
const rect = (image, x, y, w, h, color) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) image.data.set(color, (j * image.width + i) * 4);
};
const sheetFixture = pixels(240, 240);
rect(sheetFixture, 12, 15, 28, 40, [30, 130, 70, 255]);
rect(sheetFixture, 65, 15, 58, 40, [40, 80, 180, 160]);
rect(sheetFixture, 155, 15, 30, 40, [180, 80, 10, 255]);
rect(sheetFixture, 20, 24, 3, 3, [255, 0, 255, 255]); // 不与边缘连通的同色不能误删。
rect(sheetFixture, 26, 24, 3, 3, [0, 0, 0, 0]); // 透明孔洞不能填成不透明。
const segmented = segmentPixels(sheetFixture);
assert.equal(segmented.parts.length, 3);
assert.equal(Object.keys(assignSlots(segmented.parts)).length, 3);
assert.ok(segmented.labels[24 * 240 + 20] >= 0);
assert.equal(segmented.labels[24 * 240 + 26], -1);
assert.equal(segmented.labels[0], -1);
assert.equal(segmented.data[(15 * 240 + 65) * 4 + 3], 160);
assert.equal(Object.keys(assignSlots([{ width: 500, height: 1, area: 500 }])).length, 0);
const noise = pixels(240, 240);
for (let y = 10; y < 230; y += 3) for (let x = 10; x < 230; x += 3) rect(noise, x, y, 1, 1, [0, 0, 0, 255]);
assert.equal(segmentPixels(noise).componentCount, MAX_COMPONENTS);
assert.throws(() => segmentPixels(pixels(1281, 1)), /尺寸/);
assert.deepEqual(extractPalette(pixels(9, 9, [180, 40, 20, 255])), ['#b42814']);
assert.deepEqual(extractPalette(pixels(9, 9, [100, 100, 100, 255])), ['#646464']);
assert.deepEqual(photoSize(2048, 1024), [1024, 512]);
assert.deepEqual(photoSize(180, 180), [180, 180]);
assert.throws(() => photoSize(179, 300), /短边/);
assert.throws(() => photoSize(200, 5000), /短边/);

const general = {
  baseUrl: '/images/piying/characters/general/',
  manifest: JSON.parse(fs.readFileSync(new URL('../../../../storage/assets/legacy-import/images/piying/characters/general/manifest.json', import.meta.url), 'utf8')),
};
const original = JSON.stringify(general);
const memFiles = new Map(), removed = [], loaded = [], images = [], canvases = [], exports = [], requests = [];
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64');
let response = { provider: 'disabled', images: [] }, networkFail = '', aborts = 0, stallRequest = false, stallImage = false;
let onRequest = () => {}, delayWrite = false, pendingWrite;
const fsMock = {
  writeFile(options) {
    const finish = () => { memFiles.set(options.filePath, options.data); options.success(); };
    if (delayWrite) pendingWrite = finish; else queueMicrotask(finish);
  },
  readFile(options) { queueMicrotask(() => options.success({ data: memFiles.get(options.filePath) })); },
  unlink(options) { removed.push(options.filePath); memFiles.delete(options.filePath); options.complete?.(); },
};
class MockImage {
  constructor() { images.push(this); }
  get src() { return this.path; }
  set src(src) {
    this.path = src;
    if (!src) return;
    assert.ok(!src.startsWith('data:'), 'MP createImage 不能直接收到 base64');
    loaded.push(src);
    queueMicrotask(() => {
      if (!this.path || stallImage) return;
      if (memFiles.has(src)) Object.assign(this, JSON.parse(Buffer.from(memFiles.get(src), 'base64').toString()));
      else if (src.includes('photo')) Object.assign(this, { width: 512, height: 512, fixture: 'photo' });
      else {
        const key = src.split('/').pop().replace('.png', '');
        const [width, height] = general.manifest.parts[key].size;
        Object.assign(this, { width, height, fixture: key });
      }
      this.onload?.();
    });
  }
}
function mockCanvas({ width, height }) {
  const canvas = { width, height, createImage: () => new MockImage() };
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    drawImage(image) { ctx.lastImage = image; },
    getImageData(x, y, w, h) { return ctx.lastImage?.fixture === 'sheet' ? sheetFixture : pixels(w, h, [180, 40, 20, 255]); },
    createImageData(w, h) { return pixels(w, h, [0, 0, 0, 0]); },
    putImageData(data) { ctx.put = data; },
    fillRect() { if (ctx.globalCompositeOperation === 'source-atop') exports.push({ tinted: ctx.lastImage.fixture, alpha: ctx.globalAlpha }); },
    save() {}, restore() {}, translate() {}, scale() {}, transform() {},
  };
  canvas.getContext = () => ctx;
  canvas.toDataURL = mime => `data:${mime};base64,${encode({ width: canvas.width, height: canvas.height })}`;
  canvases.push(canvas);
  return canvas;
}
globalThis.wx = { env: { USER_DATA_PATH: 'wxfile://usr' }, getFileSystemManager: () => fsMock, createOffscreenCanvas: mockCanvas };
globalThis.uni = {
  request(options) {
    requests.push(options);
    assert.equal(options.url, '/api/ai/piying');
    assert.equal(options.method, 'POST');
    assert.equal(options.timeout, REQUEST_TIMEOUT_MS);
    assert.deepEqual(Object.keys(options.data).sort(), ['features', 'image', 'mode']);
    queueMicrotask(() => {
      onRequest();
      if (stallRequest) return;
      if (networkFail) options.fail({ errMsg: networkFail });
      else options.success({ statusCode: 200, data: { code: 200, data: response } });
    });
    return { abort() { aborts++; options.fail({ errMsg: 'request:fail abort' }); } };
  },
  getImageInfo(options) { queueMicrotask(() => options.success({ width: 512, height: 512, type: 'png' })); },
  getFileInfo(options) { options.success({ size: 1234 }); },
  chooseMedia(options) { assert.deepEqual(options.sourceType, ['album']); options.fail({ errMsg: 'chooseMedia:fail cancel' }); },
};
assert.equal(await choosePhoto(), null);
const file = { path: 'wxfile://picked/photo.png', size: 1234 };
const options = { file, general, title: '一二三四五六七八九十一二三四五六七八', mode: 'refined' };
const assertReleased = () => {
  assert.equal(memFiles.size, 0);
  assert.ok(images.every(image => !image.src));
  assert.ok(canvases.every(canvas => canvas.width === 1 && canvas.height === 1));
  assert.ok(!removed.includes(file.path));
  assert.equal(JSON.stringify(general), original);
};
const assertRecord = record => {
  assert.equal(record.kind, 'ai'); assert.equal(record.baseUrl, general.baseUrl);
  assert.equal(Array.from(record.title).length, 16);
  assert.deepEqual(record.manifest.nodes, general.manifest.nodes);
  assert.deepEqual(record.manifest.poses, general.manifest.poses);
  assert.deepEqual(record.manifest.stage, general.manifest.stage);
  for (const [key, part] of Object.entries(record.manifest.parts)) {
    assert.deepEqual(part.size, general.manifest.parts[key].size);
    assert.ok(memFiles.has(part.src));
  }
  assert.ok(memFiles.has(record.portrait));
  assert.equal(memFiles.size, 11, '只有十个部件和组装预览，没有原照片或零件图临时文件');
};
const local = await createAiTask(options).promise;
assertRecord(local);
assert.equal(local.meta.provider, 'local-template');
assert.ok(local.meta.message.includes(LOCAL_LABEL));
assert.deepEqual(exports.map(entry => entry.tinted).sort(), ['torso', 'skirt', 'cape', 'upperarm', 'forearm', 'thigh', 'lowerleg'].sort());
assert.ok(exports.every(entry => entry.alpha === 0.3));
await local.dispose(); await local.dispose(); assertReleased();

networkFail = 'request:fail connect';
const unavailable = await createAiTask(options).promise;
assert.ok(unavailable.meta.message.includes('AI 服务不可用')); await unavailable.dispose();
networkFail = '';
response = { refusal: true, reason: '缺少躯干' };
const beforeRefusal = loaded.length;
await assert.rejects(createAiTask(options).promise, error => error.code === 'PIYING_REFUSED' && /躯干/.test(error.message));
assert.equal(loaded.length - beforeRefusal, 1, '拒绝后不读取模板'); assertReleased();

response = { provider: 'mock-image', images: [{ kind: 'parts', dataUrl: `data:image/png;base64,${encode({ width: 240, height: 240, fixture: 'sheet' })}` }] };
const remote = await createAiTask(options).promise;
assertRecord(remote); assert.equal(remote.meta.provider, 'mock-image'); assert.match(remote.meta.message, /3 个零件/);
await remote.dispose(); assertReleased();
rect(sheetFixture, 65, 15, 58, 40, [255, 0, 255, 255]);
const insufficient = await createAiTask(options).promise;
assertRecord(insufficient); assert.match(insufficient.meta.message, /不足 3/); assert.equal(insufficient.meta.provider, 'local-template');
await insufficient.dispose(); assertReleased();

const beforeInvalid = requests.length;
await assert.rejects(createAiTask({ ...options, file: { ...file, size: MAX_PHOTO_BYTES + 1 } }).promise, /12MB/);
await assert.rejects(createAiTask({ ...options, file: { ...file, type: 'image/svg+xml' } }).promise, /JPG/);
assert.equal(requests.length, beforeInvalid); assertReleased();

let reachedRequest;
const reached = new Promise(resolve => { reachedRequest = resolve; });
stallRequest = true; onRequest = reachedRequest;
const cancelled = createAiTask(options);
await reached; cancelled.cancel();
await assert.rejects(cancelled.promise, error => error.code === 'PIYING_CANCELLED');
assert.equal(aborts, 1); assertReleased();
stallRequest = false; onRequest = () => {};
const preCancelled = createAiTask(options); preCancelled.cancel();
await assert.rejects(preCancelled.promise, error => error.code === 'PIYING_CANCELLED'); assertReleased();

// 照片元数据回调迟到时，取消立即生效且迟到回调不能继续上传。
const realGetInfo = uni.getImageInfo;
let infoOptions, infoReached;
const inspecting = new Promise(resolve => { infoReached = resolve; });
uni.getImageInfo = opts => { infoOptions = opts; infoReached(); };
const beforeInfoCancel = requests.length, infoTask = createAiTask(options);
await inspecting; infoTask.cancel();
await assert.rejects(infoTask.promise, error => error.code === 'PIYING_CANCELLED');
infoOptions.success({ width: 512, height: 512, type: 'png' });
assert.equal(requests.length, beforeInfoCancel); uni.getImageInfo = realGetInfo; assertReleased();

// 原生图片读取中取消，不等 15s 超时，也不能误走配色回退。
const work = createWork(), temp = createTempFiles(), c = mockCanvas({ width: 1, height: 1 });
stallImage = true;
const pendingImage = withImage(c, file.path, temp, work, () => assert.fail('不应完成读取'));
work.cancel(); await assert.rejects(pendingImage); stallImage = false; await temp.dispose();

// dispose 与写文件竞态：稍后完成的文件也只能删除，不能泄漏到下一次会话。
const lateFiles = createTempFiles(), lateWork = createWork(); delayWrite = true;
const late = writeDataUrl(`data:image/png;base64,${encode({ width: 1, height: 1 })}`, lateFiles, lateWork);
await lateFiles.dispose(); pendingWrite();
await assert.rejects(late, error => error.code === 'PIYING_CANCELLED'); delayWrite = false; assertReleased();

// 没有 toDataURL 的基础库：使用 canvasToTempFilePath + readFile，并立刻删除中间照片。
uni.canvasToTempFilePath = options => {
  assert.equal(options.fileType, 'jpg');
  const path = 'wxfile://tmp/owned-export.jpg'; memFiles.set(path, 'AA==');
  options.success({ tempFilePath: path });
};
const exportFiles = createTempFiles();
assert.equal(await canvasDataUrl({ width: 1, height: 1 }, 'image/jpeg', exportFiles, createWork()), 'data:image/jpeg;base64,AA==');
await exportFiles.dispose(); assertReleased();

// 显式超时仍属于服务不可用，与用户取消不同；不等待 330 秒。
const originalSetTimeout = globalThis.setTimeout, originalClearTimeout = globalThis.clearTimeout;
let timeoutCallback;
globalThis.setTimeout = (fn, ms) => { assert.equal(ms, 330000); timeoutCallback = fn; return 1; };
globalThis.clearTimeout = () => {};
stallRequest = true;
const timed = requestServer({ image: '', mode: 'fast', features: {} }, createWork());
timeoutCallback();
await assert.rejects(timed, error => error.code === 'PIYING_SERVICE' && /超时/.test(error.message));
globalThis.setTimeout = originalSetTimeout; globalThis.clearTimeout = originalClearTimeout; stallRequest = false;

const filename = new URL('../../components/art-v2/CurtainAi.vue', import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/, '');
const source = fs.readFileSync(filename, 'utf8');
const { descriptor, errors } = parse(source, { filename }); assert.deepEqual(errors, []);
const script = compileScript(descriptor, { id: 'ai-test' });
assert.deepEqual(compileTemplate({ source: descriptor.template.content, filename, id: 'ai-test', compilerOptions: { bindingMetadata: script.bindings } }).errors, []);
const mpErrors = [];
compileMp(descriptor.template.content, { filename, bindingMetadata: script.bindings, isNativeTag: tag => ['view', 'text', 'image', 'input', 'scroll-view'].includes(tag), onError: error => mpErrors.push(error) });
assert.deepEqual(mpErrors, []);
// 执行 SFC setup 的所有权逻辑：created 同步卸载也不删已采用的图片。
const componentFactory = new Function('ref', 'shallowRef', 'computed', 'onBeforeUnmount', 'choosePhoto', 'createAiTask',
  script.content.replace(/^import .*;$/gm, '').replace('export default', 'return'));
function mountMock(taskFactory = () => assert.fail('unexpected conversion')) {
  let unmount;
  const emitted = [], ref = value => ({ value });
  const component = componentFactory(ref, ref, getter => ({ get value() { return getter(); } }), fn => { unmount = fn; }, async () => null, taskFactory);
  const state = component.setup({ general }, { expose() {}, emit(event, record) { emitted.push([event, record]); if (event === 'created') unmount(); } });
  return { state, emitted, unmount: () => unmount() };
}
let disposals = 0;
const adoptedRecord = { dispose() { disposals++; } };
const adoption = mountMock(); adoption.state.record.value = adoptedRecord; adoption.state.adopt();
assert.equal(adoption.emitted[0][0], 'created'); assert.equal(adoption.emitted[0][1], adoptedRecord); assert.equal(disposals, 0);
const resetView = mountMock(); resetView.state.record.value = adoptedRecord; resetView.state.reset(); resetView.unmount(); assert.equal(disposals, 1);
let finishLate, cancelledJobs = 0;
const lateView = mountMock(() => ({ promise: new Promise(resolve => { finishLate = resolve; }), cancel() { cancelledJobs++; } }));
lateView.state.photo.value = file;
const lateGeneration = lateView.state.generate(); lateView.state.close(); finishLate(adoptedRecord); await lateGeneration;
assert.equal(cancelledJobs, 1); assert.equal(disposals, 2); assert.equal(lateView.state.record.value, null); assert.deepEqual(lateView.emitted.map(item => item[0]), ['close']);
assert.ok(!/@click|<label|<button|<canvas|type="file"|rig-engine|document\./.test(source));
for (const platform of ['mp-weixin', 'h5']) {
  initPreContext(platform);
  for (const name of ['canvas', 'palette', 'chroma', 'curtainAi']) {
    const code = preJs(fs.readFileSync(new URL(`./${name}.js`, import.meta.url), 'utf8'), `${name}.js`);
    if (platform === 'mp-weixin') assert.ok(!/document\.|new Blob|URL\.createObjectURL/.test(code));
    else assert.ok(!/wx\.|chooseMedia/.test(code));
  }
}
console.log('PASS: chroma/palette, immutable rig + sword, local/remote/refusal/cancel/timeout, MP file ownership and export fallback, H5/MP component compilation. No network requests or disk writes.');
