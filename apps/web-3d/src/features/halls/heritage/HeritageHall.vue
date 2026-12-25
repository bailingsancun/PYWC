<template>
  <section class="heritage-hall">
    <div ref="worldElement" class="heritage-hall__world"></div>

    <nav class="heritage-hall__topbar" aria-label="展厅导航">
      <RouterLink to="/gallery">返回主展馆</RouterLink>
      <button type="button" @click="toggleGuide">{{ guideActive ? '退出导览' : '导览模式' }}</button>
    </nav>

    <header class="heritage-hall__title">
      <span>LIVING HERITAGE COURTYARD</span>
      <h1>非遗传承庭院</h1>
      <p>围绕活态传承台展开人物、谱系、保护、教学、演出和传播六个节点。</p>
    </header>

    <aside class="heritage-hall__hud">
      <span>HERITAGE INPUT</span>
      <b>WASD 移动 / 鼠标转向 / E 交互</b>
      <p>{{ hudText }}</p>
      <small>6 个传承节点 + 中央活态传承台，独立 3D 空间已接入。</small>
    </aside>

    <div class="heritage-hall__reticle" aria-hidden="true">
      <span></span>
    </div>

    <div class="heritage-hall__prompt" :class="{ 'is-active': Boolean(activeTarget) }">
      <span>E</span>
      <p>{{ promptText }}</p>
    </div>

    <button type="button" class="heritage-hall__exit" @click="$router.push('/gallery')">ESC / 返回主展馆</button>

    <aside v-if="guideActive" class="heritage-hall__guide">
      <span>INHERITANCE GUIDE</span>
      <b>{{ currentGuideStop.title }}</b>
      <p>{{ currentGuideStop.description }}</p>
      <div>
        <button type="button" @click="previousGuideStop">上一站</button>
        <small>{{ guideIndex + 1 }} / {{ guideStops.length }}</small>
        <button type="button" @click="nextGuideStop">下一站</button>
      </div>
    </aside>

    <Transition :css="false" @enter="animateDetailEnter" @leave="animateDetailLeave">
      <div v-if="activeDetail" class="heritage-hall__detail" role="dialog" aria-modal="true">
        <button type="button" class="heritage-hall__detail-close" @click="closeDetail">关闭</button>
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
import { createHeritageHallWorld, heritageStations } from './scenes/createHeritageHallWorld'

const worldElement = ref(null)
const activeTarget = ref(null)
const activeDetail = ref(null)
const guideActive = ref(false)
const guideIndex = ref(0)
let world = null
let detailTween = null

const guideStops = [
  {
    id: 'heritage-core',
    title: '00 / 活态传承台',
    description: '中央圆台把人、技艺、保护机制和当代传播汇合成一个仍在运行的传承现场。',
    position: [0, 1.62, 2.45],
    target: [0, 1.24, 0.15]
  },
  ...heritageStations.map((station) => ({
    id: station.id,
    title: `${station.index} / ${station.title}`,
    description: station.body,
    position: station.guide,
    target: station.target
  }))
]

const currentGuideStop = computed(() => guideStops[guideIndex.value] || guideStops[0])
const hudText = computed(() => {
  if (activeTarget.value?.interactionType === 'heritage-core') return activeTarget.value.prompt || '按 E 查看活态传承台。'
  if (activeTarget.value?.interactionType === 'heritage-station') return activeTarget.value.prompt || '按 E 打开传承节点。'
  if (guideActive.value) return '导览会按庭院动线带你依次观看传承节点。'
  return '沿地面藤蔓光线移动，靠近中央传承台或周围节点。'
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
    pitchOffset: -0.01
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
      { autoAlpha: 0, y: 28, scale: 0.94, filter: 'blur(16px)', transformOrigin: '50% 100%' },
      { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.34 },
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
    scale: 0.96,
    filter: 'blur(10px)',
    duration: 0.22,
    ease: 'power2.in',
    onComplete: done
  })
}

onMounted(() => {
  world = createHeritageHallWorld(worldElement.value, {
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
.heritage-hall {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  color: rgba(245, 239, 222, 0.9);
  background: #040604;
}

.heritage-hall__world {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.heritage-hall__world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.heritage-hall__topbar {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.heritage-hall__topbar a,
.heritage-hall__topbar button,
.heritage-hall__exit,
.heritage-hall__guide button,
.heritage-hall__detail-close {
  min-height: 38px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  color: rgba(166, 226, 138, 0.94);
  text-decoration: none;
  border: 1px solid rgba(166, 226, 138, 0.28);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(10px);
  cursor: pointer;
}

.heritage-hall__title {
  position: fixed;
  top: 92px;
  left: clamp(20px, 4vw, 62px);
  z-index: 4;
  width: min(440px, 36vw);
  pointer-events: none;
}

.heritage-hall__title span,
.heritage-hall__hud span,
.heritage-hall__guide span,
.heritage-hall__detail span {
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(244, 199, 111, 0.82);
}

.heritage-hall__title h1 {
  margin: 12px 0;
  color: #e8ffd6;
  font-size: 56px;
  line-height: 1;
  letter-spacing: 0;
  text-shadow: 0 3px 22px rgba(0, 0, 0, 0.72);
}

.heritage-hall__title p {
  margin: 0;
  color: rgba(245, 239, 222, 0.74);
  line-height: 1.75;
  overflow-wrap: anywhere;
  word-break: break-all;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.82);
}

.heritage-hall__hud {
  position: fixed;
  right: clamp(20px, 3vw, 50px);
  top: 88px;
  z-index: 4;
  width: min(326px, 28vw);
  padding: 14px;
  border: 1px solid rgba(244, 199, 111, 0.2);
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(14px);
}

.heritage-hall__hud b {
  display: block;
  margin: 8px 0 6px;
  color: #a6e28a;
  font-size: 13px;
}

.heritage-hall__hud p,
.heritage-hall__hud small,
.heritage-hall__guide p {
  margin: 0;
  color: rgba(245, 239, 222, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.heritage-hall__hud small {
  display: block;
  margin-top: 10px;
}

.heritage-hall__reticle {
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

.heritage-hall__reticle::before,
.heritage-hall__reticle::after,
.heritage-hall__reticle span {
  content: '';
  position: absolute;
  border-radius: 50%;
}

.heritage-hall__reticle::before {
  inset: 0;
  border: 1px solid rgba(245, 239, 222, 0.14);
  box-shadow: 0 0 24px rgba(166, 226, 138, 0.16);
}

.heritage-hall__reticle::after {
  inset: 26px;
  background: rgba(166, 226, 138, 0.76);
  box-shadow: 0 0 18px rgba(166, 226, 138, 0.42);
}

.heritage-hall__reticle span {
  width: 1px;
  height: 42px;
  background: rgba(245, 239, 222, 0.24);
}

.heritage-hall__prompt {
  position: fixed;
  left: 50%;
  bottom: 72px;
  z-index: 4;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  color: rgba(245, 239, 222, 0.86);
  border: 1px solid rgba(166, 226, 138, 0.24);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(12px);
}

.heritage-hall__prompt.is-active {
  border-color: rgba(166, 226, 138, 0.56);
  box-shadow: 0 0 38px rgba(166, 226, 138, 0.18);
}

.heritage-hall__prompt span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: #10200d;
  font-weight: 900;
  background: #a6e28a;
}

.heritage-hall__prompt p {
  margin: 0;
}

.heritage-hall__exit {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 5;
}

.heritage-hall__guide {
  position: fixed;
  left: 50%;
  top: 22px;
  z-index: 6;
  width: min(440px, calc(100vw - 42px));
  padding: 12px 14px;
  transform: translateX(-50%);
  color: rgba(245, 239, 222, 0.86);
  border: 1px solid rgba(166, 226, 138, 0.3);
  background:
    linear-gradient(90deg, transparent, rgba(166, 226, 138, 0.1), transparent),
    rgba(0, 0, 0, 0.46);
  box-shadow: 0 0 38px rgba(166, 226, 138, 0.14);
  backdrop-filter: blur(12px);
}

.heritage-hall__guide b {
  display: block;
  margin: 7px 0 5px;
  color: rgba(166, 226, 138, 0.98);
}

.heritage-hall__guide div {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.heritage-hall__guide button {
  min-height: 30px;
  padding: 0 10px;
}

.heritage-hall__guide small {
  color: rgba(244, 199, 111, 0.72);
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
}

.heritage-hall__detail {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 8;
  width: min(720px, calc(100vw - 42px));
  max-height: min(680px, calc(100vh - 80px));
  overflow: auto;
  padding: 26px;
  transform: translate(-50%, -50%);
  color: rgba(245, 239, 222, 0.9);
  border: 1px solid rgba(166, 226, 138, 0.34);
  background:
    linear-gradient(135deg, rgba(166, 226, 138, 0.12), transparent 34%, rgba(244, 199, 111, 0.08)),
    rgba(0, 0, 0, 0.74);
  box-shadow: 0 0 72px rgba(166, 226, 138, 0.18);
  backdrop-filter: blur(18px);
  will-change: transform, opacity, filter;
}

.heritage-hall__detail-close {
  position: absolute;
  right: 18px;
  top: 18px;
}

.heritage-hall__detail h2 {
  margin: 14px 0 12px;
  color: #a6e28a;
  font-size: clamp(30px, 5vw, 52px);
  line-height: 1.04;
  letter-spacing: 0;
}

.heritage-hall__detail p {
  margin: 0;
  white-space: pre-line;
  color: rgba(245, 239, 222, 0.78);
  line-height: 1.85;
}

.heritage-hall__detail dl {
  margin: 22px 0 0;
  display: grid;
  gap: 12px;
}

.heritage-hall__detail dl > div {
  padding-top: 12px;
  border-top: 1px solid rgba(245, 239, 222, 0.1);
}

.heritage-hall__detail dt {
  margin-bottom: 5px;
  color: rgba(244, 199, 111, 0.9);
  font-weight: 800;
}

.heritage-hall__detail dd {
  margin: 0;
  color: rgba(245, 239, 222, 0.72);
  line-height: 1.7;
}

@media (max-width: 980px) {
  .heritage-hall__title {
    top: 76px;
    left: 16px;
    width: calc(100vw - 32px);
  }

  .heritage-hall__title h1 {
    font-size: 40px;
  }

  .heritage-hall__hud {
    left: 16px;
    right: auto;
    top: auto;
    bottom: 118px;
    width: min(312px, calc(100vw - 32px));
    padding: 12px;
  }

  .heritage-hall__exit {
    display: none;
  }
}
</style>
