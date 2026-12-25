<template>
  <LoadingLayer
    class="region-transition-layer"
    :class="{ 'is-timeout': timedOut }"
    :progress="progress"
    :phase="loadingPhase"
    :reveal-progress="revealProgress"
    :leaving="isRevealing"
    label="地域展厅生成中"
    readout-label="REGION"
    :title="titleText"
    :subtitle="subtitleText"
    :phase-label="phaseText"
  />
  <div class="region-transition-layer__telemetry" :class="{ 'is-revealing': isRevealing }">
    <span
      v-for="step in telemetrySteps"
      :key="step.key"
      :class="{ active: step.active, complete: step.complete }"
    >
      <b>{{ step.label }}</b>
      <em>{{ step.value }}</em>
    </span>
  </div>
</template>

<script setup>
import { gsap } from 'gsap'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import LoadingLayer from '../../../../components/LoadingLayer.vue'

const props = defineProps({
  region: {
    type: Object,
    default: null
  },
  phase: {
    type: String,
    default: 'extracting'
  },
  timedOut: {
    type: Boolean,
    default: false
  }
})

const progress = ref(8)
const revealProgress = ref(0)
const tweenState = {
  progress: 8,
  revealProgress: 0
}
let phaseTween = null
let revealTimeline = null

const normalizedPhase = computed(() => (
  ['extracting', 'compiling', 'revealing'].includes(props.phase) ? props.phase : 'extracting'
))
const isRevealing = computed(() => normalizedPhase.value === 'revealing')
const loadingPhase = computed(() => (isRevealing.value ? 'opening' : 'loading'))
const regionName = computed(() => (
  props.region?.provinceName || props.region?.shortName || props.region?.name || '地域展厅'
))
const titleText = computed(() => props.region?.schoolName || '地域流派展厅')
const subtitleText = computed(() => {
  if (props.timedOut) return `${regionName.value} 投影素材稍后补全`
  if (isRevealing.value) return `${regionName.value} 沉浸空间已就绪`
  if (normalizedPhase.value === 'compiling') return `${regionName.value} 皮影投影与同流派节点同步中`
  return `${regionName.value} 地域轮廓解析中`
})
const phaseText = computed(() => {
  if (props.timedOut) return 'FALLBACK FIELD'
  if (isRevealing.value) return 'OPENING HALL'
  if (normalizedPhase.value === 'compiling') return 'SYNC SHADOW DATA'
  return 'EXTRACT REGION'
})
const telemetrySteps = computed(() => {
  const phaseIndex = normalizedPhase.value === 'revealing' ? 3 : normalizedPhase.value === 'compiling' ? 2 : 0
  const schoolName = props.region?.schoolName || props.region?.school || '流派节点'
  return [
    {
      key: 'outline',
      label: '省份轮廓',
      value: regionName.value,
      active: phaseIndex === 0,
      complete: phaseIndex > 0
    },
    {
      key: 'school',
      label: '流派节点',
      value: schoolName,
      active: phaseIndex === 2,
      complete: phaseIndex > 2
    },
    {
      key: 'orbit',
      label: '皮影轨道',
      value: props.timedOut ? '备用投影片' : '人物素材校准',
      active: phaseIndex === 2,
      complete: phaseIndex > 2
    },
    {
      key: 'space',
      label: '空间揭示',
      value: isRevealing.value ? 'OPEN' : 'READY GATE',
      active: phaseIndex === 3,
      complete: false
    }
  ]
})

function syncTweenState() {
  progress.value = tweenState.progress
  revealProgress.value = tweenState.revealProgress
}

function stopTweens() {
  phaseTween?.kill()
  revealTimeline?.kill()
  phaseTween = null
  revealTimeline = null
}

function animatePhase() {
  stopTweens()

  if (isRevealing.value) {
    tweenState.progress = Math.max(tweenState.progress, 96)
    tweenState.revealProgress = 0
    syncTweenState()
    revealTimeline = gsap.timeline({
      defaults: { ease: 'power3.inOut' },
      onUpdate: syncTweenState
    })
    revealTimeline
      .to(tweenState, { progress: 100, duration: 0.26, ease: 'power2.out' }, 0)
      .to(tweenState, { revealProgress: 1, duration: 0.52 }, 0)
    return
  }

  tweenState.revealProgress = 0
  revealProgress.value = 0
  const target = props.timedOut ? 100 : normalizedPhase.value === 'compiling' ? 88 : 36
  phaseTween = gsap.to(tweenState, {
    progress: target,
    duration: normalizedPhase.value === 'compiling' ? 1.35 : 0.86,
    ease: props.timedOut ? 'power2.out' : 'power1.out',
    overwrite: true,
    onUpdate: syncTweenState
  })
}

watch(
  () => [props.phase, props.timedOut],
  animatePhase,
  { immediate: true }
)

onBeforeUnmount(() => {
  stopTweens()
})
</script>

<style scoped>
.region-transition-layer {
  pointer-events: none;
}

.region-transition-layer.is-timeout :deep(.loading-layer__caption em),
.region-transition-layer.is-timeout :deep(small) {
  color: #ffd8c4;
}

.region-transition-layer__telemetry {
  position: fixed;
  left: clamp(18px, 4vw, 64px);
  bottom: clamp(28px, 6vh, 72px);
  z-index: 100;
  width: min(520px, calc(100vw - 36px));
  display: grid;
  gap: 8px;
  pointer-events: none;
}

.region-transition-layer__telemetry span {
  position: relative;
  min-height: 42px;
  padding: 8px 12px 8px 42px;
  display: grid;
  gap: 5px;
  color: rgba(246, 238, 224, 0.62);
  border: 1px solid rgba(246, 238, 224, 0.12);
  background:
    linear-gradient(90deg, rgba(147, 239, 229, 0.08), transparent),
    rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(12px);
  transform: translateX(0);
  opacity: 0.72;
  transition: transform 0.32s ease, opacity 0.32s ease, border-color 0.32s ease;
}

.region-transition-layer__telemetry span::before {
  content: '';
  position: absolute;
  left: 14px;
  top: 50%;
  width: 14px;
  height: 14px;
  border: 1px solid rgba(151, 239, 229, 0.42);
  transform: translateY(-50%) rotate(45deg);
  box-shadow: 0 0 18px rgba(151, 239, 229, 0.1);
}

.region-transition-layer__telemetry span.active {
  color: rgba(255, 240, 207, 0.9);
  border-color: rgba(244, 199, 111, 0.32);
  opacity: 1;
  transform: translateX(10px);
}

.region-transition-layer__telemetry span.complete {
  color: rgba(151, 239, 229, 0.86);
  border-color: rgba(151, 239, 229, 0.24);
}

.region-transition-layer__telemetry b {
  font-size: 13px;
  line-height: 1;
}

.region-transition-layer__telemetry em {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.72);
  font-style: normal;
}

.region-transition-layer__telemetry.is-revealing {
  opacity: 0;
  transform: translateY(18px);
  transition: opacity 0.32s ease, transform 0.32s ease;
}
</style>
