import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { baseParse } from '@vue/compiler-dom';
import { compile as compileMp } from '@dcloudio/uni-mp-compiler';
import { initPreContext, preHtml, preJs } from '@dcloudio/uni-cli-shared';

const filename = new URL('../../pages-v2/curtain/curtain.vue', import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/, '');
const source = fs.readFileSync(filename, 'utf8');
const { descriptor } = parse(source, { filename });
initPreContext('mp-weixin');
const script = compileScript(descriptor, { id: 'curtain-test' });
const body = preJs(script.content, filename).replace(/^import .*;$/gm, '').replace('export default', 'return');

function mount({ failAssets = false } = {}) {
  const ref = value => ({ value });
  const hooks = {}, selections = [], resizeCallbacks = [], stats = { canvasQueries: 0, draws: 0, plays: 0, taps: 0, writes: 0 };
  let bounds = { width: 844, height: 390 }, deferBounds = false;
  let width = 0, height = 0;
  const canvas = {
    get width() { return width; }, set width(value) { width = value; stats.writes++; },
    get height() { return height; }, set height(value) { height = value; stats.writes++; },
  };
  const uni = {
    createInnerAudioContext: () => ({}),
    createSelectorQuery() {
      let selector, rectCallback;
      return {
        in() { return this; },
        select(value) { selector = value; selections.push(value); return this; },
        boundingClientRect(callback) { rectCallback = callback; return this; },
        fields() { return this; },
        exec(callback) {
          if (selector === '#battle-canvas') { stats.canvasQueries++; callback([{ node: canvas }]); }
          else if (deferBounds) resizeCallbacks.push(rectCallback);
          else rectCallback(bounds);
        },
      };
    },
  };
  class Playback {
    draw() { stats.draws++; }
    play() { stats.plays++; }
    tap() { stats.taps++; }
    pause() {}
    restart() {}
    destroy() {}
  }
  const environment = {
    computed: get => ({ get value() { return get(); } }), getCurrentInstance: () => ({ proxy: {} }),
    nextTick: () => Promise.resolve(), onBeforeUnmount: fn => { hooks.unmount = fn; }, ref,
    ...Object.fromEntries(['onHide', 'onReady', 'onResize', 'onShow', 'onUnload'].map(name => [name, fn => { hooks[name] = fn; }])),
    useRouter: () => ({ replace() {} }),
    refreshWindowInfo: () => ({ width: 390, height: 844, pixelRatio: 3 }),
    createRenderer: async () => ({ destroy() {} }), BattlePlayback: Playback, BattleAudio: class {},
    halfWindow: () => .5,
    loadCharacters: async () => {
      if (failAssets) throw new Error('asset unavailable');
      return [{ id: 'general', title: '皮影将官' }];
    },
    battleHero: record => record, piyingUrl: value => value,
    CurtainHub: {}, CurtainCharacterPicker: {}, CurtainAi: {}, uni,
  };
  const component = new Function(...Object.keys(environment), body)(...Object.values(environment));
  const state = component.setup({}, { expose() {} });
  return {
    state, hooks, canvas, stats, selections, resizeCallbacks,
    setBounds(value) { bounds = value; },
    deferBounds() { deferBounds = true; },
    restoreAssets() { failAssets = false; },
  };
}

for (const platform of ['mp-weixin', 'h5']) {
  test(`${platform}: compile overlays with the correct platform tags`, () => {
    initPreContext(platform);
    const template = preHtml(descriptor.template.content, filename);
    assert.match(template, /:hidden="canvasHidden"/);
    assert.match(template, /'canvas-hidden': canvasHidden/);
    assert.doesNotMatch(template, /<canvas[^>]*v-if/);
    if (platform === 'mp-weixin') {
      const errors = [];
      compileMp(template, { filename, bindingMetadata: script.bindings,
        isNativeTag: tag => ['view', 'text', 'canvas', 'cover-view', 'image'].includes(tag), onError: error => errors.push(error) });
      assert.deepEqual(errors, []);
      assert.match(template, /<cover-view[^>]*class="feedback"/);
      assert.doesNotMatch(template, /<view[^>]*class="feedback"/);
      assert.doesNotMatch(template, /class="calibration"/);
      assert.doesNotMatch(template, /rollback-mask/);
      const walk = (node, covering = false) => {
        if (node.type === 1) {
          if (covering) assert.ok(['cover-view', 'template'].includes(node.tag), `unsupported cover child: ${node.tag}`);
          covering ||= node.tag === 'cover-view';
        }
        for (const child of node.children || []) walk(child, covering);
      };
      walk(baseParse(template));
    } else {
      assert.doesNotMatch(template, /cover-view/);
      assert.deepEqual(compileTemplate({ source: template, filename, id: 'curtain-test',
        compilerOptions: { bindingMetadata: script.bindings } }).errors, []);
    }
  });
}

test('initialization lands on the hub; replay starts the run and pause/resume keeps the canvas layer correct', async () => {
  const { state, stats } = mount();
  assert.equal(state.canvasHidden.value, true, 'canvas stays hidden until the node is ready');
  await state.initialize();
  assert.equal(state.phase.value, 'hub');
  assert.equal(state.canvasHidden.value, true);
  assert.equal(stats.canvasQueries, 1);
  await state.replay();
  assert.equal(state.phase.value, 'playing');
  assert.equal(state.canvasHidden.value, false);
  assert.equal(stats.plays, 1);
  state.tapStage();
  assert.equal(stats.taps, 1);
  state.pauseGame();
  assert.equal(state.phase.value, 'paused');
  assert.equal(state.canvasHidden.value, true);
  state.tapStage();
  assert.equal(stats.taps, 1);
  state.startGame();
  assert.equal(state.canvasHidden.value, false);
  assert.equal(stats.plays, 2);
  assert.equal(stats.canvasQueries, 1);
  state.cleanup();
});

test('calibration failure rolls back without pausing or masking the stage', async () => {
  const { state } = mount();
  await state.initialize();
  await state.replay();
  assert.equal(state.phase.value, 'playing');
  state.onFail({ resumeLabel: '招架弹反之后' });
  assert.equal(state.phase.value, 'playing');
  assert.equal(state.canvasHidden.value, false);
  assert.match(state.feedback.value, /−3/);
  assert.match(state.feedback.value, /招架弹反之后/);
  state.cleanup();
});

test('loading errors, pause and backstage controls never compete with the canvas layer', async () => {
  const { state, stats, restoreAssets } = mount({ failAssets: true });
  await state.initialize();
  assert.equal(state.phase.value, 'error');
  assert.equal(state.canvasHidden.value, true);
  restoreAssets();
  await state.initialize();
  assert.equal(state.phase.value, 'hub');
  assert.equal(stats.canvasQueries, 1);
  for (const phase of ['loading', 'error', 'paused', 'hub']) {
    state.phase.value = phase;
    assert.equal(state.canvasHidden.value, true, phase);
  }
  state.phase.value = 'playing';
  assert.equal(state.canvasHidden.value, false);
  state.cleanup();
});

test('landscape stage uses rendered bounds even if the window API still reports portrait', async () => {
  const { state, canvas } = mount();
  await state.initialize();
  assert.equal(state.stageWidth.value, (390 - 76) * 16 / 9);
  assert.equal(state.stageHeight.value, 314);
  assert.equal(canvas.width, Math.round(state.stageWidth.value * 2));
  assert.equal(canvas.height, 628);
  state.cleanup();
});

test('resize event dimensions take precedence over pre-rotation layout bounds', async () => {
  const { state, setBounds } = mount();
  setBounds({ width: 390, height: 844 });
  await state.resize({ size: { windowWidth: 844, windowHeight: 390 } });
  assert.equal(state.stageWidth.value, 314 * 16 / 9);
  state.cleanup();
});

test('unchanged dimensions do not clear the canvas bitmap on resume', async () => {
  const { state, stats } = mount();
  await state.initialize();
  const writes = stats.writes;
  await state.resize();
  assert.equal(stats.writes, writes);
  assert.equal(stats.draws, 0);
  state.cleanup();
});

test('late resize replies cannot undo a newer orientation', async () => {
  const { state, resizeCallbacks, deferBounds } = mount();
  deferBounds();
  const oldResize = state.resize();
  await Promise.resolve();
  const newResize = state.resize();
  await Promise.resolve();
  resizeCallbacks[1]({ width: 844, height: 390 });
  await newResize;
  resizeCallbacks[0]({ width: 390, height: 844 });
  await oldResize;
  assert.equal(state.stageWidth.value, 314 * 16 / 9);
  state.cleanup();
});

test('unload ignores pending layout queries', async () => {
  const { state, resizeCallbacks, deferBounds } = mount();
  deferBounds();
  const pending = state.resize();
  await Promise.resolve();
  state.cleanup();
  resizeCallbacks[0]({ width: 844, height: 390 });
  await pending;
  assert.equal(state.stageWidth.value, 640);
});
