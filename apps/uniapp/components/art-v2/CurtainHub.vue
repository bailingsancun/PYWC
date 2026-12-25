<template>
  <view class="hub" :class="{ 'hub-disabled': obscured }">
    <view class="hub-stage-area">
      <view class="hub-controls">
        <view class="hub-zoom">
          <view class="zoom-btn" role="button" @tap="zoomBy(-0.1)">−</view>
          <text class="zoom-value">{{ zoomPercent }}%</text>
          <view class="zoom-btn" role="button" @tap="zoomBy(0.1)">＋</view>
        </view>
        <view v-if="selected" class="scene-tools">
          <text class="scene-tools-name">{{ selected.label }}</text>
          <view class="tool-btn" role="button" @tap="scale(-0.15)">缩小</view>
          <view class="tool-btn" role="button" @tap="scale(0.15)">放大</view>
          <view class="tool-btn" role="button" @tap="flip">翻转</view>
          <view class="tool-btn danger" role="button" @tap="remove">移除</view>
        </view>
        <view class="hub-add" role="button" @tap="openLibrary">＋ 添加组件</view>
      </view>
      <view
        class="hub-canvas-wrap"
        :data-zoom="zoomPercent"
        :data-placed="placedCount"
        :data-selected="selected ? selected.label : ''"
        :data-handles="handlesVisible ? '1' : '0'"
        :data-ready="ready ? '1' : '0'"
        @touchstart.capture="onTouchStart"
        @touchmove.capture.stop.prevent="onTouchMove"
        @touchend.capture="onTouchEnd"
        @touchcancel.capture="onTouchEnd"
      >
        <canvas
          id="hub-canvas"
          type="2d"
          canvas-id="hub-canvas"
          class="hub-canvas"
          :class="{ 'canvas-hidden': canvasHidden }"
          :hidden="canvasHidden"
        />
        <text v-if="!ready" class="hub-loading">{{ loadError || '正在装配皮影…' }}</text>
      </view>
    </view>

    <view class="hub-panel">
      <text class="hub-eyebrow">{{ played ? '序幕演毕 · 幕后已开' : '一人执影 · 指尖入戏' }}</text>
      <text v-if="played" class="hub-score">{{ score }} <text class="hub-unit">分</text></text>
      <text v-else class="hub-title">影刃交锋</text>
      <text class="hub-character">{{ played ? '下场主角' : '本场主角' }} · {{ title }}</text>
      <view v-if="!played" class="hub-rules">
        <text>招式亮起：1 秒内快速双击 +3。</text>
        <text>双击失手：−3（最低 0），退回检查点续演。</text>
        <text>兵刃闪光：0.5 秒内单击，正中 0.2 秒 +2，其余 +1。</text>
        <text>单击未中不扣分；校准期间演出不暂停。</text>
      </view>
      <view class="hub-button primary-button" role="button" @tap="guarded('start-game')">{{ played ? '再演一场' : '开始游戏' }}</view>
      <view class="hub-button" role="button" @tap="guarded('switch-local')">切换本地皮影</view>
      <view class="hub-button" role="button" @tap="guarded('ai-character')">AI 图片转皮影</view>
      <view class="hub-button" role="button" @tap="guarded('start-battle')">进入横版战场 →</view>
      <text class="hub-note">{{ placedCount ? `已放置 ${placedCount} 个砌末 · ` : '' }}{{ played ? '三式已成，交锋未了' : '点皮影拖关节 · 无需摄像头' }}</text>
    </view>

    <view v-if="libraryOpen" class="scene-library-mask" @tap.self="closeLibrary">
      <view class="scene-library" @tap.stop>
        <view class="scene-library-head">
          <text>添加组件 · 砌末库</text>
          <view class="library-close" role="button" @tap="closeLibrary">关闭</view>
        </view>
        <text v-if="!library.length" class="scene-library-empty">砌末库加载失败，请检查本地素材服务</text>
        <view v-else class="scene-grid">
          <view v-for="piece in library" :key="piece.name" class="scene-card" role="button" @tap="add(piece)">
            <image class="scene-card-image" :src="piece.src" mode="aspectFit" />
            <text>{{ piece.label }}</text>
          </view>
        </view>
        <text class="scene-library-note">点一项即放置到舞台；放好后可拖动、缩放、翻转或移除。</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onHide, onShow } from '@dcloudio/uni-app';
import { refreshWindowInfo } from '@/adapters/system.js';
import { createHubStage } from '@/piying/hub/stage.js';

const props = defineProps({
  character: { type: Object, default: null },
  score: { type: Number, default: 0 },
  played: { type: Boolean, default: false },
  title: { type: String, default: '皮影将官' },
  obscured: { type: Boolean, default: false },
  stageWidth: { type: Number, default: 640 },
});
const emit = defineEmits(['start-game', 'switch-local', 'ai-character', 'start-battle']);
/** 被遮挡/切到游戏阶段时忽略按钮事件，避免 QTE 连点误触 */
const guarded = (name) => {
  if (props.obscured) return;
  emit(name);
};

const instance = getCurrentInstance();
const ready = ref(false);
const zoomPercent = ref(100);
const placedCount = ref(0);
const selected = ref(null);
const handlesVisible = ref(false);
const libraryOpen = ref(false);
const library = ref([]);
const loadError = ref('');

let stage = null;
let rect = { left: 0, top: 0 };
let disposed = false;
let mountGen = 0;
// #ifdef H5
let resizeObserver = null;
// #endif

// 原生 canvas 会穿透 DOM：抽屉 / 选角 / AI 遮罩打开或不在 hub 时必须零尺寸隐藏。
const canvasHidden = computed(() => !ready.value || props.obscured || libraryOpen.value);

function onState(state) {
  ready.value = state.ready;
  zoomPercent.value = state.zoomPercent;
  placedCount.value = state.placedCount;
  selected.value = state.selected;
  handlesVisible.value = state.handlesVisible;
}

async function findCanvas() {
  await nextTick();
  // #ifdef H5
  const element = document.querySelector('#hub-canvas canvas') || document.querySelector('canvas#hub-canvas');
  if (element) return element;
  // #endif
  return new Promise((resolve, reject) => {
    uni.createSelectorQuery().in(instance.proxy).select('#hub-canvas').fields({ node: true, size: true }).exec(results => {
      const node = results?.[0]?.node;
      if (node) resolve(node);
      else reject(new Error('无法初始化 Canvas 2D，请使用较新的微信基础库'));
    });
  });
}

async function measure() {
  if (!stage || disposed) return;
  let bounds = null;
  // #ifdef H5
  // H5 的选择器 boundingClientRect 可能返回 0，直接读 DOM 矩形才可靠。
  const box = document.querySelector('.hub-canvas-wrap')?.getBoundingClientRect();
  if (box) bounds = { left: box.left, top: box.top, width: box.width, height: box.height };
  // #endif
  // #ifndef H5
  bounds = await new Promise(resolve => {
    uni.createSelectorQuery().in(instance.proxy).select('.hub-canvas-wrap').boundingClientRect(resolve).exec();
  });
  // #endif
  if (disposed || !bounds?.width) return;
  rect = { left: bounds.left, top: bounds.top };
  stage.resize(bounds.width, bounds.height, refreshWindowInfo().pixelRatio);
}

function syncLoop() {
  if (!stage || disposed) return;
  if (canvasHidden.value) stage.stop();
  else stage.start();
}

async function remount() {
  if (!stage || !props.character) return;
  const current = ++mountGen;
  loadError.value = '';
  try {
    await stage.mountCharacter(props.character);
  } catch (error) {
    if (!disposed && current === mountGen) loadError.value = '皮影装配失败，请检查本地素材服务';
  }
}

async function boot() {
  const canvas = await findCanvas();
  if (disposed) return;
  stage = await createHubStage(canvas, {
    onState,
    requestFrame: callback => canvas.requestAnimationFrame ? canvas.requestAnimationFrame(callback) : setTimeout(callback, 16),
    cancelFrame: id => canvas.cancelAnimationFrame ? canvas.cancelAnimationFrame(id) : clearTimeout(id),
  });
  if (disposed) { stage.destroy(); stage = null; return; }
  // #ifdef H5
  window.__hubStage = stage;
  const wrapEl = document.querySelector('.hub-canvas-wrap');
  if (wrapEl && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => { void measure(); });
    resizeObserver.observe(wrapEl);
  }
  // #endif
  library.value = stage.library;
  await remount();
  await measure();
  syncLoop();
}

function localPoint(event) {
  const touch = event.touches?.[0] || event.changedTouches?.[0];
  if (!touch) return null;
  // 微信 canvas 触摸自带画布坐标；H5 用视口坐标减舞台原点。
  if (Number.isFinite(touch.x) && Number.isFinite(touch.y)) return [touch.x, touch.y];
  let left = rect.left, top = rect.top;
  // #ifdef H5
  // 选择器缓存的 rect 在 H5 可能为 0，触摸时取实时 DOM 矩形才准确。
  const box = document.querySelector('.hub-canvas-wrap')?.getBoundingClientRect();
  if (box) { left = box.left; top = box.top; }
  // #endif
  return [(touch.clientX || 0) - left, (touch.clientY || 0) - top];
}

function onTouchStart(event) {
  const point = localPoint(event);
  if (point) stage?.pointerDown(point[0], point[1]);
}
function onTouchMove(event) {
  const point = localPoint(event);
  if (point) stage?.pointerMove(point[0], point[1]);
}
function onTouchEnd() {
  stage?.pointerUp();
}

function zoomBy(delta) { stage?.zoomBy(delta); }
function scale(delta) { stage?.sceneScale(delta); }
function flip() { stage?.flipScene(); }
function remove() { if (selected.value) stage?.removeScene(selected.value.id); }
function openLibrary() { libraryOpen.value = true; stage?.deselect(); }
function closeLibrary() { libraryOpen.value = false; }
function add(piece) {
  stage?.addScene(piece);
  libraryOpen.value = false;
}

watch(canvasHidden, hidden => {
  if (!hidden) measure();
  syncLoop();
}, { flush: 'post' });
watch(() => props.character, () => { void remount(); });
watch(() => props.stageWidth, () => { void nextTick(measure); });

onMounted(() => { boot().catch(error => { if (!disposed) loadError.value = error.message || '舞台初始化失败'; }); });
onHide(() => { stage?.stop(); });
onShow(() => { if (!canvasHidden.value) { void measure(); stage?.start(); } });
onBeforeUnmount(() => {
  disposed = true;
  mountGen += 1;
  // #ifdef H5
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (window.__hubStage === stage) window.__hubStage = null;
  // #endif
  stage?.destroy();
  stage = null;
});
</script>

<style scoped>
.hub { position: absolute; inset: 0; display: flex; gap: 10px; padding: 10px; box-sizing: border-box; }
.hub-disabled { pointer-events: none; }
.hub-stage-area { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.hub-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex-shrink: 0; min-height: 30px; }
.hub-zoom { display: flex; align-items: center; gap: 6px; padding: 3px 8px; border: 1px solid rgba(120, 80, 40, 0.34); border-radius: 999px; background: rgba(255, 248, 230, 0.86); color: #6b4520; font-size: 12px; }
.zoom-btn { width: 22px; height: 22px; border-radius: 50%; border: 1px solid rgba(120, 80, 40, 0.4); background: rgba(255, 252, 240, 0.9); text-align: center; line-height: 20px; font-size: 14px; cursor: pointer; }
.zoom-value { min-width: 40px; text-align: center; letter-spacing: 1px; }
.scene-tools { display: flex; align-items: center; gap: 6px; padding: 3px 8px; border: 1px solid rgba(120, 80, 40, 0.34); border-radius: 999px; background: rgba(255, 248, 230, 0.92); color: #6b4520; font-size: 11px; }
.scene-tools-name { padding-right: 6px; border-right: 1px solid rgba(120, 80, 40, 0.26); letter-spacing: 1px; }
.tool-btn { padding: 3px 8px; border: 1px solid rgba(120, 80, 40, 0.36); border-radius: 999px; background: rgba(255, 252, 240, 0.9); cursor: pointer; }
.tool-btn.danger { border-color: rgba(170, 60, 40, 0.5); color: #a13a22; }
.hub-add { margin-left: auto; padding: 5px 10px; border: 1px dashed rgba(120, 80, 40, 0.5); border-radius: 8px; background: rgba(255, 236, 196, 0.35); color: #6b4520; font-size: 12px; letter-spacing: 1px; cursor: pointer; }
.hub-canvas-wrap { position: relative; flex: 1; min-height: 0; border-radius: 8px; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(120, 80, 40, 0.18); }
.hub-canvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: block; }
.hub-canvas.canvas-hidden { display: none; width: 0; height: 0; }
.hub-loading { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); color: rgba(120, 82, 40, 0.7); font-size: 13px; letter-spacing: 2px; }
.hub-panel { width: 36%; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 10px; background: #332016f5; border: 1px solid #ba955b; color: #f5e6c9; box-sizing: border-box; overflow: hidden; }
.hub-eyebrow { font-size: 11px; color: #d3ae73; letter-spacing: 2px; }
.hub-title { font-size: 26px; color: #ffe0a3; letter-spacing: 5px; line-height: 1.1; }
.hub-score { font-size: 32px; color: #ffda8b; line-height: 1.1; }
.hub-unit { font-size: 13px; }
.hub-character { font-size: 11px; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #d2b68b; }
.hub-rules { display: flex; flex-direction: column; gap: 3px; font-size: 10px; line-height: 1.45; color: #e5d4b9; }
.hub-button { width: 92%; padding: 7px 4px; border: 1px solid #b99457; text-align: center; font-size: 13px; color: #ffe1a1; cursor: pointer; }
.primary-button { background: #7e2e24; }
.hub-note { font-size: 10px; color: #ba9d79; text-align: center; }
.scene-library-mask { position: absolute; inset: 0; z-index: 30; display: flex; justify-content: flex-end; background: rgba(4, 2, 1, 0.55); }
.scene-library { width: min(420px, 62%); height: 100%; padding: 12px; box-sizing: border-box; overflow-y: auto; border-left: 1px solid rgba(212, 175, 55, 0.4); background: linear-gradient(180deg, rgba(44, 26, 14, 0.99), rgba(18, 10, 5, 0.99)); color: #fff8e1; scrollbar-width: thin; scrollbar-color: #ba955b #241408; }
.scene-library::-webkit-scrollbar { width: 6px; }
.scene-library::-webkit-scrollbar-track { background: #241408; }
.scene-library::-webkit-scrollbar-thumb { background: #ba955b; border-radius: 3px; }
.scene-library-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 8px; border-bottom: 1px solid rgba(212, 175, 55, 0.3); color: #ffe9bd; font-size: 14px; letter-spacing: 2px; }
.library-close { padding: 3px 12px; border: 1px solid rgba(212, 175, 55, 0.44); border-radius: 999px; color: rgba(255, 233, 189, 0.8); font-size: 11px; cursor: pointer; }
.scene-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
.scene-card { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 6px; border: 1px solid rgba(212, 175, 55, 0.26); border-radius: 8px; background: rgba(255, 236, 196, 0.06); color: rgba(255, 233, 189, 0.86); font-size: 11px; cursor: pointer; }
.scene-card-image { width: 100%; height: 56px; }
.scene-library-empty, .scene-library-note { display: block; margin-top: 10px; color: rgba(255, 227, 163, 0.5); font-size: 11px; line-height: 1.6; }
@media (max-height: 400px) {
  .hub { padding: 6px; gap: 6px; }
  .hub-panel { gap: 4px; padding: 6px; }
  .hub-title { font-size: 20px; }
  .hub-rules { font-size: 9px; gap: 2px; }
  .hub-button { padding: 5px 4px; font-size: 12px; }
  .hub-controls { min-height: 26px; gap: 6px; }
  .scene-card-image { height: 44px; }
}
</style>