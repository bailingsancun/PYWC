<!--
  实现功能：「云海启幕」转场（实装自草案 05 · testdemo/05-cloud-sea.html）
  职责：点击「启幕寻影」后，用一整套云海 + 皮影人物覆盖首页，
        云从屏幕外平移到构图位、人物绕脚部旋转升起（带落位晃动），
        短暂停留后原路散场，背景放大淡出，露出下面的地图页。

  小程序实现（与 Web 版逐帧 rAF 写 style 不同）：
    全部姿态由 CSS @keyframes 在渲染层合成播放，逻辑层只在播放开始/接力时写一次
    class 与 animation-delay，不做逐帧 setData —— 这正是首页呼吸按钮已验证可跑的范式。
    转场层节点常驻（不用 v-if 临时创建），默认 opacity:0，播放时加 .is-on 触发动画，
    避免「新建节点同帧加动画首帧不生效」的小程序老问题（参见 PageGlow 的兜底注释）。
    跨页接力：redirectTo 后新页挂载，用 veilStartedAt 算出负 animation-delay 接上散场。
  用法：<TransitionVeil /> 挂在 ArtPageShell 内，通过 utils/transition.js 的 playVeil() 触发。
-->
<template>
  <view class="veil" :class="{ 'is-on': active }" :style="{ '--delay': `${delayMs}ms` }">
    <view class="orient" :class="`orient-${orientation}`">
      <view class="scene">
        <view class="scene-bg" :class="`bg-${orientation}`" :style="sceneBgStyle"></view>

        <!-- 上半场云：从屏幕外飞入 -->
        <image
          v-for="(c, i) in topClouds"
          :key="`top-${i}`"
          mode="widthFix"
          class="cloud"
          :src="c.src"
          :style="c.style"
          alt=""
        />

        <!-- 皮影人物：锚点=脚部，绕脚底旋转升起 -->
        <view class="figure-anchor" :style="layout.figure.style">
          <view class="figure-pivot" :style="{ '--fh': layout.figure.height }">
            <image mode="heightFix" class="figure-img" :src="FIGURE" alt="" />
          </view>
        </view>

        <!-- 下半场云：底部云海，压在人物前方，形成「从云后升起」的层次 -->
        <image
          v-for="(c, i) in bottomClouds"
          :key="`bottom-${i}`"
          mode="widthFix"
          class="cloud"
          :src="c.src"
          :style="c.style"
          alt=""
        />
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { veilPlaying, veilStartedAt, markVeilHost, VEIL_TOTAL_MS } from '@/utils/transition.js';
import { windowWidth, windowHeight } from '@/adapters/system.js';
import { resolveMaterialUrl } from '@/adapters/config.js';

/** 与草案一致的构图素材 */
const CLOUD = {
  xiangyunTeal: resolveMaterialUrl('/images/web/elements/cloud_xiangyun_teal.png'),
  xiangyunRust: resolveMaterialUrl('/images/web/elements/cloud_xiangyun_rust.png'),
  yulinTeal: resolveMaterialUrl('/images/web/elements/cloud_yulin_teal.png'),
  ruyiTeal: resolveMaterialUrl('/images/web/elements/cloud_ruyi_teal.png'),
  yunweiGold: resolveMaterialUrl('/images/web/elements/cloud_yunwei_gold.png'),
  loukongGold: resolveMaterialUrl('/images/web/elements/cloud_loukong_gold.png'),
};
const FIGURE = resolveMaterialUrl('/images/web/elements/figure_dan_liyun.png');

/** 竖屏构图（对照 bg_cloud_sea_portrait.png）。fx/fy 为飞入起点偏移（vw/vh 计） */
const PORTRAIT_TOP = [
  { style: { left: '-14%', top: '-7%', width: '58%' }, fx: -90, fy: -30, src: CLOUD.xiangyunTeal },
  { style: { left: '-22%', top: '9%', width: '46%' }, fx: -90, fy: -10, src: CLOUD.xiangyunRust },
  { style: { right: '-14%', top: '2%', width: '52%' }, fx: 90, fy: -24, src: CLOUD.xiangyunRust },
  { style: { right: '-10%', top: '-7%', width: '40%' }, fx: 90, fy: -30, src: CLOUD.yulinTeal },
  { style: { right: '-16%', top: '14%', width: '60%' }, fx: 90, fy: -6, src: CLOUD.xiangyunTeal },
  { style: { left: '6%', top: '24%', width: '52%' }, fx: -90, fy: 2, src: CLOUD.ruyiTeal },
  { style: { left: '-18%', top: '35%', width: '44%' }, fx: -90, fy: 8, src: CLOUD.xiangyunTeal },
  { style: { left: '-12%', top: '44%', width: '54%' }, fx: -90, fy: 12, src: CLOUD.yunweiGold },
  { style: { right: '-14%', top: '37%', width: '50%' }, fx: 90, fy: 8, src: CLOUD.loukongGold },
  { style: { right: '-12%', top: '50%', width: '40%' }, fx: 90, fy: 14, src: CLOUD.yulinTeal },
];
const PORTRAIT_BOTTOM = [
  { style: { left: '-14%', bottom: '-7%', width: '70%' }, fx: -30, fy: 80, src: CLOUD.xiangyunRust },
  { style: { left: '26%', bottom: '2%', width: '58%' }, fx: 6, fy: 84, src: CLOUD.xiangyunTeal },
  { style: { right: '-18%', bottom: '7%', width: '56%' }, fx: 30, fy: 80, src: CLOUD.xiangyunRust },
  { style: { right: '-12%', bottom: '-8%', width: '60%' }, fx: 24, fy: 88, src: CLOUD.yulinTeal },
  { style: { left: '34%', bottom: '-10%', width: '54%' }, fx: 0, fy: 90, src: CLOUD.loukongGold },
];

/** 横屏构图（对照 bg_cloud_stage_wide.png，顶部中间留空） */
const LANDSCAPE_TOP = [
  { style: { left: '6%', top: '-10%', width: '32%' }, fx: -40, fy: -34, src: CLOUD.loukongGold },
  { style: { left: '-10%', top: '-8%', width: '34%' }, fx: -70, fy: -30, src: CLOUD.xiangyunTeal },
  { style: { left: '8%', top: '32%', width: '22%' }, fx: -70, fy: -6, src: CLOUD.yulinTeal },
  { style: { left: '-8%', top: '30%', width: '22%' }, fx: -70, fy: 4, src: CLOUD.xiangyunRust },
  { style: { left: '-6%', top: '52%', width: '26%' }, fx: -70, fy: 12, src: CLOUD.yunweiGold },
  { style: { left: '10%', top: '58%', width: '18%' }, fx: -60, fy: 16, src: CLOUD.ruyiTeal },
  { style: { right: '16%', top: '-10%', width: '30%' }, fx: 40, fy: -34, src: CLOUD.loukongGold },
  { style: { right: '-10%', top: '-8%', width: '34%' }, fx: 70, fy: -30, src: CLOUD.xiangyunTeal },
  { style: { right: '-6%', top: '-4%', width: '22%' }, fx: 70, fy: -26, src: CLOUD.xiangyunRust },
  { style: { right: '-10%', top: '16%', width: '26%' }, fx: 70, fy: -6, src: CLOUD.xiangyunTeal },
  { style: { right: '2%', top: '22%', width: '24%' }, fx: 70, fy: 4, src: CLOUD.xiangyunRust },
  { style: { right: '-8%', top: '44%', width: '28%' }, fx: 70, fy: 12, src: CLOUD.yulinTeal },
  { style: { right: '10%', top: '48%', width: '20%' }, fx: 60, fy: 10, src: CLOUD.yunweiGold },
];

const LAYOUTS = {
  portrait: {
    clouds: PORTRAIT_TOP,
    bottomClouds: PORTRAIT_BOTTOM,
    figure: { style: { left: '27%', top: '78%' }, height: '26vh' },
  },
  landscape: {
    clouds: LANDSCAPE_TOP,
    bottomClouds: [],
    figure: { style: { left: '22%', top: '88%' }, height: '40vh' },
  },
};

/** 播放开始时锁定一次横竖屏与窗口尺寸：中途旋转不该让构图跳变 */
const orientation = ref('portrait');
const winW = ref(375);
const winH = ref(667);
const layout = computed(() => LAYOUTS[orientation.value]);

/** 舞台背景（竖屏 / 横屏两张），小程序用内联 style 拼运行时 URL */
const BG_PORTRAIT_URL = resolveMaterialUrl('/images/web/bg/bg_stage_clean_portrait.png');
const BG_WIDE_URL = resolveMaterialUrl('/images/web/bg/bg_stage_clean_wide.png');
const sceneBgStyle = computed(() => ({
  backgroundImage: `url(${orientation.value === 'landscape' ? BG_WIDE_URL : BG_PORTRAIT_URL})`,
}));

/**
 * 每朵云的静态定位 + 飞入/散场偏移（CSS 变量，px）。
 * 偏移按窗口尺寸换算成 px，避免依赖 vw/vh 在变量里的兼容性；一次算好，播放期间不变。
 */
const cloudStyle = (c) => {
  const fx = ((Number(c.fx) || 0) * winW.value) / 100;
  const fy = ((Number(c.fy) || 0) * winH.value) / 100;
  return {
    ...c.style,
    '--fx': `${fx}px`,
    '--fy': `${fy}px`,
    '--fx106': `${fx * 1.06}px`,
    '--fy106': `${fy * 1.06}px`,
  };
};
const topClouds = computed(() => layout.value.clouds.map((c) => ({ src: c.src, style: cloudStyle(c) })));
const bottomClouds = computed(() => layout.value.bottomClouds.map((c) => ({ src: c.src, style: cloudStyle(c) })));

/**
 * active 驱动 .is-on；delayMs 驱动负 animation-delay（跨页接力）。
 * 节点常驻、默认 opacity:0，先渲染出「关」态再翻 active，保证动画首帧可靠触发。
 */
const active = ref(false);
const delayMs = ref(0);
let enableTimer = 0;

const syncSession = () => {
  winW.value = windowWidth();
  winH.value = windowHeight();
  orientation.value = winW.value > winH.value ? 'landscape' : 'portrait';
  const elapsed = veilStartedAt.value ? Date.now() - veilStartedAt.value : 0;
  delayMs.value = -Math.max(0, Math.min(elapsed, VEIL_TOTAL_MS));
};

const begin = () => {
  syncSession();
  if (enableTimer) clearTimeout(enableTimer);
  // 让常驻节点先把 opacity:0 的「关」态画出来，下一拍再加 .is-on，动画才会稳定起播
  enableTimer = setTimeout(() => {
    enableTimer = 0;
    if (veilPlaying.value) active.value = true;
  }, 20);
};

watch(
  veilPlaying,
  (on) => {
    if (on) {
      begin();
    } else {
      if (enableTimer) {
        clearTimeout(enableTimer);
        enableTimer = 0;
      }
      active.value = false;
    }
  },
  { immediate: true },
);

onMounted(() => {
  markVeilHost(true);
  if (veilPlaying.value) begin();
});

onBeforeUnmount(() => {
  if (enableTimer) {
    clearTimeout(enableTimer);
    enableTimer = 0;
  }
  active.value = false;
  markVeilHost(false);
});
</script>

<style scoped>
/*
 * 转场层：常驻节点，盖住整个应用（含顶栏与底部导航）。
 * 默认 opacity:0 + pointer-events:none，不干扰页面；播放时 .is-on 接管。
 */
.veil {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  width: 100vw;
  height: 100vh;
  z-index: 200;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.veil.is-on {
  opacity: 1;
  pointer-events: auto;
}

.orient {
  position: absolute;
  inset: 0;
}

.scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  opacity: 0;
}

.scene-bg {
  position: absolute;
  inset: 0;
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  transform-origin: 50% 46%;
  opacity: 1;
}

.cloud {
  position: absolute;
  display: block;
  height: auto;
  opacity: 0;
}

.figure-anchor {
  position: absolute;
  width: 0;
  height: 0;
}

.figure-pivot {
  position: absolute;
  left: 0;
  bottom: 0;
  height: var(--fh, 28vh);
  opacity: 0;
  transform: translateX(-50%) rotate(-150deg);
  transform-origin: 50% 100%;
}

.figure-pivot .figure-img {
  display: block;
  width: auto;
  height: 100%;
  /* 素材朝左，构图里朝右 —— 水平翻转 */
  transform: scaleX(-1);
  filter: drop-shadow(0 12px 26px rgba(60, 30, 10, 0.34));
}

/* ===== 播放态：全部姿态由关键帧驱动（时间轴 4060ms，与 transition.js 一致） =====
 * 关键帧百分比：6.4%=260ms 淡入结束 / 43.35%=1760ms 入场结束 /
 * 58.13%=2360ms 停留结束(切路由) / 88.9%=3610ms 背景淡尽 / 92.61%=3760ms 散场结束。
 * 负 animation-delay(var(--delay)) 让接力页直接跳到散场段。
 * 同时给出终态兜底：即便个别机型动画首帧未起播，也至少能看到盖满的画面。
 */
.veil.is-on .scene {
  opacity: 1;
  animation: veilScene 4060ms linear both;
  animation-delay: var(--delay, 0ms);
}

.veil.is-on .scene-bg {
  opacity: 1;
  transform: scale(1);
  will-change: transform, opacity;
  animation: veilBg 4060ms both;
  animation-delay: var(--delay, 0ms);
}

.veil.is-on .cloud {
  opacity: 1;
  transform: translate(0px, 0px) scale(1);
  animation: veilCloud 4060ms both;
  animation-delay: var(--delay, 0ms);
}

.veil.is-on .figure-pivot {
  opacity: 1;
  transform: translateX(-50%) rotate(0deg);
  will-change: transform, opacity;
  animation: veilFigure 4060ms both;
  animation-delay: var(--delay, 0ms);
}

@keyframes veilScene {
  0% {
    opacity: 0;
    animation-timing-function: ease-out;
  }
  6.4% {
    opacity: 1;
  }
  100% {
    opacity: 1;
  }
}

@keyframes veilBg {
  0% {
    transform: scale(1);
    opacity: 1;
  }
  58.13% {
    transform: scale(1);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.55, 0.055, 0.675, 0.19);
  }
  88.9% {
    opacity: 0;
  }
  92.61% {
    transform: scale(1.18);
    opacity: 0;
  }
  100% {
    transform: scale(1.18);
    opacity: 0;
  }
}

@keyframes veilCloud {
  0% {
    opacity: 0;
    transform: translate(var(--fx), var(--fy)) scale(0.94);
  }
  6.4% {
    opacity: 0;
    transform: translate(var(--fx), var(--fy)) scale(0.94);
    animation-timing-function: cubic-bezier(0.215, 0.61, 0.355, 1);
  }
  43.35% {
    opacity: 1;
    transform: translate(0px, 0px) scale(1);
  }
  58.13% {
    opacity: 1;
    transform: translate(0px, 0px) scale(1);
    animation-timing-function: cubic-bezier(0.55, 0.055, 0.675, 0.19);
  }
  92.61% {
    opacity: 0;
    transform: translate(var(--fx106), var(--fy106)) scale(0.94);
  }
  100% {
    opacity: 0;
    transform: translate(var(--fx106), var(--fy106)) scale(0.94);
  }
}

@keyframes veilFigure {
  0% {
    opacity: 0;
    transform: translateX(-50%) rotate(-150deg);
  }
  6.4% {
    opacity: 0;
    transform: translateX(-50%) rotate(-150deg);
    animation-timing-function: cubic-bezier(0.215, 0.61, 0.355, 1);
  }
  43.35% {
    opacity: 1;
    transform: translateX(-50%) rotate(0deg);
  }
  /* 落位前的阻尼晃动：过冲 → 回摆 → 收敛 */
  47% {
    transform: translateX(-50%) rotate(5deg);
  }
  51% {
    transform: translateX(-50%) rotate(-3deg);
  }
  55% {
    transform: translateX(-50%) rotate(1.5deg);
  }
  58.13% {
    opacity: 1;
    transform: translateX(-50%) rotate(0deg);
    animation-timing-function: cubic-bezier(0.55, 0.055, 0.675, 0.19);
  }
  92.61% {
    opacity: 0;
    transform: translateX(-50%) rotate(-150deg);
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) rotate(-150deg);
  }
}
</style>