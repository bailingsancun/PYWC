<template>
  <section class="character-hall" :class="{ 'is-guiding': guideActive }">
    <div ref="worldElement" class="character-hall__world"></div>

    <div class="character-hall__topbar">
      <button type="button" @click="$emit('back')">返回主展馆</button>
      <button type="button" @click="toggleGuide">{{ guideActive ? '退出导览' : '导览模式' }}</button>
    </div>

    <div v-if="loading && !categories.length" class="character-hall__state">图鉴灯箱同步中</div>
    <div v-else-if="error" class="character-hall__notice">{{ error }}</div>

    <header class="character-hall__title">
      <span>CHARACTER CATALOG</span>
      <h1>角色图鉴</h1>
      <p>{{ titleSummary }}</p>
    </header>

    <div class="character-hall__reticle" aria-hidden="true">
      <span></span>
    </div>

    <aside class="character-hall__hud">
      <span>IMMERSIVE INPUT</span>
      <b>WASD 移动 / 鼠标转向 / E 交互</b>
      <p>{{ hudText }}</p>
      <small>{{ dataSummary }}</small>
    </aside>

    <div class="character-hall__prompt" :class="{ 'is-active': Boolean(activeTarget) }">
      <span>E</span>
      <p>{{ promptText }}</p>
    </div>

    <button type="button" class="character-hall__exit" @click="$emit('back')">ESC / 返回主展馆</button>

    <aside v-if="guideActive" class="character-hall__guide">
      <span>CHARACTER TOUR</span>
      <b>{{ currentGuideStop?.title }}</b>
      <p>{{ currentGuideStop?.description }}</p>
      <div>
        <button type="button" @click="previousGuideStop">上一站</button>
        <small>{{ guideIndex + 1 }} / {{ guideStops.length }}</small>
        <button type="button" @click="nextGuideStop">下一站</button>
      </div>
    </aside>

    <Transition name="character-exhibit">
      <div v-if="activeExhibit" class="character-hall__exhibit" role="dialog" aria-modal="true">
        <button type="button" class="character-hall__exhibit-close" @click="closeExhibit">关闭</button>
        <span>{{ activeExhibit.kicker }}</span>
        <h2>{{ activeExhibit.title }}</h2>
        <img v-if="activeExhibit.imageUrl" :src="activeExhibit.imageUrl" :alt="activeExhibit.title" />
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fallbackPuppetCategories } from '../api/charactersHall.api'
import { createCharactersHallWorld } from '../scenes/createCharactersHallWorld'
import { createGuidePose } from '../../shared/hallCameraPresets'

const props = defineProps({
  hall: {
    type: Object,
    required: true
  },
  categories: {
    type: Array,
    default: () => []
  },
  materials: {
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
  }
})

const emit = defineEmits(['back'])

const worldElement = ref(null)
const activeTarget = ref(null)
const activeExhibit = ref(null)
const guideActive = ref(false)
const guideIndex = ref(0)
let world = null

const displayCategories = computed(() => (
  props.categories.length ? props.categories : fallbackPuppetCategories
))

const titleSummary = computed(() => {
  const count = props.categories.length
  if (count) return `已接入 ${count} 个图鉴分类，中央检视台会随靠近展项切换。`
  return '后端分类暂不可用时，展厅以占位灯箱保留图鉴馆结构。'
})

const dataSummary = computed(() => {
  const categoryCount = props.categories.length
  const imageCount = props.categories.reduce((total, category) => total + (category.images?.length || 0), 0)
  const materialCount = props.materials.length
  if (!categoryCount && !materialCount) return '当前使用程序化占位灯箱。'
  return `图鉴分类 ${categoryCount} 个 / 分类图片 ${imageCount} 张 / 拓展素材 ${materialCount} 张`
})

const hudText = computed(() => {
  if (activeTarget.value?.prompt) return activeTarget.value.prompt
  if (guideActive.value) return '导览中可按 E 打开当前站点详情光幕。'
  return '靠近中央检视台、分类灯箱或拓展素材墙，按 E 查看详情。'
})

const promptText = computed(() => {
  if (activeExhibit.value) return 'ESC 关闭当前光幕'
  if (activeTarget.value?.prompt) return activeTarget.value.prompt
  return '靠近图鉴展项'
})

const guideStops = computed(() => [
  {
    id: 'overview',
    title: '总览 / 影人检视台',
    description: '从中央检视台理解角色、道具和布景图鉴的空间结构。',
    position: [0, 1.62, 6.6],
    yaw: 0,
    pitch: -0.08
  },
  {
    id: 'head-piece',
    title: '头茬',
    description: '观察皮影人物头像、脸谱和角色身份的程式化表达。',
    position: [-13.35, 1.62, 8.2],
    yaw: Math.PI / 2,
    pitch: -0.04
  },
  {
    id: 'body-piece',
    title: '影身',
    description: '查看躯干、服饰纹样和关节结构如何支撑人物表演。',
    position: [-13.35, 1.62, -2.0],
    yaw: Math.PI / 2,
    pitch: -0.04
  },
  {
    id: 'cloud-prop',
    title: '云朵子',
    description: '查看神怪角色腾云驾雾的道具造型和浪漫想象。',
    position: [13.35, 1.62, 8.0],
    yaw: -Math.PI / 2,
    pitch: -0.04
  },
  {
    id: 'props',
    title: '道具与布景',
    description: '对比桌椅、衬景等舞台元素如何构建皮影戏空间。',
    position: [13.35, 1.62, -6.7],
    yaw: -Math.PI / 2,
    pitch: -0.04
  },
  {
    id: 'material-wall',
    title: '拓展素材墙',
    description: '浏览互动素材池中的影偶、道具和地域皮影补充样本。',
    position: [0, 1.62, -13.1],
    yaw: Math.PI,
    pitch: -0.04
  }
])

const currentGuideStop = computed(() => guideStops.value[guideIndex.value] || guideStops.value[0])

const characterGuideTargets = {
  overview: [0, 0.95, 4.25],
  'head-piece': [-17.48, 2.18, 8.2],
  'body-piece': [-17.48, 2.18, -2.0],
  'cloud-prop': [17.48, 2.18, 8.0],
  props: [17.48, 2.18, -6.7],
  'material-wall': [0, 2.28, -17.4]
}

function getCategoryCover(category = {}) {
  return category.coverFullUrl || category.images?.[0]?.fullUrl || ''
}

function buildExhibit(target) {
  if (!target) return null

  if (target.interactionType === 'overview') {
    return {
      kicker: 'CATALOG OVERVIEW',
      title: '角色图鉴馆',
      imageUrl: getCategoryCover(displayCategories.value[0]),
      body: '这里把皮影人物构件、道具和布景从普通列表转化为空间灯箱。中央检视台用于聚焦当前分类，墙面灯箱用于阅读真实后端图鉴素材。',
      meta: [
        { label: '图鉴分类', value: `${props.categories.length || 0} 个` },
        { label: '拓展素材', value: `${props.materials.length || 0} 张` }
      ]
    }
  }

  if (target.interactionType === 'category') {
    const category = target.category || {}
    const imageCount = Array.isArray(category.images) ? category.images.length : 0
    return {
      kicker: 'PUPPET CATEGORY',
      title: category.title || '图鉴分类',
      imageUrl: getCategoryCover(category),
      body: category.fullDescription || category.summary || '该分类说明正在整理中。',
      meta: [
        { label: '副标题', value: category.subtitle || '暂无' },
        { label: '图片数量', value: `${imageCount} 张` },
        { label: '数据来源', value: category.sourceType === 'fallback' ? '程序化占位' : 'puppet-categories' }
      ]
    }
  }

  if (target.interactionType === 'material-wall') {
    const materials = Array.isArray(target.materials) ? target.materials : props.materials
    const preview = materials[0] || {}
    return {
      kicker: 'MATERIAL WALL',
      title: '拓展素材墙',
      imageUrl: preview.imageFullUrl,
      body: '这里集中展示互动素材池中的影偶、道具和地域皮影补充样本。第一版先作为图鉴馆的侧向素材索引，后续可以再拆成可筛选的专题墙或局部检视台。',
      meta: [
        { label: '展示素材', value: `${materials.length || 0} 张` },
        { label: '主要来源', value: 'interactive-materials' },
        { label: '交互方式', value: '整墙总览' }
      ]
    }
  }

  if (target.interactionType === 'material') {
    const material = target.material || {}
    return {
      kicker: 'MATERIAL WALL',
      title: material.title || material.name || '拓展素材',
      imageUrl: material.imageFullUrl,
      body: material.description || '该拓展素材来自互动素材池，第一版只作为图鉴馆的补充样本。',
      meta: [
        { label: '分类', value: material.category || 'material' },
        { label: '地区/标签', value: material.region || material.tag || '暂无' },
        { label: '数据来源', value: 'interactive-materials' }
      ]
    }
  }

  return null
}

function handleWorldInteract(target) {
  const exhibit = buildExhibit(target)
  if (!exhibit) return
  activeExhibit.value = exhibit
  world?.setPaused(true)
}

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
  const target = characterGuideTargets[stop.id]
  if (!target) return stop
  return {
    ...stop,
    ...createGuidePose({
      preset: 'characterGallery',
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

function handleKeyDown(event) {
  if (event.code !== 'Escape') return
  event.preventDefault()
  if (activeExhibit.value) {
    closeExhibit()
    return
  }
  emit('back')
}

onMounted(async () => {
  await nextTick()
  if (!worldElement.value) return
  world = createCharactersHallWorld(worldElement.value, {
    categories: displayCategories.value,
    materials: props.materials,
    onActiveChange: (target) => {
      activeTarget.value = target
    },
    onInteract: handleWorldInteract
  })
  document.addEventListener('keydown', handleKeyDown, true)
})

watch(displayCategories, (categories) => {
  world?.updateCategories(categories)
})

watch(
  () => props.materials,
  (materials) => {
    world?.updateMaterials(materials)
  }
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown, true)
  world?.destroy()
  world = null
})
</script>

<style scoped>
.character-hall {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  color: #f8ead2;
  background: #040403;
}

.character-hall__world {
  position: absolute;
  inset: 0;
}

.character-hall__topbar,
.character-hall__title,
.character-hall__hud,
.character-hall__prompt,
.character-hall__exit,
.character-hall__guide,
.character-hall__state,
.character-hall__notice,
.character-hall__exhibit {
  position: absolute;
  z-index: 2;
}

.character-hall__topbar {
  top: 22px;
  left: 22px;
  display: flex;
  gap: 10px;
}

.character-hall button,
.character-hall__topbar button {
  border: 1px solid rgba(244, 199, 111, 0.35);
  color: #f8ead2;
  background: rgba(10, 7, 5, 0.66);
  padding: 10px 14px;
  font: inherit;
  cursor: pointer;
}

.character-hall button:hover {
  border-color: rgba(244, 199, 111, 0.78);
  background: rgba(42, 29, 18, 0.82);
}

.character-hall__title {
  top: 92px;
  left: 52px;
  width: min(420px, calc(100vw - 96px));
  pointer-events: none;
  transition: opacity 0.22s ease, transform 0.22s ease;
  transform-origin: left top;
}

.character-hall__title span,
.character-hall__hud span,
.character-hall__guide span,
.character-hall__exhibit > span {
  display: block;
  color: #93efe5;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0;
}

.character-hall__title h1 {
  margin: 8px 0 10px;
  font-size: clamp(42px, 7vw, 82px);
  line-height: 0.96;
  letter-spacing: 0;
}

.character-hall__title p,
.character-hall__hud p,
.character-hall__guide p {
  margin: 0;
  color: rgba(248, 234, 210, 0.82);
  line-height: 1.7;
}

.character-hall.is-guiding .character-hall__title {
  opacity: 0.34;
  transform: scale(0.72);
}

.character-hall__hud {
  top: 88px;
  right: 36px;
  width: min(350px, calc(100vw - 72px));
  padding: 22px;
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(7, 6, 4, 0.58);
  backdrop-filter: blur(8px);
}

.character-hall__hud b {
  display: block;
  margin: 8px 0 10px;
  color: #f4c76f;
}

.character-hall__hud small {
  display: block;
  margin-top: 12px;
  color: rgba(147, 239, 229, 0.82);
  line-height: 1.6;
}

.character-hall__reticle {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.character-hall__reticle span {
  width: 13px;
  height: 13px;
  border: 1px solid rgba(244, 199, 111, 0.72);
  border-radius: 50%;
  box-shadow: 0 0 18px rgba(244, 199, 111, 0.45);
}

.character-hall__prompt {
  left: 50%;
  bottom: 38px;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 280px;
  max-width: min(480px, calc(100vw - 48px));
  padding: 14px 18px;
  transform: translateX(-50%);
  border: 1px solid rgba(244, 199, 111, 0.28);
  background: rgba(9, 6, 4, 0.72);
  opacity: 0.78;
  pointer-events: none;
}

.character-hall__prompt.is-active {
  border-color: rgba(244, 199, 111, 0.78);
  opacity: 1;
}

.character-hall__prompt span {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  color: #140b05;
  background: #f4c76f;
  font-weight: 900;
}

.character-hall__prompt p {
  margin: 0;
}

.character-hall__exit {
  right: 24px;
  bottom: 24px;
}

.character-hall__state,
.character-hall__notice {
  top: 26px;
  left: 50%;
  transform: translateX(-50%);
  padding: 12px 18px;
  border: 1px solid rgba(244, 199, 111, 0.28);
  background: rgba(7, 6, 4, 0.72);
}

.character-hall__notice {
  color: #f4c76f;
}

.character-hall__guide {
  top: 42px;
  left: 50%;
  width: min(520px, calc(100vw - 48px));
  padding: 20px 24px;
  transform: translateX(-50%);
  border: 1px solid rgba(147, 239, 229, 0.26);
  background: rgba(7, 8, 7, 0.76);
  backdrop-filter: blur(10px);
}

.character-hall__guide b {
  display: block;
  margin: 8px 0;
  font-size: 18px;
}

.character-hall__guide div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 14px;
}

.character-hall__guide small {
  color: #93efe5;
}

.character-hall__exhibit {
  left: 50%;
  bottom: 92px;
  width: min(720px, calc(100vw - 48px));
  max-height: min(72vh, 720px);
  overflow: auto;
  padding: 28px;
  transform: translateX(-50%);
  border: 1px solid rgba(244, 199, 111, 0.32);
  background: rgba(8, 7, 5, 0.88);
  box-shadow: 0 26px 90px rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(12px);
}

.character-hall__exhibit h2 {
  margin: 8px 44px 14px 0;
  font-size: 30px;
  letter-spacing: 0;
}

.character-hall__exhibit img {
  display: block;
  width: min(260px, 100%);
  max-height: 260px;
  object-fit: contain;
  margin: 0 0 18px;
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(244, 199, 111, 0.06);
}

.character-hall__exhibit p {
  margin: 0;
  color: rgba(248, 234, 210, 0.86);
  line-height: 1.8;
}

.character-hall__exhibit dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
  margin: 18px 0 0;
}

.character-hall__exhibit dl > div {
  padding: 12px;
  border: 1px solid rgba(147, 239, 229, 0.16);
  background: rgba(147, 239, 229, 0.05);
}

.character-hall__exhibit dt {
  color: #93efe5;
  font-size: 12px;
}

.character-hall__exhibit dd {
  margin: 6px 0 0;
  color: #f8ead2;
}

.character-hall__exhibit-close {
  position: absolute;
  top: 18px;
  right: 18px;
}

.character-exhibit-enter-active,
.character-exhibit-leave-active {
  transition: opacity 0.24s ease, transform 0.24s ease, filter 0.24s ease;
}

.character-exhibit-enter-from,
.character-exhibit-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(18px) scale(0.98);
  filter: blur(10px);
}

@media (max-width: 760px) {
  .character-hall__hud {
    display: none;
  }

  .character-hall__title {
    top: 86px;
    left: 24px;
  }

  .character-hall__exit {
    display: none;
  }
}
</style>
