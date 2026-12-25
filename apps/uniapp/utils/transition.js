/**
 * 实现功能：「云海启幕」转场（草案 05）的播放控制
 * 职责：把「是否正在播放」暴露为响应式状态，供每页 ArtPageShell 里的 <TransitionVeil> 显隐；
 *      并用两个一次性定时器驱动「散场开始（切路由）」与「整段播完（收尾）」。
 *
 * 小程序适配要点：
 *   1) 转场层挂在每个页面的 ArtPageShell 内（小程序没有 App 级 DOM）。跳转用 redirectTo，
 *      旧页卸载、新页挂载会交错，因此宿主用「计数」而不是布尔：旧页卸载不能把 veilPlaying
 *      清掉，否则新页刚接手的散场动画会被掐断。
 *   2) 视觉全部交给组件内的 CSS @keyframes（渲染层合成，逐帧不写 setData）。本模块只负责
 *      状态与两个时间点：REVEAL_MS 切路由、TOTAL_MS 收尾。即使组件渲染异常，定时器也保证
 *      导航不会卡死。
 *   3) veilStartedAt 记录本次播放起点，新页挂载时据此算出负的 animation-delay，无缝接上散场。
 */
import { ref } from 'vue';

/** 转场层是否正在播放 */
export const veilPlaying = ref(false);

/** 本次播放的起始时间戳（Date.now()），供组件计算负 animation-delay 接力 */
export const veilStartedAt = ref(0);

/** 与组件 CSS 动画一致的时间轴（ms）：LEAD 260 + 入场 1500 + 停留 600 + 散场 1400 + 余量 300 */
export const VEIL_REVEAL_MS = 2360; // 散场开始：画面仍被盖住，此刻切路由
export const VEIL_TOTAL_MS = 4060; // 整段播完

/** 宿主计数：每页一个 TransitionVeil 实例，挂载 +1 / 卸载 -1 */
let hostCount = 0;

/** 由 TransitionVeil 在 onMounted/onBeforeUnmount 里登记 */
export function markVeilHost(mounted = true) {
  hostCount = Math.max(0, hostCount + (mounted ? 1 : -1));
}

/** 本次播放的回调：散场开始时触发，用于完成路由切换 */
let revealCallback = null;
let revealTimer = 0;
let finishTimer = 0;

function clearTimers() {
  if (revealTimer) {
    clearTimeout(revealTimer);
    revealTimer = 0;
  }
  if (finishTimer) {
    clearTimeout(finishTimer);
    finishTimer = 0;
  }
}

/**
 * 播放「云海启幕」转场。
 * @param {() => void} [onReveal] 散场开始时调用。此时转场层正用不透明背景盖住画面，
 *   完成路由切换后，散场淡出露出的就是目标页面，而不是旧页面。
 */
export function playVeil(onReveal) {
  const callback = typeof onReveal === 'function' ? onReveal : null;
  // 没有转场宿主：直接切换，避免回调永远不触发导致点不动
  if (hostCount === 0) {
    if (callback) callback();
    return;
  }
  revealCallback = callback;
  veilStartedAt.value = Date.now();
  veilPlaying.value = true;
  clearTimers();
  revealTimer = setTimeout(() => {
    revealTimer = 0;
    emitVeilReveal();
  }, VEIL_REVEAL_MS);
  finishTimer = setTimeout(() => {
    finishTimer = 0;
    finishVeil();
  }, VEIL_TOTAL_MS);
}

/** 散场开始（只触发一次回调）：由定时器调用，也可被组件提前调用 */
export function emitVeilReveal() {
  if (revealTimer) {
    clearTimeout(revealTimer);
    revealTimer = 0;
  }
  const callback = revealCallback;
  revealCallback = null;
  if (callback) callback();
}

/** 整段播完：收起转场层 */
export function finishVeil() {
  clearTimers();
  revealCallback = null;
  veilPlaying.value = false;
}