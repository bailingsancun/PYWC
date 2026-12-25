<template>
  <section class="region-projection-hall">
    <div ref="worldElement" class="region-projection-hall__world"></div>
    <RouterLink class="region-projection-hall__back" to="/gallery">返回主展馆</RouterLink>

    <div class="region-projection-hall__header">
      <span>REGIONAL PROJECTION ROOM</span>
      <h1>地域流派投影厅</h1>
      <p>中心数字地球是地域选择入口，靠近后按 E 聚焦中国版图。</p>
    </div>

    <div class="region-projection-hall__reticle" aria-hidden="true">
      <span></span>
    </div>

    <div class="region-projection-hall__prompt" :class="{ 'is-active': projectionActive || projectionTransitioning }">
      <span>E</span>
      <p>{{ promptText }}</p>
    </div>

    <Transition :css="false" @enter="animateMapEnter" @leave="animateMapLeave">
      <div v-if="mapOpen" class="region-projection-hall__map-overlay">
      <div class="region-projection-hall__map-panel">
        <button type="button" class="region-projection-hall__map-close" @click="$emit('close-map')">
          关闭地图
        </button>
        <div v-if="loading" class="region-projection-hall__state">地域数据加载中</div>
        <div v-else-if="error" class="region-projection-hall__state region-projection-hall__state--error">
          {{ error }}
        </div>
        <RegionLightMap
          v-else
          ref="mapElement"
          :map-url="mapUrl"
          :schools="schools"
          :regions="regions"
          @select-region="$emit('select-region', $event)"
          @hover-region="$emit('hover-region', $event)"
        />
      </div>
      </div>
    </Transition>

    <aside class="region-projection-hall__guide">
      <span>INPUT</span>
      <b>WASD 移动 / 鼠标转向 / E 交互</b>
      <p>靠近中心数字地球后按 E，地球会聚焦中国版图；手势选择只在全屏地图中启用。</p>
    </aside>

    <Transition :css="false" @enter="animateConfirmEnter" @leave="animateConfirmLeave">
      <div v-if="pendingRegion" class="region-projection-hall__confirm">
        <div class="region-projection-hall__confirm-scan" aria-hidden="true">
          <i></i>
          <i></i>
          <i></i>
        </div>
        <div class="region-projection-hall__confirm-bridge" aria-hidden="true">
          <i></i>
          <i></i>
          <i></i>
          <i></i>
        </div>
        <span>REGION SELECTED</span>
        <h2>{{ pendingRegion.provinceName }}</h2>
        <p>{{ pendingRegion.schoolName || '地域流派' }}</p>
        <small>省份轮廓已抽离，投影数据正在接入地域展厅</small>
        <div class="region-projection-hall__confirm-actions">
          <button type="button" class="is-primary" @click="$emit('confirm-region', pendingRegion)">
            进入地域展厅
          </button>
          <button type="button" @click="$emit('cancel-region')">取消</button>
        </div>
      </div>
    </Transition>
  </section>
</template>

<script setup>
import { gsap } from 'gsap'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RegionLightMap from './RegionLightMap.vue'
import { createRegionsHallWorld } from '../scenes/createRegionsHallWorld'

const props = defineProps({
  mapUrl: {
    type: String,
    required: true
  },
  schools: {
    type: Array,
    default: () => []
  },
  regions: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean,
    default: false
  },
  error: {
    type: String,
    default: ''
  },
  pendingRegion: {
    type: Object,
    default: null
  },
  mapOpen: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['select-region', 'hover-region', 'confirm-region', 'cancel-region', 'open-map', 'close-map'])

const mapElement = ref(null)
const worldElement = ref(null)
const projectionActive = ref(false)
const projectionTransitioning = ref(false)
let world = null
let mapTween = null
let confirmTween = null

const promptText = computed(() => {
  if (projectionTransitioning.value) return '正在展开地域地图'
  if (props.mapOpen) return '选择地域流派'
  return projectionActive.value ? 'E 聚焦中国版图' : '靠近中心数字地球'
})

async function handleProjectionInteract() {
  if (projectionTransitioning.value || props.mapOpen) return
  projectionTransitioning.value = true
  try {
    const completed = await world?.focusChinaProjection?.()
    if (completed) emit('open-map')
  } catch (error) {
    console.error('[CloudShadow] Failed to focus projection globe.', error)
    emit('open-map')
  } finally {
    projectionTransitioning.value = false
  }
}

function animateMapEnter(element, done) {
  mapTween?.kill()
  const panel = element.querySelector('.region-projection-hall__map-panel')
  const mapBody = element.querySelector('.region-light-map')
  mapTween = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: done
  })
  mapTween
    .fromTo(
      element,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.2 },
      0
    )
    .fromTo(
      panel,
      {
        autoAlpha: 0,
        scaleY: 0.62,
        y: 24,
        filter: 'blur(16px)',
        transformOrigin: '50% 50%'
      },
      {
        autoAlpha: 1,
        scaleY: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.48
      },
      0.06
    )
  if (mapBody) {
    mapTween.fromTo(
      mapBody,
      { autoAlpha: 0, scale: 0.985 },
      { autoAlpha: 1, scale: 1, duration: 0.32 },
      0.24
    )
  }
}

function animateMapLeave(element, done) {
  mapTween?.kill()
  const panel = element.querySelector('.region-projection-hall__map-panel')
  mapTween = gsap.timeline({
    defaults: { ease: 'power2.in' },
    onComplete: done
  })
  mapTween
    .to(panel, {
      autoAlpha: 0,
      scaleY: 0.84,
      y: 16,
      filter: 'blur(10px)',
      transformOrigin: '50% 50%',
      duration: 0.22
    }, 0)
    .to(element, { autoAlpha: 0, duration: 0.18 }, 0.08)
}

function animateConfirmEnter(element, done) {
  confirmTween?.kill()
  const scan = element.querySelector('.region-projection-hall__confirm-scan')
  const scanItems = element.querySelectorAll('.region-projection-hall__confirm-scan i')
  const bridgeItems = element.querySelectorAll('.region-projection-hall__confirm-bridge i')
  const content = element.querySelectorAll('span, h2, p, small, button')
  confirmTween = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: done
  })
  confirmTween
    .fromTo(
      element,
      {
        autoAlpha: 0,
        y: 28,
        scaleX: 0.82,
        filter: 'blur(12px)',
        transformOrigin: '50% 100%'
      },
      {
        autoAlpha: 1,
        y: 0,
        scaleX: 1,
        filter: 'blur(0px)',
        duration: 0.34
      },
      0
    )
    .fromTo(
      scan,
      { autoAlpha: 0, scale: 0.72, rotation: -10 },
      { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.42 },
      0.04
    )
    .fromTo(
      scanItems,
      { scaleX: 0.18, autoAlpha: 0, transformOrigin: '50% 50%' },
      { scaleX: 1, autoAlpha: 1, duration: 0.34, stagger: 0.05 },
      0.14
    )
    .fromTo(
      bridgeItems,
      { scaleX: 0.12, autoAlpha: 0, transformOrigin: '0% 50%' },
      { scaleX: 1, autoAlpha: 1, duration: 0.38, stagger: 0.055 },
      0.18
    )
    .fromTo(
      content,
      { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.22, stagger: 0.035 },
      0.12
    )
}

function animateConfirmLeave(element, done) {
  confirmTween?.kill()
  confirmTween = gsap.to(element, {
    autoAlpha: 0,
    y: 18,
    scaleX: 0.88,
    filter: 'blur(10px)',
    duration: 0.2,
    ease: 'power2.in',
    onComplete: done
  })
}

onMounted(() => {
  world = createRegionsHallWorld(worldElement.value, {
    onProjectionFocus: (target) => {
      projectionActive.value = Boolean(target)
    },
    onInteract: () => {
      handleProjectionInteract()
    }
  })
  world?.setPaused(props.mapOpen)
})

onBeforeUnmount(() => {
  mapTween?.kill()
  confirmTween?.kill()
  world?.destroy()
  world = null
})

watch(
  () => props.mapOpen,
  (open) => {
    if (open) {
      world?.setPaused(true)
      return
    }
    if (!projectionTransitioning.value) {
      world?.resetProjectionGlobe?.()
    }
  }
)

defineExpose({
  getRegionAtPoint: (...args) => mapElement.value?.getRegionAtPoint?.(...args),
  setGesturePreview: (...args) => mapElement.value?.setGesturePreview?.(...args),
  clearGesturePreview: (...args) => mapElement.value?.clearGesturePreview?.(...args),
  selectRegionByCode: (...args) => mapElement.value?.selectRegionByCode?.(...args)
})
</script>

<style scoped>
.region-projection-hall {
  position: relative;
  width: 100%;
  min-height: 100vh;
  overflow: hidden;
  color: rgba(246, 238, 224, 0.9);
}

.region-projection-hall__world {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.region-projection-hall__world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.region-projection-hall__back {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  min-height: 38px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  color: rgba(244, 199, 111, 0.92);
  text-decoration: none;
  border: 1px solid rgba(244, 199, 111, 0.24);
  background: rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(10px);
}

.region-projection-hall__header {
  position: fixed;
  top: 70px;
  left: clamp(18px, 3vw, 46px);
  z-index: 5;
  width: min(420px, 36vw);
  pointer-events: none;
}

.region-projection-hall__header span,
.region-projection-hall__guide span,
.region-projection-hall__confirm span {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.region-projection-hall__header h1 {
  margin: 12px 0 10px;
  color: #fff3d7;
  font-size: clamp(30px, 4vw, 58px);
  line-height: 1.02;
  letter-spacing: 0;
}

.region-projection-hall__header p,
.region-projection-hall__guide p,
.region-projection-hall__confirm p {
  margin: 0;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.7;
}

.region-projection-hall__reticle {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 4;
  width: 72px;
  height: 72px;
  display: grid;
  place-items: center;
  transform: translate(-50%, -38%);
  pointer-events: none;
}

.region-projection-hall__reticle::before,
.region-projection-hall__reticle::after,
.region-projection-hall__reticle span {
  content: '';
  position: absolute;
  border-radius: 50%;
}

.region-projection-hall__reticle::before {
  inset: 0;
  border: 1px solid rgba(246, 238, 224, 0.12);
  box-shadow: 0 0 24px rgba(147, 239, 229, 0.12);
}

.region-projection-hall__reticle::after {
  inset: 24px;
  background: rgba(244, 199, 111, 0.78);
  box-shadow: 0 0 18px rgba(244, 199, 111, 0.44);
}

.region-projection-hall__reticle span {
  width: 1px;
  height: 44px;
  background: rgba(246, 238, 224, 0.2);
  box-shadow: 0 0 18px rgba(246, 238, 224, 0.16);
}

.region-projection-hall__prompt {
  position: fixed;
  left: 50%;
  bottom: 82px;
  z-index: 4;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  color: rgba(246, 238, 224, 0.86);
  border: 1px solid rgba(244, 199, 111, 0.24);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(12px);
}

.region-projection-hall__prompt.is-active {
  border-color: rgba(244, 199, 111, 0.48);
  box-shadow: 0 0 42px rgba(244, 199, 111, 0.18);
}

.region-projection-hall__prompt span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: #1b1208;
  font-weight: 900;
  background: #f4c76f;
}

.region-projection-hall__prompt p {
  margin: 0;
}

.region-projection-hall__map-overlay {
  position: fixed;
  inset: 0;
  z-index: 6;
  padding: clamp(18px, 3vw, 34px);
  display: grid;
  place-items: stretch;
  background:
    radial-gradient(circle at 50% 45%, rgba(244, 199, 111, 0.12), transparent 45%),
    rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(10px);
  will-change: opacity;
}

.region-projection-hall__map-panel {
  position: relative;
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(244, 199, 111, 0.28);
  background: rgba(5, 4, 3, 0.9);
  box-shadow: 0 0 84px rgba(244, 199, 111, 0.18);
  will-change: transform, opacity, filter;
}

.region-projection-hall__map-close {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 8;
  min-height: 38px;
  padding: 0 16px;
  color: rgba(244, 199, 111, 0.94);
  border: 1px solid rgba(244, 199, 111, 0.26);
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(10px);
  cursor: pointer;
}

.region-projection-hall__state {
  height: 100%;
  display: grid;
  place-items: center;
  color: rgba(246, 238, 224, 0.76);
  background: rgba(0, 0, 0, 0.32);
}

.region-projection-hall__state--error {
  color: #ffd8c4;
}

.region-projection-hall__guide {
  position: fixed;
  right: clamp(18px, 3vw, 46px);
  bottom: 36px;
  z-index: 5;
  width: min(340px, 30vw);
  padding: 16px 18px;
  border: 1px solid rgba(246, 238, 224, 0.12);
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(12px);
}

.region-projection-hall__guide b {
  display: block;
  margin: 8px 0 6px;
  color: #f4c76f;
}

.region-projection-hall__confirm {
  position: fixed;
  left: 50%;
  bottom: 42px;
  z-index: 9;
  width: min(520px, calc(100vw - 36px));
  padding: 20px;
  transform: translateX(-50%);
  border: 1px solid rgba(244, 199, 111, 0.34);
  background: rgba(0, 0, 0, 0.66);
  box-shadow: 0 0 62px rgba(244, 199, 111, 0.18);
  backdrop-filter: blur(16px);
  will-change: transform, opacity, filter;
}

.region-projection-hall__confirm h2 {
  margin: 10px 0 6px;
  color: #f4c76f;
  font-size: clamp(26px, 4vw, 42px);
  line-height: 1.05;
}

.region-projection-hall__confirm small {
  display: block;
  margin-top: 8px;
  color: rgba(147, 239, 229, 0.68);
  font-size: 12px;
  line-height: 1.6;
}

.region-projection-hall__confirm-scan {
  position: absolute;
  top: 18px;
  right: 18px;
  width: 118px;
  height: 78px;
  overflow: hidden;
  border: 1px solid rgba(147, 239, 229, 0.24);
  background:
    radial-gradient(circle at 50% 48%, rgba(244, 199, 111, 0.2), transparent 48%),
    repeating-linear-gradient(90deg, rgba(147, 239, 229, 0.1) 0 1px, transparent 1px 12px),
    repeating-linear-gradient(0deg, rgba(244, 199, 111, 0.08) 0 1px, transparent 1px 10px),
    rgba(4, 10, 11, 0.52);
  box-shadow:
    inset 0 0 28px rgba(147, 239, 229, 0.12),
    0 0 22px rgba(147, 239, 229, 0.08);
  pointer-events: none;
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}

.region-projection-hall__confirm-scan::before,
.region-projection-hall__confirm-scan::after {
  content: '';
  position: absolute;
  inset: 11px 18px 12px;
  border-radius: 48% 42% 45% 50%;
  border: 1px solid rgba(244, 199, 111, 0.48);
  filter: drop-shadow(0 0 10px rgba(244, 199, 111, 0.3));
  transform: rotate(-8deg);
}

.region-projection-hall__confirm-scan::after {
  inset: 0;
  border: 0;
  border-radius: 0;
  background: linear-gradient(180deg, transparent, rgba(147, 239, 229, 0.44), transparent);
  opacity: 0.72;
  transform: translateY(-58%);
  animation: confirm-scan-sweep 1.6s linear infinite;
}

.region-projection-hall__confirm-scan i {
  position: absolute;
  left: 15px;
  right: 15px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(147, 239, 229, 0.88), rgba(244, 199, 111, 0.66), transparent);
  box-shadow: 0 0 12px rgba(147, 239, 229, 0.34);
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}

.region-projection-hall__confirm-scan i:nth-child(1) {
  top: 22px;
}

.region-projection-hall__confirm-scan i:nth-child(2) {
  top: 39px;
}

.region-projection-hall__confirm-scan i:nth-child(3) {
  top: 56px;
}

.region-projection-hall__confirm-bridge {
  position: absolute;
  left: 18px;
  right: 150px;
  bottom: 16px;
  height: 28px;
  display: grid;
  gap: 5px;
  pointer-events: none;
}

.region-projection-hall__confirm-bridge i {
  display: block;
  height: 1px;
  background: linear-gradient(90deg, rgba(244, 199, 111, 0.04), rgba(147, 239, 229, 0.72), rgba(244, 199, 111, 0.42), transparent);
  box-shadow: 0 0 14px rgba(147, 239, 229, 0.2);
  transform-origin: 0 50%;
  will-change: transform, opacity;
  animation: confirm-bridge-flow 1.9s ease-in-out infinite;
}

.region-projection-hall__confirm-bridge i:nth-child(2) {
  width: 82%;
  animation-delay: 0.16s;
}

.region-projection-hall__confirm-bridge i:nth-child(3) {
  width: 64%;
  animation-delay: 0.32s;
}

.region-projection-hall__confirm-bridge i:nth-child(4) {
  width: 74%;
  animation-delay: 0.48s;
}

.region-projection-hall__confirm-actions {
  margin-top: 18px;
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.region-projection-hall__confirm button {
  min-height: 40px;
  padding: 0 16px;
  color: rgba(246, 238, 224, 0.86);
  border: 1px solid rgba(246, 238, 224, 0.16);
  background: rgba(255, 255, 255, 0.06);
  cursor: pointer;
}

.region-projection-hall__confirm button.is-primary {
  color: #181007;
  border-color: transparent;
  background: linear-gradient(135deg, #f4c76f, #93efe5);
  font-weight: 800;
}

@media (max-width: 900px) {
  .region-projection-hall__header {
    top: 70px;
    left: 16px;
    width: min(420px, calc(100vw - 32px));
  }

  .region-projection-hall__guide {
    display: none;
  }

  .region-projection-hall__confirm-scan {
    width: 90px;
    height: 58px;
    opacity: 0.82;
  }
}

@keyframes confirm-scan-sweep {
  0% {
    transform: translateY(-58%);
  }

  100% {
    transform: translateY(58%);
  }
}

@keyframes confirm-bridge-flow {
  0%,
  100% {
    opacity: 0.38;
    transform: scaleX(0.74);
  }

  45% {
    opacity: 1;
    transform: scaleX(1);
  }
}
</style>
