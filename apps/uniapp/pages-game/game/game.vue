<!--
  实现功能：《身入影幕 · 决战》横版动作小游戏（小程序 Canvas 2D 版，触屏按键控制）
  职责：装配游戏引擎（1600×900 逻辑分辨率）、触屏虚拟按键（移动/跳跃/攻击/闪避/重击/药/火/处决/暂停）、
        标题/暂停/战败/胜利遮罩、BGM 播放与返回入口。
  说明：游戏逻辑与渲染来自 Web 端 src/piying/play/engine.js（已适配小程序 Canvas 2D），本页只负责宿主布局、遮罩与触屏输入。
-->
<template>
  <view class="game-page">
    <view class="game-stage">
      <canvas
        type="2d"
        id="game-canvas"
        :class="['game-canvas', { 'canvas-hidden': !canvasVisible }]"
        :hidden="!canvasVisible"
        @touchstart.stop.prevent="onCanvasTouchStart"
        @touchmove.stop.prevent="onCanvasTouchMove"
        @touchend.stop.prevent="onCanvasTouchEnd"
        @touchcancel.stop.prevent="onCanvasTouchEnd"
      />

      <view class="game-top">
        <view class="game-chip" @tap="toggleAudio">{{ muted ? '♪ 静音' : '♪ 配乐' }}</view>
        <view v-if="ui.status === 'playing'" class="game-chip" @tap="onPauseTap">{{ ui.paused ? '继续' : '暂停' }}</view>
        <view class="game-chip" @tap="goBack">返回</view>
      </view>

      <!-- 加载中 -->
      <view v-if="ui.status === 'loading'" class="game-overlay">
        <view class="g-panel g-loading">
          <text class="g-kicker">云幕皮影 · 身入影幕</text>
          <text class="g-loading-title">正在装配影偶与砌末</text>
          <text class="g-loading-sub">皮影将官、小兵、徐鸿儒、楼台、拒马与阵图就位后开演</text>
        </view>
      </view>

      <!-- 装配失败 -->
      <view v-else-if="ui.status === 'error'" class="game-overlay">
        <view class="g-panel g-result">
          <text class="g-kicker">装配失败</text>
          <text class="g-result-title">无法开演</text>
          <text class="g-result-sub">{{ ui.error || '素材装配失败，请重试' }}</text>
          <view class="g-actions">
            <view class="g-btn g-btn-primary" @tap="reloadGame">重新装配</view>
            <view class="g-btn" @tap="goBack">返回</view>
          </view>
        </view>
      </view>

      <!-- 标题 -->
      <view v-else-if="ui.status === 'title'" class="game-overlay">
        <view class="g-panel g-title-panel">
          <text class="g-kicker">云幕皮影 · 身入影幕</text>
          <text class="g-title">决 战 黄 河 渡</text>
          <text class="g-subtitle">横版皮影动作 · 追影 · 破阵 · 处决妖道</text>
          <view class="g-controls">
            <view v-for="item in controls" :key="item.keys" class="g-control">
              <text class="g-key">{{ item.keys }}</text>
              <text class="g-label">{{ item.label }}</text>
            </view>
          </view>
          <view class="g-actions">
            <view class="g-btn g-btn-primary g-btn-big" @tap="startGame">开始战斗</view>
          </view>
          <text class="g-tip">触屏按键：轻击可连段、空中轻击滞空；闪避耗体力；重击按住蓄力后松手冲刺，空中为跳劈直落；敌人血量低于 1/4 时按「处」处决秒杀。</text>
        </view>
      </view>

      <!-- 暂停 -->
      <view v-if="ui.paused && ui.status === 'playing'" class="game-overlay">
        <view class="g-panel g-pause-panel">
          <text class="g-kicker">身入影幕 · 暂停</text>
          <text class="g-result-title">暂 歇</text>
          <view class="g-actions g-actions-col">
            <view class="g-btn g-btn-primary" @tap="resumeGame">继续战斗</view>
            <view class="g-btn" @tap="restartRun">从头开始</view>
            <view class="g-btn" @tap="goBack">返回</view>
          </view>
        </view>
      </view>

      <!-- 战败 -->
      <view v-if="ui.status === 'defeat'" class="game-overlay">
        <view class="g-panel g-result-panel">
          <text class="g-kicker">身入影幕 · 战败</text>
          <text class="g-result-title g-result-title--lose">影 散 幕 落</text>
          <view class="g-stats" v-if="ui.stats">
            <view class="g-stat"><text>用时</text><text class="g-stat-val">{{ ui.stats.time }}s</text></view>
            <view class="g-stat"><text>造成伤害</text><text class="g-stat-val">{{ fmtStat(ui.stats.damageDealt) }}</text></view>
            <view class="g-stat"><text>击破</text><text class="g-stat-val">{{ ui.stats.kills }}</text></view>
            <view class="g-stat"><text>处决</text><text class="g-stat-val">{{ ui.stats.executions }}</text></view>
          </view>
          <text class="g-result-sub">从最近的阵前重新挑战，生命与消耗品回满。</text>
          <view class="g-actions">
            <view class="g-btn g-btn-primary" @tap="retryGame">重新挑战</view>
            <view class="g-btn" @tap="restartRun">从头开始</view>
            <view class="g-btn" @tap="goBack">返回</view>
          </view>
        </view>
      </view>

      <!-- 胜利 -->
      <view v-if="ui.status === 'victory'" class="game-overlay">
        <view class="g-panel g-result-panel">
          <text class="g-kicker">身入影幕 · 终幕</text>
          <text class="g-result-title g-result-title--win">一 刃 断 影</text>
          <text class="g-result-sub">徐鸿儒伏诛，黄河渡口的妖氛散尽。</text>
          <view class="g-stats" v-if="ui.stats">
            <view class="g-stat"><text>用时</text><text class="g-stat-val">{{ ui.stats.time }}s</text></view>
            <view class="g-stat"><text>造成伤害</text><text class="g-stat-val">{{ fmtStat(ui.stats.damageDealt) }}</text></view>
            <view class="g-stat"><text>承伤</text><text class="g-stat-val">{{ ui.stats.damageTaken }}</text></view>
            <view class="g-stat"><text>击破</text><text class="g-stat-val">{{ ui.stats.kills }}</text></view>
            <view class="g-stat"><text>处决</text><text class="g-stat-val">{{ ui.stats.executions }}</text></view>
            <view class="g-stat"><text>坠坑</text><text class="g-stat-val">{{ ui.stats.falls }}</text></view>
            <view class="g-stat"><text>饮药</text><text class="g-stat-val">{{ ui.stats.potionsUsed }}</text></view>
            <view class="g-stat"><text>掷火</text><text class="g-stat-val">{{ ui.stats.molotovsUsed }}</text></view>
          </view>
          <view class="g-actions">
            <view class="g-btn g-btn-primary" @tap="restartRun">再战一局</view>
            <view class="g-btn" @tap="goBack">返回</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref, getCurrentInstance, nextTick } from 'vue';
import { onReady, onUnload, onHide, onShow, onResize } from '@dcloudio/uni-app';
import { createGame } from '../engine/engine.js';

const instance = getCurrentInstance();
const ui = reactive({ status: 'loading', paused: false, stats: null, error: '' });
const muted = ref(false);

const controls = [
  { keys: '◀ ▶', label: '移动' },
  { keys: '跳', label: '跳跃 / 贴墙再按 = 蹬墙跳' },
  { keys: '攻', label: '轻击（地面三段 / 空中两段）' },
  { keys: '闪', label: '闪避（耗 40 体力）' },
  { keys: '重', label: '按住蓄力冲刺 / 空中跳劈' },
  { keys: '药 / 火 / 处', label: '喝药 / 燃烧瓶 / 处决' },
];

/** 触屏按键（直接画在游戏 Canvas 里——cover-view/view 都会被 Canvas 2D 原生层盖住）
 *  移动=左下；药/火=左中；跳跃=右下（最大）；重击/攻击/闪避沿跳跃左上方弧线（上/左上/左）；
 *  处决在重击上方、仅在出现可处决目标时显示；右上角是配乐/暂停/返回。
 *  坐标用屏幕 CSS px，绘制时换算到 1600×900 逻辑坐标。 */
const canvasRect = { left: 0, top: 0, width: 822, height: 378 };
const pressedByTouch = new Map();

/** 是否出现可处决目标（控制「处」按钮显隐；由引擎 canExecuteNow 轮询） */
const executeReady = ref(false);
let executeTimer = 0;
const stopExecuteWatch = () => {
  if (executeTimer) {
    clearInterval(executeTimer);
    executeTimer = 0;
  }
  executeReady.value = false;
};
const syncExecuteReady = () => {
  if (!engine || ui.status !== 'playing' || ui.paused) {
    executeReady.value = false;
    return;
  }
  try {
    executeReady.value = Boolean(engine.canExecuteNow && engine.canExecuteNow());
  } catch (error) {
    executeReady.value = false;
  }
};
const startExecuteWatch = () => {
  stopExecuteWatch();
  syncExecuteReady();
  executeTimer = setInterval(syncExecuteReady, 120);
};

/** 只有真正在战斗中才显示 Canvas：标题/暂停/结算等遮罩需要显示普通 view，且 Canvas 2D 会盖住普通 view */
const canvasVisible = computed(() => ui.status === 'playing' && !ui.paused);

/* ================== 画布内触屏按键（绘制 + 触摸命中） ================== */

const measureCanvas = () => {
  uni.createSelectorQuery().in(instance.proxy).select('#game-canvas').boundingClientRect((rect) => {
    if (rect && rect.width > 0 && rect.height > 0) {
      canvasRect.left = rect.left || 0;
      canvasRect.top = rect.top || 0;
      canvasRect.width = rect.width;
      canvasRect.height = rect.height;
    }
  }).exec();
};

/** 当前视口下的按键布局（CSS px） */
const buildVirtualLayout = () => {
  const w = canvasRect.width || 822;
  const h = canvasRect.height || 378;
  const items = [
    { key: 'KeyA', label: '◀', x: 14, y: h - 16 - 62, size: 62 },
    { key: 'KeyD', label: '▶', x: 84, y: h - 16 - 62, size: 62 },
    { key: 'KeyU', label: '药', x: 14, y: Math.round(h * 0.32), size: 50 },
    { key: 'KeyI', label: '火', x: 14, y: Math.round(h * 0.54), size: 50 },
    { key: 'KeyK', label: '闪', x: w - 115 - 62, y: h - 25 - 62, size: 62 },
    { key: 'Space', label: '跳', x: w - 14 - 84, y: h - 14 - 84, size: 84 },
    { key: 'KeyJ', label: '攻', x: w - 89 - 62, y: h - 89 - 62, size: 62 },
    { key: 'KeyL', label: '重', x: w - 25 - 62, y: h - 115 - 62, size: 62 },
  ];
  if (executeReady.value) {
    items.push({ key: 'KeyE', label: '处', x: w - 25 - 62, y: h - 189 - 62, size: 62 });
  }
  const chips = [
    { action: 'audio', label: muted.value ? '♪ 静音' : '♪ 配乐', x: w - 128 - 62, y: 8, w: 62, h: 28 },
    { action: 'pause', label: '暂停', x: w - 68 - 52, y: 8, w: 52, h: 28 },
    { action: 'back', label: '返回', x: w - 10 - 50, y: 8, w: 50, h: 28 },
  ];
  return { w, h, items, chips };
};

/** 在画布上构建椭圆路径（不依赖 ctx.ellipse） */
const traceEllipse = (ctx, cx, cy, rx, ry) => {
  ctx.save();
  ctx.beginPath();
  ctx.translate(cx, cy);
  ctx.scale(Math.max(1e-4, rx), Math.max(1e-4, ry));
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.restore();
};

const traceRoundRect = (ctx, x, y, w, h, r) => {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
};

/** 引擎每帧渲染完成后回调：ctx 处于 1600×900 逻辑坐标（已含 dpr 变换） */
const drawVirtualControls = (ctx) => {
  if (!engine || ui.status !== 'playing' || ui.paused) return;
  const { w, h, items, chips } = buildVirtualLayout();
  if (!(w > 0) || !(h > 0)) return;
  const kx = 1600 / w;
  const ky = 900 / h;
  const fontFamily = '"KaiTi", "STKaiti", "FangSong", serif';
  ctx.save();
  for (const it of items) {
    const cx = (it.x + it.size / 2) * kx;
    const cy = (it.y + it.size / 2) * ky;
    traceEllipse(ctx, cx, cy, (it.size / 2) * kx, (it.size / 2) * ky);
    ctx.fillStyle = 'rgba(28, 16, 8, 0.4)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.5 * ky);
    ctx.strokeStyle = 'rgba(255, 220, 150, 0.55)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 233, 189, 0.92)';
    ctx.font = `bold ${Math.max(10, Math.round(it.size * 0.34 * ky))}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.label, cx, cy);
  }
  for (const chip of chips) {
    const x = chip.x * kx;
    const y = chip.y * ky;
    const cw = chip.w * kx;
    const ch = chip.h * ky;
    ctx.beginPath();
    traceRoundRect(ctx, x, y, cw, ch, Math.min(cw, ch) / 2);
    ctx.fillStyle = 'rgba(24, 12, 6, 0.42)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.2 * ky);
    ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 229, 173, 0.92)';
    ctx.font = `bold ${Math.max(9, Math.round(12 * ky))}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chip.label, x + cw / 2, y + ch / 2);
  }
  ctx.restore();
};

const touchPoint = (touch) => {
  if (Number.isFinite(touch.x) && Number.isFinite(touch.y)) return { x: touch.x, y: touch.y };
  return { x: (touch.clientX || 0) - canvasRect.left, y: (touch.clientY || 0) - canvasRect.top };
};

const hitVirtualItem = (p, items) => {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const it = items[i];
    const r = it.size / 2;
    const dx = p.x - (it.x + r);
    const dy = p.y - (it.y + r);
    if (dx * dx + dy * dy <= r * r) return it;
  }
  return null;
};

const hitVirtualChip = (p, chips) => chips.find((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) || null;

const releaseAllTouches = () => {
  if (!pressedByTouch.size) return;
  for (const [, key] of pressedByTouch) {
    if (engine) { try { engine.debugKeyUp(key); } catch (error) { /* ignore */ } }
  }
  pressedByTouch.clear();
};

const onCanvasTouchStart = (event) => {
  if (!engine || ui.status !== 'playing' || ui.paused) return;
  const { items, chips } = buildVirtualLayout();
  const changed = event.changedTouches || event.touches || [];
  for (const touch of changed) {
    const id = touch.identifier ?? 0;
    if (pressedByTouch.has(id)) continue;
    const p = touchPoint(touch);
    const chip = hitVirtualChip(p, chips);
    if (chip) {
      if (chip.action === 'audio') toggleAudio();
      else if (chip.action === 'pause') onPauseTap();
      else if (chip.action === 'back') goBack();
      continue;
    }
    const item = hitVirtualItem(p, items);
    if (item) {
      pressedByTouch.set(id, item.key);
      engine.debugKeyDown(item.key);
    }
  }
};

const onCanvasTouchEnd = (event) => {
  const changed = event.changedTouches || event.touches || [];
  for (const touch of changed) {
    const id = touch.identifier ?? 0;
    const key = pressedByTouch.get(id);
    if (key) {
      pressedByTouch.delete(id);
      if (engine) engine.debugKeyUp(key);
    }
  }
};

const onCanvasTouchMove = () => { /* 阻止页面滚动；按键在手指按下时已固定，不随滑动改变 */ };

let engine = null;
let audio = null;
let initToken = 0;

const syncStats = (extra) => {
  if (extra?.stats) ui.stats = extra.stats;
  else if (engine) ui.stats = engine.statsSnapshot();
};

const fmtStat = (n) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);
};

const ensureAudio = () => {
  if (muted.value) return;
  if (ui.status === 'playing' && ui.paused) return;
  if (!audio) {
    try {
      audio = uni.createInnerAudioContext();
      audio.src = '/pages-game/static/game/piying/audio/battle-bgm.mp3';
      audio.loop = true;
      audio.volume = 0.34;
      audio.onError?.((err) => console.warn('[game] bgm error', err));
    } catch (error) {
      audio = null;
    }
  }
  if (audio) {
    try { audio.play(); } catch (error) { /* ignore */ }
  }
};

const pauseAudio = () => {
  if (audio && !audio.paused) {
    try { audio.pause(); } catch (error) { /* ignore */ }
  }
};

const toggleAudio = () => {
  if (!audio) {
    muted.value = false;
    ensureAudio();
    return;
  }
  if (muted.value || audio.paused) {
    muted.value = false;
    if (!(ui.status === 'playing' && ui.paused)) ensureAudio();
  } else {
    pauseAudio();
    muted.value = true;
  }
};

const startGame = () => {
  if (!engine) return;
  ui.stats = null;
  ensureAudio();
  engine.startRun();
  ui.status = 'playing';
  ui.paused = false;
  pressedByTouch.clear();
  nextTick(() => setTimeout(measureCanvas, 40));
};

const retryGame = () => {
  if (!engine) return;
  ensureAudio();
  engine.retry();
  ui.status = 'playing';
  ui.paused = false;
  pressedByTouch.clear();
  nextTick(() => setTimeout(measureCanvas, 40));
};

const restartRun = () => {
  startGame();
};

const resumeGame = () => {
  if (!engine) return;
  engine.resume();
  ui.paused = false;
  ensureAudio();
  nextTick(() => setTimeout(measureCanvas, 40));
};

const pauseGame = () => {
  if (!engine) return;
  if (ui.status === 'playing' && !ui.paused) {
    releaseAllTouches();
    pauseAudio();
    engine.pause();
  }
};

const onPauseTap = () => {
  if (ui.status !== 'playing') return;
  if (ui.paused) resumeGame();
  else pauseGame();
};

const goBack = () => {
  releaseAllTouches();
  pauseAudio();
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  if (pages.length > 1) uni.navigateBack();
  else uni.redirectTo({ url: '/pages-v2/interactive/interactive' });
};

const initGame = () => {
  const current = ++initToken;
  ui.status = 'loading';
  ui.error = '';
  uni.createSelectorQuery().in(instance.proxy).select('#game-canvas').fields({ node: true, size: true }).exec(async (res) => {
    const node = res && res[0] && res[0].node;
    if (!node) {
      if (current === initToken) {
        ui.status = 'error';
        ui.error = '无法获取画布节点，请使用较新的微信基础库';
      }
      return;
    }
    try {
      const game = await createGame({
        canvas: node,
        onAfterRender: drawVirtualControls,
        onStatus: (status, extra) => {
          if (current !== initToken) return;
          ui.status = status;
          syncStats(extra);
        },
        onPause: (paused) => {
          if (current !== initToken) return;
          ui.paused = Boolean(paused);
          if (paused) {
            releaseAllTouches();
            executeReady.value = false;
            pauseAudio();
          } else {
            ensureAudio();
          }
        },
      });
      if (current !== initToken) {
        try { game.destroy(); } catch (error) { /* ignore */ }
        return;
      }
      engine = game;
      ui.status = game.status;
      startExecuteWatch();
      measureCanvas();
    } catch (error) {
      if (current !== initToken) return;
      ui.status = 'error';
      ui.error = error?.message || '素材装配失败';
    }
  });
};

const reloadGame = () => {
  releaseAllTouches();
  if (engine) {
    try { engine.destroy(); } catch (error) { /* ignore */ }
    engine = null;
  }
  initGame();
};

onReady(() => {
  nextTick(() => setTimeout(initGame, 80));
});

onShow(() => {
  if (engine && ui.status === 'playing' && !ui.paused) {
    ensureAudio();
    measureCanvas();
  }
});

onResize(() => {
  measureCanvas();
});

onHide(() => {
  pauseGame();
  pauseAudio();
});

onUnload(() => {
  initToken += 1;
  stopExecuteWatch();
  releaseAllTouches();
  pauseAudio();
  if (audio) {
    try { audio.destroy(); } catch (error) { /* ignore */ }
    audio = null;
  }
  if (engine) {
    try { engine.destroy(); } catch (error) { /* ignore */ }
    engine = null;
  }
});
</script>

<style scoped>
.game-page {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 45%, #241208 0%, #120904 55%, #070301 100%);
  color: #f4e4c2;
  font-family: "STKaiti", "KaiTi", "FangSong", serif;
}

.game-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #1a0d06;
}

.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.game-top {
  position: absolute;
  top: 8px;
  left: 10px;
  right: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  z-index: 20;
}

.game-chip {
  padding: 6px 12px;
  font-size: 12px;
  color: #ffe5ad;
  border: 1px solid rgba(212, 175, 55, 0.55);
  border-radius: 999px;
  background: rgba(24, 12, 6, 0.72);
}

.game-overlay {
  position: absolute;
  inset: 0;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 5, 2, 0.72);
  box-sizing: border-box;
}

.g-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 92%;
  max-height: 96%;
  overflow-y: auto;
  padding: 18px 24px;
  border: 1px solid rgba(200, 160, 80, 0.55);
  border-radius: 12px;
  background: rgba(32, 17, 9, 0.9);
  box-sizing: border-box;
}

.g-kicker {
  font-size: 12px;
  letter-spacing: 2px;
  color: #c9a35c;
}

.g-title {
  margin-top: 6px;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: 8px;
  color: #ffe9bd;
  text-shadow: 0 0 18px rgba(255, 170, 60, 0.35);
}

.g-subtitle {
  margin-top: 6px;
  font-size: 13px;
  color: #cdb185;
}

.g-loading-title {
  margin-top: 10px;
  font-size: 24px;
  letter-spacing: 4px;
  color: #ffe9bd;
}

.g-loading-sub {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  text-align: center;
  color: #b9a17d;
}

.g-controls {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 14px;
}

.g-control {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #d9c39b;
}

.g-key {
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid rgba(212, 175, 55, 0.5);
  color: #ffe5ad;
  background: rgba(80, 44, 20, 0.55);
}

.g-actions {
  margin-top: 14px;
  display: flex;
  gap: 10px;
}

.g-actions-col {
  flex-direction: column;
}

.g-btn {
  padding: 9px 22px;
  font-size: 14px;
  text-align: center;
  color: #f5e3c0;
  border: 1px solid rgba(206, 170, 102, 0.65);
  border-radius: 8px;
  background: rgba(60, 32, 16, 0.85);
}

.g-btn-primary {
  color: #3b1f10;
  font-weight: 700;
  background: linear-gradient(180deg, #ffd98a, #e9a63d);
  border-color: #ffd98a;
}

.g-btn-big {
  padding: 12px 34px;
  font-size: 16px;
  letter-spacing: 2px;
}

.g-tip {
  margin-top: 10px;
  max-width: 560px;
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
  color: #a98f6b;
}

.g-result-title {
  margin-top: 6px;
  font-size: 30px;
  letter-spacing: 8px;
  color: #ffe9bd;
}

.g-result-title--lose {
  color: #e8c7a9;
}

.g-result-title--win {
  color: #ffe9a3;
}

.g-result-sub {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  text-align: center;
  color: #c5ad86;
}

.g-stats {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 18px;
}

.g-stat {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: #c9b28a;
}

.g-stat-val {
  color: #ffe5ad;
  font-weight: 700;
}

/* ---- Canvas 隐藏（显示普通 view 遮罩时） ---- */
.game-canvas.canvas-hidden {
  display: none;
  width: 0;
  height: 0;
}

</style>
