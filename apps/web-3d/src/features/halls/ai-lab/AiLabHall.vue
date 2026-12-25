<template>
  <section class="ai-lab-hall">
    <div ref="worldElement" class="ai-lab-hall__world"></div>

    <nav class="ai-lab-hall__topbar" aria-label="展厅导航">
      <RouterLink to="/gallery">返回主展馆</RouterLink>
      <button type="button" @click="toggleGuide">{{ guideActive ? '退出导览' : '导览模式' }}</button>
    </nav>

    <header class="ai-lab-hall__title">
      <span>GENERATIVE CO-CREATION LAB</span>
      <h1>AI 创新实验舱</h1>
      <p>以提示词、图像、动作、绑定、版本和审核构成一圈可漫游的数字共创流程。</p>
    </header>

    <aside class="ai-lab-hall__hud">
      <span>LAB INPUT</span>
      <b>WASD 移动 / 鼠标转向 / E 交互</b>
      <p>{{ hudText }}</p>
      <small>6 个实验舱 + 中央生成核心，当前为前端空间化原型，不改后端。</small>
    </aside>

    <div class="ai-lab-hall__reticle" aria-hidden="true">
      <span></span>
    </div>

    <div class="ai-lab-hall__prompt" :class="{ 'is-active': Boolean(activeTarget) }">
      <span>E</span>
      <p>{{ promptText }}</p>
    </div>

    <button type="button" class="ai-lab-hall__exit" @click="$router.push('/gallery')">ESC / 返回主展馆</button>

    <aside v-if="guideActive" class="ai-lab-hall__guide">
      <span>LAB GUIDE</span>
      <b>{{ currentGuideStop.title }}</b>
      <p>{{ currentGuideStop.description }}</p>
      <div>
        <button type="button" @click="previousGuideStop">上一站</button>
        <small>{{ guideIndex + 1 }} / {{ guideStops.length }}</small>
        <button type="button" @click="nextGuideStop">下一站</button>
      </div>
    </aside>

    <Transition :css="false" @enter="animateDetailEnter" @leave="animateDetailLeave">
      <div v-if="activeDetail" class="ai-lab-hall__detail" role="dialog" aria-modal="true">
        <button type="button" class="ai-lab-hall__detail-close" @click="closeDetail">关闭</button>
        <span>{{ activeDetail.kicker }}</span>
        <h2>{{ activeDetail.title }}</h2>
        <p>{{ activeDetail.body }}</p>
        <dl v-if="activeDetail.meta?.length">
          <div v-for="item in activeDetail.meta" :key="item.label">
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { createGuidePose } from '../shared/hallCameraPresets'
import { aiLabStations, createAiLabHallWorld } from './scenes/createAiLabHallWorld'

const worldElement = ref(null)
const activeTarget = ref(null)
const activeDetail = ref(null)
const guideActive = ref(false)
const guideIndex = ref(0)
let world = null
let detailTween = null

const guideStops = [
  {
    id: 'ai-core',
    title: '00 / 共创计算核心',
    description: '中央生成核心把六个实验舱串成闭环，用来展示 AI 共创从意图到发布的完整流程。',
    position: [0, 1.62, 2.55],
    target: [0, 1.26, 0]
  },
  ...aiLabStations.map((station) => ({
    id: station.id,
    title: `${station.index} / ${station.title}`,
    description: station.body,
    position: station.guide,
    target: station.target
  }))
]

const currentGuideStop = computed(() => guideStops[guideIndex.value] || guideStops[0])
const hudText = computed(() => {
  if (activeTarget.value?.interactionType === 'ai-core') return activeTarget.value.prompt || '按 E 查看共创核心。'
  if (activeTarget.value?.interactionType === 'ai-station') return activeTarget.value.prompt || '按 E 打开实验舱说明。'
  if (guideActive.value) return '导览会沿环形流程依次展示每个实验舱。'
  return '沿地面蓝粉光环移动，靠近中央核心或任一实验舱。'
})
const promptText = computed(() => {
  if (activeDetail.value) return 'ESC 关闭当前光幕'
  if (activeTarget.value?.prompt) return activeTarget.value.prompt
  return '靠近展项'
})

function handleWorldInteract(target) {
  if (!target?.detail) return
  activeDetail.value = target.detail
  world?.setPaused(true)
}

function closeDetail() {
  activeDetail.value = null
  world?.setPaused(false)
}

function resolveGuideStop(stop) {
  return createGuidePose({
    preset: 'wallGallery',
    position: stop.position,
    target: stop.target,
    pitchOffset: -0.012
  })
}

function focusGuideStop() {
  const stop = currentGuideStop.value
  if (!stop) return
  world?.focusGuideStop(resolveGuideStop(stop))
}

function toggleGuide() {
  guideActive.value = !guideActive.value
  if (guideActive.value) {
    guideIndex.value = 0
    closeDetail()
    nextTick(focusGuideStop)
  }
}

function nextGuideStop() {
  guideIndex.value = (guideIndex.value + 1) % guideStops.length
  closeDetail()
  focusGuideStop()
}

function previousGuideStop() {
  guideIndex.value = (guideIndex.value - 1 + guideStops.length) % guideStops.length
  closeDetail()
  focusGuideStop()
}

function handleKeyDown(event) {
  if (event.code !== 'Escape') return
  if (activeDetail.value) {
    event.preventDefault()
    closeDetail()
    return
  }
  if (guideActive.value) {
    event.preventDefault()
    guideActive.value = false
  }
}

function animateDetailEnter(element, done) {
  detailTween?.kill()
  const content = element.querySelectorAll('span, h2, p, dl > div')
  detailTween = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: done
  })
  detailTween
    .fromTo(
      element,
      { autoAlpha: 0, y: 28, scaleY: 0.76, filter: 'blur(16px)', transformOrigin: '50% 100%' },
      { autoAlpha: 1, y: 0, scaleY: 1, filter: 'blur(0px)', duration: 0.34 },
      0
    )
    .fromTo(
      content,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.28, stagger: 0.035 },
      0.12
    )
}

function animateDetailLeave(element, done) {
  detailTween?.kill()
  detailTween = gsap.to(element, {
    autoAlpha: 0,
    y: 18,
    scaleY: 0.84,
    filter: 'blur(10px)',
    transformOrigin: '50% 100%',
    duration: 0.22,
    ease: 'power2.in',
    onComplete: done
  })
}

onMounted(() => {
  world = createAiLabHallWorld(worldElement.value, {
    onActiveChange: (target) => {
      activeTarget.value = target
    },
    onInteract: handleWorldInteract
  })
  document.addEventListener('keydown', handleKeyDown, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown, true)
  detailTween?.kill()
  world?.destroy()
  world = null
})
</script>

<style scoped>
.ai-lab-hall {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  color: rgba(232, 246, 255, 0.9);
  background: #02050a;
}

.ai-lab-hall__world {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.ai-lab-hall__world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.ai-lab-hall__topbar {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.ai-lab-hall__topbar a,
.ai-lab-hall__topbar button,
.ai-lab-hall__exit,
.ai-lab-hall__guide button,
.ai-lab-hall__detail-close {
  min-height: 38px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  color: rgba(140, 201, 255, 0.94);
  text-decoration: none;
  border: 1px solid rgba(140, 201, 255, 0.28);
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(10px);
  cursor: pointer;
}

.ai-lab-hall__title {
  position: fixed;
  top: 92px;
  left: clamp(20px, 4vw, 62px);
  z-index: 4;
  width: min(456px, 37vw);
  pointer-events: none;
}

.ai-lab-hall__title span,
.ai-lab-hall__hud span,
.ai-lab-hall__guide span,
.ai-lab-hall__detail span {
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(255, 124, 177, 0.86);
}

.ai-lab-hall__title h1 {
  margin: 12px 0;
  color: #d9f0ff;
  font-size: 56px;
  line-height: 1;
  letter-spacing: 0;
  text-shadow: 0 3px 22px rgba(0, 0, 0, 0.72);
}

.ai-lab-hall__title p {
  margin: 0;
  color: rgba(232, 246, 255, 0.72);
  line-height: 1.75;
  overflow-wrap: anywhere;
  word-break: break-all;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.82);
}

.ai-lab-hall__hud {
  position: fixed;
  right: clamp(20px, 3vw, 50px);
  top: 88px;
  z-index: 4;
  width: min(336px, 28vw);
  padding: 14px;
  border: 1px solid rgba(140, 201, 255, 0.2);
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(14px);
}

.ai-lab-hall__hud b {
  display: block;
  margin: 8px 0 6px;
  color: #8cc9ff;
  font-size: 13px;
}

.ai-lab-hall__hud p,
.ai-lab-hall__hud small,
.ai-lab-hall__guide p {
  margin: 0;
  color: rgba(232, 246, 255, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.ai-lab-hall__hud small {
  display: block;
  margin-top: 10px;
}

.ai-lab-hall__reticle {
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

.ai-lab-hall__reticle::before,
.ai-lab-hall__reticle::after,
.ai-lab-hall__reticle span {
  content: '';
  position: absolute;
  border-radius: 50%;
}

.ai-lab-hall__reticle::before {
  inset: 0;
  border: 1px solid rgba(232, 246, 255, 0.14);
  box-shadow: 0 0 24px rgba(140, 201, 255, 0.16);
}

.ai-lab-hall__reticle::after {
  inset: 26px;
  background: rgba(140, 201, 255, 0.78);
  box-shadow: 0 0 18px rgba(140, 201, 255, 0.42);
}

.ai-lab-hall__reticle span {
  width: 1px;
  height: 42px;
  background: rgba(232, 246, 255, 0.24);
}

.ai-lab-hall__prompt {
  position: fixed;
  left: 50%;
  bottom: 72px;
  z-index: 4;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  color: rgba(232, 246, 255, 0.86);
  border: 1px solid rgba(140, 201, 255, 0.24);
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(12px);
}

.ai-lab-hall__prompt.is-active {
  border-color: rgba(255, 124, 177, 0.58);
  box-shadow: 0 0 38px rgba(255, 124, 177, 0.18);
}

.ai-lab-hall__prompt span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: #06101b;
  font-weight: 900;
  background: #8cc9ff;
}

.ai-lab-hall__prompt p {
  margin: 0;
}

.ai-lab-hall__exit {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 5;
}

.ai-lab-hall__guide {
  position: fixed;
  left: 50%;
  top: 22px;
  z-index: 6;
  width: min(440px, calc(100vw - 42px));
  padding: 12px 14px;
  transform: translateX(-50%);
  color: rgba(232, 246, 255, 0.86);
  border: 1px solid rgba(140, 201, 255, 0.3);
  background:
    linear-gradient(90deg, transparent, rgba(140, 201, 255, 0.1), transparent),
    rgba(0, 0, 0, 0.48);
  box-shadow: 0 0 38px rgba(140, 201, 255, 0.14);
  backdrop-filter: blur(12px);
}

.ai-lab-hall__guide b {
  display: block;
  margin: 7px 0 5px;
  color: rgba(140, 201, 255, 0.98);
}

.ai-lab-hall__guide div {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ai-lab-hall__guide button {
  min-height: 30px;
  padding: 0 10px;
}

.ai-lab-hall__guide small {
  color: rgba(255, 124, 177, 0.76);
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
}

.ai-lab-hall__detail {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 8;
  width: min(720px, calc(100vw - 42px));
  max-height: min(680px, calc(100vh - 80px));
  overflow: auto;
  padding: 26px;
  transform: translate(-50%, -50%);
  color: rgba(232, 246, 255, 0.9);
  border: 1px solid rgba(140, 201, 255, 0.34);
  background:
    linear-gradient(135deg, rgba(140, 201, 255, 0.14), transparent 32%, rgba(255, 124, 177, 0.1)),
    rgba(0, 0, 0, 0.76);
  box-shadow: 0 0 76px rgba(140, 201, 255, 0.18);
  backdrop-filter: blur(18px);
  will-change: transform, opacity, filter;
}

.ai-lab-hall__detail-close {
  position: absolute;
  right: 18px;
  top: 18px;
}

.ai-lab-hall__detail h2 {
  margin: 14px 0 12px;
  color: #8cc9ff;
  font-size: clamp(30px, 5vw, 52px);
  line-height: 1.04;
  letter-spacing: 0;
}

.ai-lab-hall__detail p {
  margin: 0;
  white-space: pre-line;
  color: rgba(232, 246, 255, 0.78);
  line-height: 1.85;
}

.ai-lab-hall__detail dl {
  margin: 22px 0 0;
  display: grid;
  gap: 12px;
}

.ai-lab-hall__detail dl > div {
  padding-top: 12px;
  border-top: 1px solid rgba(232, 246, 255, 0.1);
}

.ai-lab-hall__detail dt {
  margin-bottom: 5px;
  color: rgba(255, 124, 177, 0.9);
  font-weight: 800;
}

.ai-lab-hall__detail dd {
  margin: 0;
  color: rgba(232, 246, 255, 0.72);
  line-height: 1.7;
}

@media (max-width: 980px) {
  .ai-lab-hall__title {
    top: 76px;
    left: 16px;
    width: calc(100vw - 32px);
  }

  .ai-lab-hall__title h1 {
    font-size: 40px;
  }

  .ai-lab-hall__hud {
    left: 16px;
    right: auto;
    top: auto;
    bottom: 156px;
    width: min(312px, calc(100vw - 32px));
    padding: 12px;
  }

  .ai-lab-hall__exit {
    display: none;
  }
}
</style>
