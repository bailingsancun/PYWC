<template>
  <section class="craft-immersive-hall">
    <div ref="worldElement" class="craft-immersive-hall__world"></div>

    <div class="craft-immersive-hall__topbar">
      <button type="button" @click="$emit('back')">返回主展馆</button>
      <RouterLink to="/halls/regions">地域流派展厅</RouterLink>
      <button type="button" @click="toggleGuide">{{ guideActive ? '退出导览' : '导览模式' }}</button>
    </div>

    <header class="craft-immersive-hall__title">
      <span>CRAFT WORKSHOP</span>
      <h1>{{ hall?.title || '工艺造物' }}</h1>
      <p>中央光桌生成工艺层，八道工序沿地面光线展开。</p>
    </header>

    <aside class="craft-immersive-hall__hud">
      <span>IMMERSIVE INPUT</span>
      <b>WASD / 鼠标 / E</b>
      <p>{{ hudText }}</p>
      <small v-if="loading">后端工艺素材同步中</small>
      <small v-else-if="error" class="is-error">{{ error }}</small>
      <small v-else>{{ materialStatusText }}</small>
    </aside>

    <div class="craft-immersive-hall__reticle" aria-hidden="true">
      <span></span>
    </div>

    <div ref="promptElement" class="craft-immersive-hall__prompt" :class="{ 'is-active': Boolean(activeTarget) }">
      <span>E</span>
      <p>{{ promptText }}</p>
    </div>

    <button type="button" class="craft-immersive-hall__exit" @click="$emit('back')">
      ESC / 返回主展馆
    </button>

    <aside v-if="guideActive" class="craft-immersive-hall__guide">
      <span>CRAFT TOUR</span>
      <b>{{ currentGuideStop?.title }}</b>
      <p>{{ currentGuideStop?.description }}</p>
      <div>
        <button type="button" @click="previousGuideStop">上一站</button>
        <small>{{ guideIndex + 1 }} / {{ guideStops.length }}</small>
        <button type="button" @click="nextGuideStop">下一站</button>
      </div>
    </aside>

    <Transition :css="false" @enter="animateExhibitEnter" @leave="animateExhibitLeave">
      <div v-if="activeExhibit" class="craft-immersive-hall__exhibit" role="dialog" aria-modal="true">
        <button type="button" class="craft-immersive-hall__exhibit-close" @click="closeExhibit">关闭</button>
        <span>{{ activeExhibit.kicker }}</span>
        <h2>{{ activeExhibit.title }}</h2>
        <figure v-if="activeExhibit.imageUrl" class="craft-immersive-hall__exhibit-media">
          <img
            :src="activeExhibit.imageUrl"
            :alt="activeExhibit.imageAlt || activeExhibit.title"
            @error="handleExhibitImageError"
          >
          <figcaption>{{ activeExhibit.imageCaption }}</figcaption>
        </figure>
        <p>{{ activeExhibit.body }}</p>
        <dl v-if="activeExhibit.meta?.length">
          <div v-for="item in activeExhibit.meta" :key="item.label">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>
      </div>
    </Transition>
  </section>
</template>

<script setup>
import { gsap } from 'gsap'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createCraftHallWorld } from '../scenes/createCraftHallWorld'
import { createGuidePose, createWallGalleryGuidePosition } from '../../shared/hallCameraPresets'

const props = defineProps({
  hall: {
    type: Object,
    default: null
  },
  steps: {
    type: Array,
    default: () => []
  },
  materials: {
    type: Object,
    default: () => ({ all: [], byStep: {}, hasBackendMaterials: false, matchedCount: 0 })
  },
  loading: {
    type: Boolean,
    default: false
  },
  error: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['back'])

const worldElement = ref(null)
const promptElement = ref(null)
const activeTarget = ref(null)
const activeExhibit = ref(null)
const guideActive = ref(false)
const guideIndex = ref(0)
let world = null
let promptTween = null
let exhibitTween = null

const materialStatusText = computed(() => {
  const processImageCount = props.steps.filter((step) => step.imageUrl).length
  if (processImageCount) return `已接入 ${processImageCount} 张工艺步骤图。`
  if (!props.materials?.hasBackendMaterials) return '素材不足时使用程序化工艺样张。'
  return `已挂载 ${props.materials.matchedCount || 0} 组互动素材。`
})

const hudText = computed(() => {
  if (activeExhibit.value) return 'ESC 关闭光幕。'
  if (activeTarget.value) return activeTarget.value.prompt || '查看工艺站点'
  return '沿地面光线靠近装置。'
})

const promptText = computed(() => {
  if (activeExhibit.value) return 'ESC 关闭当前光幕'
  if (activeTarget.value?.prompt) return activeTarget.value.prompt
  if (guideActive.value) return '导览中可按 E 打开展签'
  return '靠近工艺装置'
})

const guideStops = computed(() => {
  const stops = [{
    id: 'craft-core',
    title: '工艺光桌',
    description: '从中央总览八道工序的生成关系。',
    position: [0, 1.62, 2.8],
    yaw: 0,
    pitch: -0.06
  }]
  props.steps.forEach((step, index) => {
    const left = index < 4
    const z = left ? [8.6, 3.9, -0.8, -5.5][index] : [-5.5, -0.8, 3.9, 8.6][index - 4]
    const wallX = left ? -14.55 : 14.55
    stops.push({
      id: `craft-step-${step.id}`,
      title: `${step.index} ${step.title}`,
      description: step.subtitle || step.summary || '查看墙面展签与后端步骤图。',
      position: createWallGalleryGuidePosition({ preset: 'craftGallery', wallX, z }),
      yaw: left ? Math.PI / 2 : -Math.PI / 2,
      pitch: -0.04
    })
  })
  return stops
})

const currentGuideStop = computed(() => guideStops.value[guideIndex.value] || guideStops.value[0])

function closeExhibit() {
  activeExhibit.value = null
  world?.setPaused(false)
}

function focusGuideStop() {
  const stop = currentGuideStop.value
  if (!stop) return
  world?.focusGuideStop(resolveGuideStop(stop))
}

function resolveGuideStop(stop) {
  const isCore = stop.id === 'craft-core'
  const wallX = stop.position?.[0] < 0 ? -14.55 : 14.55
  const target = isCore ? [0, 0.85, 0] : [wallX, 2.0, stop.position?.[2] || 0]
  return {
    ...stop,
    ...createGuidePose({
      preset: 'craftGallery',
      position: stop.position,
      target,
      pitchOffset: -0.02
    })
  }
}

function toggleGuide() {
  guideActive.value = !guideActive.value
  if (guideActive.value) {
    guideIndex.value = 0
    closeExhibit()
    focusGuideStop()
  }
}

function nextGuideStop() {
  guideIndex.value = (guideIndex.value + 1) % guideStops.value.length
  closeExhibit()
  focusGuideStop()
}

function previousGuideStop() {
  guideIndex.value = (guideIndex.value - 1 + guideStops.value.length) % guideStops.value.length
  closeExhibit()
  focusGuideStop()
}

function handleInteract(target) {
  const exhibit = buildExhibit(target)
  if (!exhibit) return
  activeExhibit.value = exhibit
  world?.setPaused(true)
}

function buildExhibit(target) {
  if (!target) return null
  if (target.interactionType === 'craft-core') {
    return {
      kicker: 'CRAFT TABLE',
      title: '工艺光桌',
      body: '光桌叠合皮料、线稿、刀路、镂空孔阵和色彩层，模拟皮影从材料到成品的生成过程。',
      meta: [
        { label: '工序动线', value: props.steps.map((step) => step.title).join(' / ') },
        { label: '当前素材', value: materialStatusText.value }
      ]
    }
  }

  const step = target.step
  if (!step) return null
  const matched = props.materials?.byStep?.[step.id] || []
  const hasStepImage = Boolean(step.imageUrl)
  return {
    kicker: step.kicker,
    title: step.title,
    body: [step.summary, step.detailsContent].filter(Boolean).join('\n\n'),
    imageUrl: step.imageUrl || target.material?.imageUrl || '',
    imageAlt: step.imageTitle || step.title,
    imageCaption: hasStepImage
      ? `${step.index} / 后端 craft-process 步骤图`
      : (target.material?.title || '程序化工艺样张'),
    meta: [
      { label: '工序编号', value: step.index },
      { label: '当前素材', value: hasStepImage ? `后端工艺步骤图${matched.length ? ` + ${matched.length} 组互动素材` : ''}` : '程序化工艺样张' },
      { label: '空间表达', value: getStepSpatialLanguage(step.id) }
    ]
  }
}

function getStepSpatialLanguage(stepId) {
  const map = {
    select: '皮料筛选架、透光环和多块皮料样片。',
    prep: '皮料卷、晾晒架和透光材质纹理。',
    draft: '线稿台、轮廓投影和拓印网格。',
    transfer: '醒皮台、钢针笔、转印网格和扫描光线。',
    carve: '刀具墙、刀路光线和镂空孔阵。',
    paint: '色片墙、透明颜料层和暖色透光。',
    finish: '热压板、熨烫光线和上升蒸汽。',
    assemble: '铆钉节点、关节圆盘和操纵连杆。',
    perform: '小影幕、操纵杆和运动剪影。'
  }
  return map[stepId] || '程序化工艺装置。'
}

function handleExhibitImageError(event) {
  event.currentTarget?.classList.add('is-missing')
}

function animatePromptTarget(target) {
  if (!promptElement.value) return
  promptTween?.kill()
  promptTween = gsap.to(promptElement.value, {
    autoAlpha: target ? 1 : 0.74,
    y: target ? 0 : 8,
    scale: target ? 1 : 0.98,
    duration: 0.24,
    ease: 'power2.out',
    overwrite: true
  })
}

function animateExhibitEnter(element, done) {
  exhibitTween?.kill()
  const content = element.querySelectorAll('span, h2, p, dl > div')
  exhibitTween = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: done
  })
  exhibitTween
    .fromTo(
      element,
      { autoAlpha: 0, y: 28, scaleY: 0.72, filter: 'blur(14px)', transformOrigin: '50% 100%' },
      { autoAlpha: 1, y: 0, scaleY: 1, filter: 'blur(0px)', duration: 0.36 },
      0
    )
    .fromTo(content, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.26, stagger: 0.035 }, 0.12)
}

function animateExhibitLeave(element, done) {
  exhibitTween?.kill()
  exhibitTween = gsap.to(element, {
    autoAlpha: 0,
    y: 18,
    scaleY: 0.84,
    filter: 'blur(10px)',
    transformOrigin: '50% 100%',
    duration: 0.2,
    ease: 'power2.in',
    onComplete: done
  })
}

function handleKeyDown(event) {
  if (event.code === 'KeyE' || String(event.key || '').toLowerCase() === 'e') {
    if (!activeExhibit.value && activeTarget.value) {
      event.preventDefault()
      event.stopPropagation()
      handleInteract(activeTarget.value)
    }
    return
  }

  if (event.code === 'Escape') {
    event.preventDefault()
    if (activeExhibit.value) {
      closeExhibit()
      return
    }
    if (guideActive.value) {
      guideActive.value = false
      return
    }
    emit('back')
  }
}

onMounted(() => {
  world = createCraftHallWorld(worldElement.value, {
    steps: props.steps,
    materialsByStep: props.materials?.byStep || {},
    onActiveChange: (target) => {
      activeTarget.value = target
    },
    onInteract: handleInteract
  })
  document.addEventListener('keydown', handleKeyDown, true)
})

watch(
  () => activeTarget.value?.id || '',
  () => animatePromptTarget(activeTarget.value)
)

watch(
  () => props.steps,
  (value) => {
    world?.updateSteps(value || [])
  },
  { deep: true }
)

watch(
  () => props.materials?.byStep,
  (value) => {
    world?.updateMaterials(value || {})
  },
  { deep: true }
)

watch(
  () => props.steps,
  () => {
    if (guideActive.value) {
      guideIndex.value = Math.min(guideIndex.value, Math.max(guideStops.value.length - 1, 0))
      focusGuideStop()
    }
  },
  { deep: true }
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown, true)
  promptTween?.kill()
  exhibitTween?.kill()
  world?.destroy()
  world = null
})
</script>

<style scoped>
.craft-immersive-hall {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  color: rgba(246, 238, 224, 0.9);
  background: #050403;
}

.craft-immersive-hall__world {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.craft-immersive-hall__world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.craft-immersive-hall__topbar {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.craft-immersive-hall__topbar button,
.craft-immersive-hall__topbar a,
.craft-immersive-hall__exit,
.craft-immersive-hall__exhibit-close {
  min-height: 38px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  color: rgba(244, 199, 111, 0.92);
  text-decoration: none;
  border: 1px solid rgba(244, 199, 111, 0.24);
  background: rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(10px);
  cursor: pointer;
}

.craft-immersive-hall__title {
  position: fixed;
  top: 86px;
  left: clamp(20px, 4vw, 62px);
  z-index: 4;
  width: min(360px, 32vw);
  pointer-events: none;
}

.craft-immersive-hall__title span,
.craft-immersive-hall__hud span,
.craft-immersive-hall__exhibit span {
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.craft-immersive-hall__title h1 {
  margin: 12px 0;
  color: #fff0cf;
  font-size: 52px;
  line-height: 1;
  letter-spacing: 0;
}

.craft-immersive-hall__title p {
  margin: 0;
  color: rgba(246, 238, 224, 0.72);
  line-height: 1.8;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.82);
}

.craft-immersive-hall__hud {
  position: fixed;
  right: clamp(20px, 3vw, 50px);
  top: 88px;
  z-index: 4;
  width: min(280px, 24vw);
  padding: 12px;
  border: 1px solid rgba(244, 199, 111, 0.18);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(14px);
}

.craft-immersive-hall__hud b {
  display: block;
  margin: 8px 0 6px;
  color: #f4c76f;
  font-size: 13px;
}

.craft-immersive-hall__hud p,
.craft-immersive-hall__hud small {
  margin: 0;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.craft-immersive-hall__hud small {
  display: block;
  margin-top: 10px;
}

.craft-immersive-hall__hud small.is-error {
  color: #ffd8c4;
}

.craft-immersive-hall__reticle {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 4;
  width: 68px;
  height: 68px;
  display: grid;
  place-items: center;
  transform: translate(-50%, -42%);
  pointer-events: none;
}

.craft-immersive-hall__reticle::before,
.craft-immersive-hall__reticle::after,
.craft-immersive-hall__reticle span {
  content: '';
  position: absolute;
  border-radius: 50%;
}

.craft-immersive-hall__reticle::before {
  inset: 0;
  border: 1px solid rgba(246, 238, 224, 0.14);
  box-shadow: 0 0 24px rgba(147, 239, 229, 0.12);
}

.craft-immersive-hall__reticle::after {
  inset: 26px;
  background: rgba(244, 199, 111, 0.72);
  box-shadow: 0 0 18px rgba(244, 199, 111, 0.42);
}

.craft-immersive-hall__reticle span {
  width: 1px;
  height: 42px;
  background: rgba(246, 238, 224, 0.22);
}

.craft-immersive-hall__prompt {
  position: fixed;
  left: 50%;
  bottom: 72px;
  z-index: 4;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  color: rgba(246, 238, 224, 0.86);
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(12px);
}

.craft-immersive-hall__prompt.is-active {
  border-color: rgba(244, 199, 111, 0.5);
  box-shadow: 0 0 38px rgba(244, 199, 111, 0.18);
}

.craft-immersive-hall__prompt span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: #1b1208;
  font-weight: 900;
  background: #f4c76f;
}

.craft-immersive-hall__prompt p {
  margin: 0;
}

.craft-immersive-hall__exit {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 5;
}

.craft-immersive-hall__guide {
  position: fixed;
  left: 50%;
  top: 22px;
  z-index: 6;
  width: min(420px, calc(100vw - 42px));
  padding: 12px 14px;
  transform: translateX(-50%);
  color: rgba(246, 238, 224, 0.86);
  border: 1px solid rgba(151, 239, 229, 0.24);
  background:
    linear-gradient(90deg, transparent, rgba(151, 239, 229, 0.08), transparent),
    rgba(0, 0, 0, 0.44);
  box-shadow: 0 0 38px rgba(151, 239, 229, 0.12);
  backdrop-filter: blur(12px);
}

.craft-immersive-hall__guide span {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.craft-immersive-hall__guide b {
  display: block;
  margin: 7px 0 5px;
  color: rgba(244, 199, 111, 0.96);
}

.craft-immersive-hall__guide p {
  margin: 0;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.craft-immersive-hall__guide div {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.craft-immersive-hall__guide button {
  min-height: 30px;
  padding: 0 10px;
  color: rgba(244, 199, 111, 0.92);
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(0, 0, 0, 0.34);
  cursor: pointer;
}

.craft-immersive-hall__guide small {
  color: rgba(151, 239, 229, 0.7);
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
}

.craft-immersive-hall__exhibit {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 8;
  width: min(720px, calc(100vw - 42px));
  max-height: min(680px, calc(100vh - 80px));
  overflow: auto;
  padding: 26px;
  transform: translate(-50%, -50%);
  color: rgba(246, 238, 224, 0.9);
  border: 1px solid rgba(244, 199, 111, 0.28);
  background:
    radial-gradient(circle at 18% 18%, rgba(147, 239, 229, 0.12), transparent 34%),
    rgba(0, 0, 0, 0.7);
  box-shadow: 0 0 72px rgba(244, 199, 111, 0.16);
  backdrop-filter: blur(18px);
}

.craft-immersive-hall__exhibit-close {
  position: absolute;
  right: 18px;
  top: 18px;
}

.craft-immersive-hall__exhibit h2 {
  margin: 14px 0 12px;
  color: #f4c76f;
  font-size: clamp(30px, 5vw, 54px);
  line-height: 1.04;
  letter-spacing: 0;
}

.craft-immersive-hall__exhibit p {
  margin: 0;
  color: rgba(246, 238, 224, 0.76);
  line-height: 1.85;
  white-space: pre-line;
}

.craft-immersive-hall__exhibit-media {
  position: relative;
  margin: 0 0 18px;
  width: min(360px, 100%);
  padding: 8px;
  border: 1px solid rgba(244, 199, 111, 0.18);
  background: rgba(244, 199, 111, 0.055);
  box-shadow: 0 0 32px rgba(244, 199, 111, 0.08);
}

.craft-immersive-hall__exhibit-media::after {
  content: '步骤图加载中';
  position: absolute;
  inset: 8px;
  display: none;
  place-items: center;
  color: rgba(246, 238, 224, 0.62);
  background: rgba(6, 5, 4, 0.76);
}

.craft-immersive-hall__exhibit-media:has(img.is-missing)::after {
  display: grid;
}

.craft-immersive-hall__exhibit-media img {
  display: block;
  width: 100%;
  max-height: 220px;
  object-fit: contain;
  background: rgba(0, 0, 0, 0.36);
}

.craft-immersive-hall__exhibit-media img.is-missing {
  visibility: hidden;
}

.craft-immersive-hall__exhibit-media figcaption {
  margin-top: 8px;
  color: rgba(151, 239, 229, 0.72);
  font-size: 12px;
}

.craft-immersive-hall__exhibit dl {
  margin: 22px 0 0;
  display: grid;
  gap: 12px;
}

.craft-immersive-hall__exhibit dl > div {
  padding-top: 12px;
  border-top: 1px solid rgba(246, 238, 224, 0.1);
}

.craft-immersive-hall__exhibit dt {
  margin-bottom: 5px;
  color: rgba(244, 199, 111, 0.88);
  font-weight: 800;
}

.craft-immersive-hall__exhibit dd {
  margin: 0;
  color: rgba(246, 238, 224, 0.72);
  line-height: 1.7;
}

@media (max-width: 980px) {
  .craft-immersive-hall__title {
    top: 76px;
    left: 16px;
    width: calc(100vw - 32px);
  }

  .craft-immersive-hall__title h1 {
    font-size: 40px;
  }

  .craft-immersive-hall__hud {
    left: 16px;
    right: auto;
    top: auto;
    bottom: 118px;
    width: min(310px, calc(100vw - 32px));
    padding: 12px;
  }

  .craft-immersive-hall__exit {
    display: none;
  }
}
</style>
