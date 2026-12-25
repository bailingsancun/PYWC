<template>
  <view class="curtain-page">
    <view class="curtain-toolbar">
      <view class="toolbar-button" role="button" @tap="goBack">‹ 返回光影互动</view>
      <text class="toolbar-title">身入影幕 · 影刃交锋</text>
      <view class="toolbar-right">
        <text class="score">校准 {{ phase === 'hub' ? finalScore : score }} 分</text>
        <view v-if="phase === 'playing'" class="toolbar-button" role="button" @tap="pauseGame">暂停</view>
      </view>
    </view>

    <view class="battle-stage" :data-cue="active ? active.type : ''" :data-progress="progress" :data-first-tap="firstTap ? '1' : '0'" @tap="tapStage">
      <canvas id="battle-canvas" type="2d" canvas-id="battle-canvas" class="battle-canvas" :class="{ 'canvas-hidden': canvasHidden }" :hidden="canvasHidden" />
      <!-- #ifndef MP-WEIXIN -->
      <view v-if="feedback && phase === 'playing'" class="feedback" :class="feedbackGrade">{{ feedback }}</view>
      <!-- #endif -->
      <!-- #ifdef MP-WEIXIN -->
      <cover-view v-if="feedback && phase === 'playing'" class="feedback" :class="feedbackGrade" @tap.stop="tapStage">{{ feedback }}</cover-view>
      <!-- #endif -->

      <view v-if="phase === 'loading' || phase === 'error'" class="stage-mask" @tap.stop>
        <view class="intro-card">
          <text class="intro-title">{{ phase === 'loading' ? '正在布置影幕…' : '影幕未能载入' }}</text>
          <text class="intro-detail">{{ phase === 'loading' ? '从本地素材服务读取皮影与配乐' : errorText }}</text>
          <view v-if="phase === 'error'" class="primary-button" role="button" @tap="initialize">重新加载</view>
        </view>
      </view>
      <view v-if="phase === 'paused'" class="stage-mask" @tap.stop>
        <view class="intro-card compact">
          <text class="intro-title">暂歇一幕</text>
          <text class="intro-detail">画面、配乐和校准计时均已暂停</text>
          <view class="primary-button" role="button" @tap="startGame">继续演出</view>
        </view>
      </view>
      <view v-show="phase === 'hub'" class="hub-layer">
        <CurtainHub :character="selectedRecord" :score="finalScore" :played="hasPlayed" :title="selectedTitle" :obscured="showPicker || showAi || phase !== 'hub'" :stage-width="stageWidth" @start-game="replay" @switch-local="openPicker" @ai-character="openAi" @start-battle="openBattle" />
      </view>
      <CurtainCharacterPicker v-if="showPicker" :characters="characterOptions" :current="selectedId" @select="selectCharacter" @close="showPicker = false" />
      <CurtainAi v-if="showAi" :general="generalCharacter" @created="adoptCharacter" @close="showAi = false" />
    </view>
    <view class="curtain-footer">
      <text class="footer-hint">{{ notice || footerHint }}</text>
      <text class="move-count">招式 {{ passed }} / 3</text>
    </view>
  </view>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref } from 'vue';
import { onHide, onReady, onResize, onShareAppMessage, onShow, onUnload } from '@dcloudio/uni-app';
import { useRouter } from '@/adapters/router.js';
import { refreshWindowInfo } from '@/adapters/system.js';
import { createRenderer } from '@/piying/battle/renderer.js';
import { BattlePlayback } from '@/piying/battle/playback.js';
import { BattleAudio } from '@/piying/battle/audio.js';
import { halfWindow } from '@/piying/battle/calibration.js';
import { loadCharacters, battleHero } from '@/piying/characters.js';
import { piyingUrl } from '@/piying/resources.js';
import CurtainHub from '@/components/art-v2/CurtainHub.vue';
import CurtainCharacterPicker from '@/components/art-v2/CurtainCharacterPicker.vue';
import CurtainAi from '@/components/art-v2/CurtainAi.vue';

const instance = getCurrentInstance();
const router = useRouter();
const phase = ref('loading');
const canvasReady = ref(false);
const errorText = ref('');
const stageWidth = ref(640);
const stageHeight = ref(360);
const score = ref(0);
const finalScore = ref(0);
const passed = ref(0);
const time = ref(0);
const active = ref(null);
const upcoming = ref(null);
const firstTap = ref(null);
const feedback = ref('');
const feedbackGrade = ref('');
const notice = ref('');
const hasPlayed = ref(false);
const characters = ref([]);
const selectedId = ref('general');
const showPicker = ref(false);
const showAi = ref(false);
const generalCharacter = computed(() => characters.value.find(item => item.id === 'general'));
const selectedTitle = computed(() => characters.value.find(item => item.id === selectedId.value)?.title || '皮影将官');
const selectedRecord = computed(() => characters.value.find(item => item.id === selectedId.value) || null);
const characterOptions = computed(() => characters.value.map(item => {
  // AI 生成影人或线上清单可能缺 title/portrait，统一兜底，避免对 undefined 调 replace
  const title = String(item.title || item.name || '皮影将官').replace(' · 偃月刀', '');
  const portrait = String(item.portrait || '');
  return {
    id: item.id,
    title,
    kind: item.kind,
    thumb: /^(?:https?:|data:|blob:|wxfile:|\/)/i.test(portrait) ? portrait : `${item.baseUrl || ''}${portrait}`,
  };
}));
let canvas;
let playback;
let loadedId = '';
let disposed = false;
let hidden = false;
let generation = 0;
let resizeGeneration = 0;
let feedbackTimer;
let hubArmedAt = 0;
let endNavTimer = 0;
/** 点击「开始游戏」后置真：过场动画自然播完 onEnd 时直接进入横版战场 /game（与 Web 端一致） */
let enterBattleOnPlaybackEnd = false;

const canvasHidden = computed(() => !canvasReady.value || phase.value !== 'playing');
const progress = computed(() => active.value ? Math.max(0, Math.min(1,
  (time.value - active.value.time + halfWindow(active.value)) / (2 * halfWindow(active.value)))) : 0);
const footerHint = computed(() => {
  if (phase.value === 'hub') return hasPlayed.value ? '换一身行头，再赴黄河阵前' : '点皮影拖关节 · 布砌末 · 开场入戏';
  if (active.value?.type === 'double') return '快速连点两次 · 两次点击均须落在 1 秒亮起时间内';
  if (active.value?.type === 'single') return '单击影幕任意处 · 光圈收拢至闪光时刻可得完美';
  if (upcoming.value?.type === 'double') return `${upcoming.value.name} · 准备双击`;
  if (phase.value === 'playing') return time.value < 17 ? '阵前对白 · 静候开打' : '观兵刃，听锣鼓 · 提示亮起再点击';
  return '皮影武戏 · 横屏演出';
});

async function resize(event) {
  const current = ++resizeGeneration;
  await nextTick();
  if (disposed) return;
  const info = refreshWindowInfo();
  const bounds = await new Promise(resolve => {
    uni.createSelectorQuery().in(instance.proxy).select('.curtain-page').boundingClientRect(resolve).exec();
  });
  if (disposed || current !== resizeGeneration) return;
  // 旋屏时窗口 API 可能仍返回竖屏尺寸，优先使用 resize 事件或实际页面布局。
  const width = event?.size?.windowWidth || bounds?.width || info.width;
  const height = event?.size?.windowHeight || bounds?.height || info.height;
  stageWidth.value = Math.max(160, Math.min(width - 24, Math.max(90, height - 76) * 16 / 9));
  stageHeight.value = stageWidth.value * 9 / 16;
  if (canvas) {
    const dpr = Math.min(info.pixelRatio, 2);
    const pixelWidth = Math.round(stageWidth.value * dpr);
    const pixelHeight = Math.round(stageHeight.value * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      playback?.draw();
    }
  }
}

async function findCanvas() {
  await nextTick();
  // #ifdef H5
  const element = document.querySelector('#battle-canvas canvas') || document.querySelector('canvas#battle-canvas');
  if (element) return element;
  // #endif
  return new Promise((resolve, reject) => {
    uni.createSelectorQuery().in(instance.proxy).select('#battle-canvas').fields({ node: true, size: true }).exec(results => {
      const node = results?.[0]?.node;
      if (node) resolve(node);
      else reject(new Error('无法初始化 Canvas 2D，请使用较新的微信基础库'));
    });
  });
}

function onResult(result) {
  score.value = result.score;
  if (result.grade === 'miss' && result.node.type === 'double') return;
  clearTimeout(feedbackTimer);
  feedbackGrade.value = result.grade;
  feedback.value = result.grade === 'perfect' ? '完美校准 +2' : result.grade === 'normal' ? '校准成功 +1'
    : result.grade === 'double' ? `${result.node.name} +3` : '未击中 · +0';
  feedbackTimer = setTimeout(() => { feedback.value = ''; }, 650);
}

function onFail(node) {
  // 回退由 playback 立即续播，这里只给非阻断提示，不暂停、不遮罩。
  clearTimeout(feedbackTimer);
  feedbackGrade.value = 'miss';
  feedback.value = `校准未过 −3 · 退回${node.resumeLabel}`;
  feedbackTimer = setTimeout(() => { feedback.value = ''; }, 1100);
}

async function initialize() {
  const current = ++generation;
  phase.value = 'loading';
  errorText.value = '';
  notice.value = '';
  playback?.destroy();
  playback = null;
  let renderer;
  try {
    await resize();
    if (!canvas) canvas = await findCanvas();
    if (disposed || current !== generation) return;
    canvasReady.value = true;
    await resize();
    if (!characters.value.length) characters.value = await loadCharacters();
    if (disposed || current !== generation) return;
    const record = characters.value.find(item => item.id === selectedId.value);
    const general = characters.value.find(item => item.id === 'general');
    renderer = await createRenderer(canvas, { hero: battleHero(record, general) });
    if (disposed || current !== generation) { renderer.destroy(); return; }
    const audio = new BattleAudio(uni.createInnerAudioContext(), piyingUrl('audio/battle-bgm.mp3'));
    playback = new BattlePlayback({
      renderer, audio,
      requestFrame: callback => canvas.requestAnimationFrame ? canvas.requestAnimationFrame(callback) : setTimeout(callback, 16),
      cancelFrame: id => canvas.cancelAnimationFrame ? canvas.cancelAnimationFrame(id) : clearTimeout(id),
      onTick: state => {
        time.value = state.time;
        score.value = state.score;
        passed.value = state.passed;
        active.value = state.active;
        upcoming.value = state.upcoming;
        firstTap.value = state.firstTap;
      },
      onResult, onFail,
      onEnd: () => {
        finalScore.value = score.value;
        hasPlayed.value = true;
        phase.value = 'hub';
        hubArmedAt = Date.now() + 900;
        if (!enterBattleOnPlaybackEnd) return;
        enterBattleOnPlaybackEnd = false;
        // 「开始游戏」的过场演出结束后直接进入横版战场（不再停在幕后面板）
        clearTimeout(endNavTimer);
        endNavTimer = setTimeout(() => {
          if (disposed) return;
          router.push('/game').catch(() => { /* 跳转失败则停留在幕后 */ });
        }, 350);
      },
      onNotice: message => { notice.value = message; },
    });
    loadedId = selectedId.value;
    phase.value = 'hub';
  } catch (error) {
    renderer?.destroy();
    if (disposed || current !== generation) return;
    errorText.value = `${error.message || '素材加载失败'}。请确认本地素材服务已启动，设备与电脑处于同一局域网。`;
    phase.value = 'error';
  }
}

function startGame() {
  if (!playback || hidden || disposed || phase.value !== 'paused') return;
  phase.value = 'playing';
  void playback.play();
}

function tapStage() {
  if (phase.value === 'playing') playback?.tap();
}

function pauseGame() {
  if (phase.value !== 'playing') return;
  playback?.pause();
  phase.value = 'paused';
}

async function replay() {
  if (!playback || hidden || disposed) return;
  if (selectedId.value !== loadedId) await initialize();
  if (!playback || disposed) return;
  enterBattleOnPlaybackEnd = true;
  playback.restart();
  feedback.value = '';
  score.value = 0;
  passed.value = 0;
  phase.value = 'playing';
  void playback.play();
}

function selectCharacter(id) {
  selectedId.value = id;
  showPicker.value = false;
}

/** QTE 连点/结束瞬间的误触保护：刚回到 hub 的 0.9 秒内忽略面板按钮，避免双击余波点开 AI 转皮影 */
const openPicker = () => {
  if (phase.value !== 'hub' || Date.now() < hubArmedAt) return;
  showPicker.value = true;
};
const openAi = () => {
  if (phase.value !== 'hub' || Date.now() < hubArmedAt) return;
  showAi.value = true;
};

/** 「进入横版战场」：同 Web 端入口（/game，教程→追逐→小兵→Boss）；页面 onHide 会暂停演出与配乐 */
const openBattle = () => {
  if (phase.value !== 'hub' || Date.now() < hubArmedAt) return;
  router.push('/game');
};

function adoptCharacter(record) {
  if (disposed) { record.dispose?.(); return; }
  // 兼容旧版 AI 任务返回结构：缺 title/id 时补默认值，避免后续 computed 崩溃
  characters.value.push({
    ...record,
    id: record.id || `ai-${Date.now()}`,
    title: record.title || '我的皮影',
  });
  selectedId.value = record.id || characters.value[characters.value.length - 1].id;
  showAi.value = false;
}

function cleanup() {
  if (disposed) return;
  disposed = true;
  generation += 1;
  clearTimeout(feedbackTimer);
  clearTimeout(endNavTimer);
  enterBattleOnPlaybackEnd = false;
  playback?.destroy();
  playback = null;
  for (const character of characters.value) character.dispose?.();
}

function goBack() {
  playback?.pause();
  router.replace('/interactive');
}

onReady(initialize);
onResize(resize);
onHide(() => { hidden = true; pauseGame(); playback?.pause(); });
onShow(() => { hidden = false; resize(); });
onUnload(cleanup);
onBeforeUnmount(cleanup);

/* 影人作品分享：把当前角色名带进标题；作品本身是本地生成的，好友打开会进入影幕页 */
onShareAppMessage(() => ({
  title: `我用 AI 生成了一位${selectedTitle.value}，来影幕前过两招`,
  path: '/pages-v2/curtain/curtain',
}));
</script>

<style scoped>
.curtain-page { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; background: #1c110c; color: #f5e6c9; font-family: 'KaiTi', 'STKaiti', serif; }
.curtain-toolbar { display: flex; width: 100%; height: 44px; padding: 0 16px; align-items: center; justify-content: space-between; flex-shrink: 0; }
.toolbar-title { font-size: 16px; letter-spacing: 3px; color: #d6ac69; }
.toolbar-button { padding: 8px; font-size: 12px; color: #e6c893; cursor: pointer; }
.toolbar-right { display: flex; gap: 14px; align-items: center; }
.score { color: #ffd898; font-size: 14px; font-variant-numeric: tabular-nums; }
.battle-stage { position: relative; flex-shrink: 0; overflow: hidden; background: #f2e3c4; border: 1px solid #9c7443; touch-action: manipulation; width: calc(100vw - 24px); height: calc((100vw - 24px) * 9 / 16); width: min(calc(100vw - 24px), calc((100vh - 76px) * 16 / 9)); aspect-ratio: 16 / 9; height: auto; }
.battle-canvas { position: absolute; top: 0; left: 0; z-index: 0; display: block; width: 100%; height: 100%; }
.battle-canvas.canvas-hidden { display: none; width: 0; height: 0; }
.curtain-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 30px; width: 100%; padding: 0 20px; color: #bba384; font-size: 11px; }
.footer-hint { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.move-count { flex-shrink: 0; color: #ddbf82; }
.feedback { position: absolute; z-index: 4; pointer-events: none; top: 74%; left: 50%; transform: translateX(-50%); padding: 5px 12px; background: #4c251edb; color: #ffe7aa; white-space: nowrap; font-size: 16px; }
.feedback.perfect { color: #fff1a7; border: 1px solid #d4ab49; }
.feedback.miss { color: #e5d6c3; font-size: 12px; }
.stage-mask { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; background: #211209d9; }
.intro-card { display: flex; flex-direction: column; align-items: center; gap: 9px; padding: 18px 24px; max-width: 94%; max-height: 98%; overflow-y: auto; border: 1px solid #a78149; background: #302017f2; }
.intro-title { color: #ffe0a3; font-size: 29px; letter-spacing: 6px; }
.intro-detail { font-size: 12px; line-height: 1.5; text-align: center; color: #d6c3a5; }
.primary-button { padding: 9px 26px; margin-top: 3px; background: #7e2e24; border: 1px solid #ceaa66; color: #ffedc1; text-align: center; font-size: 16px; cursor: pointer; }
.compact { min-width: 230px; }
.hub-layer { position: absolute; inset: 0; z-index: 5; }
@media (max-height: 400px) { .intro-card { gap: 6px; padding: 10px 16px; } .intro-title { font-size: 24px; } .primary-button { padding: 7px 22px; font-size: 14px; } .toolbar-title { font-size: 13px; letter-spacing: 1px; } }
</style>
