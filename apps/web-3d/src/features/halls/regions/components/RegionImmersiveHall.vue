<template>
  <section class="region-immersive-hall">
    <div ref="worldElement" class="region-immersive-hall__world"></div>

    <div class="region-immersive-hall__topbar">
      <button type="button" @click="$emit('back')">返回投影厅</button>
      <RouterLink to="/gallery">返回主展馆</RouterLink>
      <button type="button" @click="toggleGuide">{{ guideActive ? '退出导览' : '导览模式' }}</button>
    </div>

    <div v-if="loading && !region" class="region-immersive-hall__state">流派展厅加载中</div>
    <div v-else-if="error && !region" class="region-immersive-hall__state region-immersive-hall__state--error">
      {{ error }}
      <button type="button" @click="$emit('back')">返回投影厅</button>
    </div>

    <template v-else>
      <div v-if="error" class="region-immersive-hall__notice">{{ error }}，当前展示占位展陈</div>
      <header ref="titleElement" class="region-immersive-hall__title">
        <span>SHADOW SCHOOL</span>
        <h1>{{ schoolTitle }}</h1>
        <div class="region-immersive-hall__title-current">
          <span>当前地区</span>
          <strong>{{ activeRegionName }}</strong>
        </div>
        <p>{{ compactRegionSummary }}</p>
      </header>

      <div class="region-immersive-hall__reticle" aria-hidden="true">
        <span></span>
      </div>

      <aside ref="hudElement" class="region-immersive-hall__hud">
        <span>IMMERSIVE INPUT</span>
        <b>WASD 移动 / 鼠标转向 / E 交互</b>
        <p>{{ hudText }}</p>
        <small>{{ hallSemanticText }}</small>
        <small v-if="schoolRegionsLoading">同流派地区节点加载中</small>
        <small v-else-if="schoolRegionsError" class="is-error">{{ schoolRegionsError }}</small>
        <small v-if="puppetImagesLoading">皮影人物投影片加载中</small>
        <small v-else-if="puppetImagesError" class="is-error">{{ puppetImagesError }}</small>
      </aside>

      <div ref="promptElement" class="region-immersive-hall__prompt" :class="{ 'is-active': Boolean(activeTarget) }">
        <span>E</span>
        <p>{{ promptText }}</p>
      </div>

      <div v-if="regionSwitchNotice" ref="switchNoticeElement" class="region-immersive-hall__switch">
        <span>REGION SYNC</span>
        <b>{{ regionSwitchNotice }}</b>
      </div>

      <button type="button" class="region-immersive-hall__exit" @click="$emit('back')">ESC / 返回投影选择</button>

      <aside v-if="guideActive" class="region-immersive-hall__guide">
        <span>SCHOOL TOUR</span>
        <b>{{ currentGuideStop?.title }}</b>
        <p>{{ currentGuideStop?.description }}</p>
        <div>
          <button type="button" @click="previousGuideStop">上一站</button>
          <small>{{ guideIndex + 1 }} / {{ guideStops.length }}</small>
          <button type="button" @click="nextGuideStop">下一站</button>
        </div>
      </aside>

      <Transition :css="false" @enter="animateExhibitEnter" @leave="animateExhibitLeave">
        <div v-if="activeExhibit" class="region-immersive-hall__exhibit" role="dialog" aria-modal="true">
          <button type="button" class="region-immersive-hall__exhibit-close" @click="closeExhibit">关闭</button>
          <span>{{ activeExhibit.kicker }}</span>
          <h2>{{ activeExhibit.title }}</h2>
          <p>{{ activeExhibit.body }}</p>
          <dl v-if="activeExhibit.meta?.length">
            <div v-for="item in activeExhibit.meta" :key="item.label">
              <dt>{{ item.label }}</dt>
              <dd>{{ item.value }}</dd>
            </div>
          </dl>
        </div>
      </Transition>
    </template>
  </section>
</template>

<script setup>
import { gsap } from 'gsap'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { listRegionPuppetImages } from '../api/regionsHall.api'
import { createRegionImmersiveWorld } from '../scenes/createRegionImmersiveWorld'
import { createGuidePose } from '../../shared/hallCameraPresets'

const props = defineProps({
  region: {
    type: Object,
    default: null
  },
  loading: {
    type: Boolean,
    default: false
  },
  error: {
    type: String,
    default: ''
  },
  schoolRegions: {
    type: Array,
    default: () => []
  },
  activeRegionCode: {
    type: String,
    default: ''
  },
  schoolRegionsLoading: {
    type: Boolean,
    default: false
  },
  schoolRegionsError: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['back', 'select-region', 'ready'])

const worldElement = ref(null)
const promptElement = ref(null)
const titleElement = ref(null)
const hudElement = ref(null)
const switchNoticeElement = ref(null)
const activeTarget = ref(null)
const activeExhibit = ref(null)
const regionSwitchNotice = ref('')
const guideActive = ref(false)
const guideIndex = ref(0)
const puppetImages = ref([])
const puppetImagesLoading = ref(false)
const puppetImagesError = ref('')
const puppetImagesSettled = ref(false)
const puppetImagesUsedFallback = ref(false)
const worldFirstFrameReady = ref(false)
const readyEmitted = ref(false)
let world = null
let puppetImagesRequestId = 0
let promptTween = null
let exhibitTween = null
let regionSwitchTween = null
let regionSwitchTimer = 0
let lastRegionCode = ''

const schoolTitle = computed(() => props.region?.schoolName || '地域流派')
const activeRegionName = computed(() => props.region?.provinceName || props.region?.shortName || '当前地区')
const normalizedActiveRegionCode = computed(() => (
  String(props.activeRegionCode || props.region?.code || '')
))
const sameSchoolRegions = computed(() => {
  const seen = new Set()
  return props.schoolRegions.filter((item) => {
    const code = getRegionCode(item)
    if (!code || seen.has(code)) return false
    seen.add(code)
    return true
  })
})
const hudText = computed(() => {
  const count = sameSchoolRegions.value.length
  if (activeTarget.value?.interactionType === 'region-node') return activeTarget.value.prompt || '按 E 切换当前地区节点。'
  if (count) return `中心投影显示真实皮影人物，外圈 ${count} 个节点用于同流派地区切换。`
  return '靠近中心投影或四周展项，按 E 查看光幕。'
})
const hallSemanticText = computed(() => `${schoolTitle.value} 是展厅主题，${activeRegionName.value} 是当前点亮地区。`)
const compactRegionSummary = computed(() => {
  const source = props.region?.summary || props.region?.detailContent || '资料整理中'
  const text = String(source).replace(/\s+/g, ' ').trim()
  return text.length > 74 ? `${text.slice(0, 74)}...` : text
})
const puppetSourceSummary = computed(() => {
  const counts = puppetImages.value.reduce((result, image) => {
    const key = image?.sourceType || 'placeholder'
    result[key] = (result[key] || 0) + 1
    return result
  }, {})
  const parts = []
  if (counts['daily-region-shadow']) parts.push(`当前地区 ${counts['daily-region-shadow']} 张`)
  if (counts['region-profile-media']) parts.push(`地域档案 ${counts['region-profile-media']} 张`)
  if (counts['interactive-material']) parts.push(`通用素材 ${counts['interactive-material']} 张`)
  if (!parts.length) return '当前地区皮影人物素材整理中，中心投影使用占位投影片。'
  return `${parts.join(' / ')}。通用素材只作为人物造型兜底，不标记为当前地区专属。`
})

const schoolRegionNames = computed(() => (
  sameSchoolRegions.value
    .map((region) => getRegionName(region))
    .filter(Boolean)
    .join(' / ')
))

const schoolNarrative = computed(() => {
  const school = schoolTitle.value
  const current = activeRegionName.value
  const regions = schoolRegionNames.value
  const summary = props.region?.summary || props.region?.detailContent || ''
  return [
    `${school} 是当前展厅主题，${current} 是正在点亮的地区节点。`,
    regions ? `同流派地区包括：${regions}。用户可以沿外圈节点切换地区，对比造型、色彩、唱腔和剧目差异。` : '',
    summary || '当前流派档案正在整理，展厅先以空间装置和素材投影保留叙事结构。'
  ].filter(Boolean).join('\n')
})

const promptText = computed(() => {
  if (activeExhibit.value) return 'ESC 关闭当前光幕'
  if (activeTarget.value?.prompt) return activeTarget.value.prompt
  if (guideActive.value) return '导览中可按 E 查看当前展项'
  return '靠近展项'
})

const guideStops = computed(() => [
  {
    id: 'school-core',
    title: `${schoolTitle.value} / 中心投影`,
    description: `${activeRegionName.value} 节点正在点亮，中心投影展示当前素材来源。`,
    position: [0, 1.58, 2.9],
    yaw: 0,
    pitch: -0.08
  },
  {
    id: 'voice-field',
    title: '唱腔声场',
    description: '用声波光线理解当前地区的唱腔特征。',
    position: [-7.2, 1.58, 8.7],
    yaw: -0.78,
    pitch: -0.04
  },
  {
    id: 'shape-gallery',
    title: '造型廊',
    description: '观察流派造型、角色轮廓和镂空语言。',
    position: [-9.1, 1.58, -1.8],
    yaw: Math.PI / 2,
    pitch: -0.03
  },
  {
    id: 'plays-screen',
    title: '剧目影幕',
    description: '查看代表剧目与后台幕框表达。',
    position: [0, 1.58, -6.8],
    yaw: Math.PI,
    pitch: -0.04
  },
  {
    id: 'material-rack',
    title: '素材影架',
    description: '后端素材与中心投影在这里形成来源说明。',
    position: [6.8, 1.58, -6.6],
    yaw: -2.34,
    pitch: -0.03
  },
  {
    id: 'color-wall',
    title: '色彩墙',
    description: '通过色片墙查看流派的色彩倾向。',
    position: [9.1, 1.58, -1.8],
    yaw: -Math.PI / 2,
    pitch: -0.03
  }
])

const currentGuideStop = computed(() => guideStops.value[guideIndex.value] || guideStops.value[0])

const regionGuideTargets = {
  'school-core': [0, 0.85, 0],
  'voice-field': [-8.4, 1.85, 7.2],
  'shape-gallery': [-11.4, 1.85, -1.8],
  'plays-screen': [0, 1.9, -9.6],
  'material-rack': [8.4, 1.85, -8.2],
  'color-wall': [11.4, 1.85, -1.8]
}

function getRegionCode(region) {
  return String(region?.code || region?.regionCode || region?.region_code || '')
}

function getRegionName(region) {
  return region?.provinceName || region?.province_name || region?.shortName || region?.short_name || getRegionCode(region)
}

function selectRegion(region) {
  const code = getRegionCode(region)
  if (!code || code === normalizedActiveRegionCode.value) return
  regionSwitchNotice.value = `正在同步 ${getRegionName(region)} 节点`
  emit('select-region', region)
}

function buildExhibit(target) {
  const type = target?.interactionType
  if (type === 'region-node') return null
  if (type === 'school-core') {
    return {
      kicker: 'SHADOW SCHOOL CORE',
      title: schoolTitle.value,
      body: props.region?.summary || props.region?.detailContent || '流派档案整理中。',
      meta: [
        { label: '当前地区', value: activeRegionName.value },
        { label: '流行地区', value: props.region?.region || '资料整理中' }
      ]
    }
  }
  if (type === 'shape') {
    return {
      kicker: 'FORM GALLERY',
      title: '造型廊',
      body: props.region?.shapeFeatures || '造型资料整理中。',
      meta: [{ label: '当前地区', value: activeRegionName.value }]
    }
  }
  if (type === 'color') {
    return {
      kicker: 'COLOR WALL',
      title: '色彩墙',
      body: props.region?.colorFeatures || '色彩资料整理中。',
      meta: [{ label: '流派', value: schoolTitle.value }]
    }
  }
  if (type === 'voice') {
    return {
      kicker: 'VOICE FIELD',
      title: '唱腔声场',
      body: props.region?.singingFeatures || '唱腔资料整理中。',
      meta: [{ label: '提示', value: '第一版以声波光线表达，暂不接入真实音频。' }]
    }
  }
  if (type === 'plays') {
    return {
      kicker: 'REPERTOIRE SCREEN',
      title: '剧目影幕',
      body: props.region?.representativePlays || '代表剧目整理中。',
      meta: [{ label: '当前节点', value: activeRegionName.value }]
    }
  }
  if (type === 'materials') {
    const count = Array.isArray(props.region?.images) ? props.region.images.length : 0
    return {
      kicker: 'MATERIAL RACK',
      title: '素材影架',
      body: count ? `当前地区已接入 ${count} 张后端素材，影架会优先使用真实图片纹理。` : '当前地区暂无图片素材，影架使用程序化占位投影。',
      meta: [{ label: '资源规则', value: '图片地址来自后端 fullUrl 或统一 resolveAssetUrl。' }]
    }
  }
  return null
}

function handleWorldInteract(target) {
  if (target?.interactionType === 'region-node') {
    selectRegion(target.region)
    return
  }
  let exhibit = buildExhibit(target)
  if (!exhibit) return
  if (target?.interactionType === 'school-core') {
    exhibit = {
      ...exhibit,
      body: schoolNarrative.value,
      meta: [
        ...(exhibit.meta || []),
        { label: '同流派地区', value: schoolRegionNames.value || '同流派节点整理中' },
        { label: '展厅语义', value: '这是流派展厅，地区节点负责切换当前观察位置。' }
      ]
    }
  }
  if (target?.interactionType === 'materials') {
    exhibit = {
      ...exhibit,
      meta: [
        { label: '中心投影来源', value: puppetSourceSummary.value },
        { label: '资源规则', value: '图片地址来自后端 fullUrl 或统一 resolveAssetUrl；通用素材会在展厅内以较低亮度标记。' }
      ]
    }
  }
  activeExhibit.value = exhibit
  world?.setPaused(true)
}

async function loadPuppetImages(region) {
  const requestId = ++puppetImagesRequestId
  puppetImages.value = []
  puppetImagesError.value = ''
  puppetImagesSettled.value = false
  puppetImagesUsedFallback.value = false
  puppetImagesLoading.value = Boolean(region)

  if (!region) {
    world?.updatePuppetImages([])
    puppetImagesLoading.value = false
    puppetImagesSettled.value = true
    checkRegionReady()
    return
  }

  try {
    const images = await listRegionPuppetImages(region, { timeout: 12000 })
    if (requestId !== puppetImagesRequestId) return
    puppetImages.value = images
    puppetImagesUsedFallback.value = !images.length || images.some((image) => image.sourceType === 'interactive-material')
    world?.updatePuppetImages(images)
  } catch (err) {
    if (requestId !== puppetImagesRequestId) return
    console.error('[CloudShadow] Failed to load region puppet images.', err)
    puppetImagesError.value = '皮影人物图片暂时无法加载，中心投影使用占位影像'
    puppetImagesUsedFallback.value = true
    world?.updatePuppetImages([])
  } finally {
    if (requestId === puppetImagesRequestId) {
      puppetImagesLoading.value = false
      puppetImagesSettled.value = true
      checkRegionReady()
    }
  }
}

function resetReadyState() {
  readyEmitted.value = false
  puppetImagesSettled.value = false
  puppetImagesUsedFallback.value = false
}

function checkRegionReady() {
  if (readyEmitted.value) return
  if (!props.region || props.loading || props.schoolRegionsLoading) return
  if (!puppetImagesSettled.value || !worldFirstFrameReady.value) return

  readyEmitted.value = true
  emit('ready', {
    regionCode: normalizedActiveRegionCode.value,
    usedFallback: Boolean(props.error || props.schoolRegionsError || puppetImagesError.value || puppetImagesUsedFallback.value),
    puppetImageCount: puppetImages.value.length
  })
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
  const target = regionGuideTargets[stop.id]
  if (!target) return stop
  return {
    ...stop,
    ...createGuidePose({
      preset: 'immersiveTheater',
      position: stop.position,
      target,
      pitchOffset: -0.015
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

function animatePromptTarget(target) {
  if (!promptElement.value) return
  promptTween?.kill()
  if (!target) {
    promptTween = gsap.to(promptElement.value, {
      autoAlpha: 0.72,
      scale: 0.98,
      duration: 0.22,
      ease: 'power1.out',
      overwrite: true
    })
    return
  }

  promptTween = gsap.fromTo(
    promptElement.value,
    {
      autoAlpha: 0.72,
      y: 10,
      scale: 0.96
    },
    {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.34,
      ease: 'power3.out',
      overwrite: true,
      clearProps: 'transform,visibility'
    }
  )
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
      {
        autoAlpha: 0,
        y: 26,
        scaleY: 0.72,
        filter: 'blur(14px)',
        transformOrigin: '50% 100%'
      },
      {
        autoAlpha: 1,
        y: 0,
        scaleY: 1,
        filter: 'blur(0px)',
        duration: 0.36
      },
      0
    )
    .fromTo(
      content,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.28, stagger: 0.035 },
      0.12
    )
}

function animateExhibitLeave(element, done) {
  exhibitTween?.kill()
  exhibitTween = gsap.to(element, {
    autoAlpha: 0,
    y: 18,
    scaleY: 0.82,
    filter: 'blur(10px)',
    transformOrigin: '50% 100%',
    duration: 0.22,
    ease: 'power2.in',
    onComplete: done
  })
}

function animateRegionSwitch(region) {
  const code = getRegionCode(region)
  if (!code || code === lastRegionCode) return
  const hadPreviousRegion = Boolean(lastRegionCode)
  lastRegionCode = code
  if (!hadPreviousRegion) return

  window.clearTimeout(regionSwitchTimer)
  regionSwitchNotice.value = `${getRegionName(region)} 节点已接入`
  nextTick(() => {
    regionSwitchTween?.kill()
    const switchEl = switchNoticeElement.value
    const targets = [titleElement.value, hudElement.value, switchEl].filter(Boolean)
    if (!targets.length) return
    regionSwitchTween = gsap.timeline({
      defaults: { ease: 'power3.out' },
      onComplete: () => {
        regionSwitchTimer = window.setTimeout(() => {
          regionSwitchNotice.value = ''
        }, 520)
      }
    })
    regionSwitchTween.fromTo(
      targets,
      { autoAlpha: 0.62, y: 10, filter: 'blur(8px)' },
      { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.34, stagger: 0.035 },
      0
    )
    if (switchEl) {
      regionSwitchTween.fromTo(
        switchEl,
        { scaleX: 0.84, transformOrigin: '50% 50%' },
        { scaleX: 1, duration: 0.28 },
        0
      )
    }
  })
}

function handleKeyDown(event) {
  if (event.code !== 'Escape') return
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

onMounted(() => {
  lastRegionCode = normalizedActiveRegionCode.value
  world = createRegionImmersiveWorld(worldElement.value, {
    region: props.region,
    puppetImages: puppetImages.value,
    schoolRegions: sameSchoolRegions.value,
    activeRegionCode: normalizedActiveRegionCode.value,
    onFirstFrame: () => {
      worldFirstFrameReady.value = true
      checkRegionReady()
    },
    onActiveChange: (target) => {
      activeTarget.value = target
    },
    onInteract: handleWorldInteract
  })
  document.addEventListener('keydown', handleKeyDown, true)
  loadPuppetImages(props.region)
  checkRegionReady()
})

watch(
  () => activeTarget.value?.id || '',
  () => {
    animatePromptTarget(activeTarget.value)
  }
)

watch(
  () => props.region,
  (value) => {
    resetReadyState()
    world?.updateRegion(value)
    animateRegionSwitch(value)
    loadPuppetImages(value)
    if (activeExhibit.value) closeExhibit()
  },
  { deep: true }
)

watch(
  () => [
    props.loading,
    props.schoolRegionsLoading,
    props.error,
    props.schoolRegionsError,
    puppetImagesSettled.value,
    worldFirstFrameReady.value,
    normalizedActiveRegionCode.value
  ],
  () => {
    checkRegionReady()
  }
)

watch(
  () => [sameSchoolRegions.value, normalizedActiveRegionCode.value],
  () => {
    world?.updateSchoolRegions(sameSchoolRegions.value, normalizedActiveRegionCode.value)
  },
  { deep: true }
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown, true)
  puppetImagesRequestId += 1
  promptTween?.kill()
  exhibitTween?.kill()
  regionSwitchTween?.kill()
  window.clearTimeout(regionSwitchTimer)
  world?.destroy()
  world = null
})
</script>

<style scoped>
.region-immersive-hall {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  color: rgba(246, 238, 224, 0.9);
  background: #050403;
}

.region-immersive-hall__world {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.region-immersive-hall__world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.region-immersive-hall__topbar {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.region-immersive-hall__topbar button,
.region-immersive-hall__topbar a,
.region-immersive-hall__exit,
.region-immersive-hall__exhibit-close,
.region-immersive-hall__state button {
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

.region-immersive-hall__title {
  position: fixed;
  top: 86px;
  left: clamp(20px, 4vw, 62px);
  z-index: 4;
  width: min(380px, 34vw);
  pointer-events: none;
  will-change: transform, opacity, filter;
}

.region-immersive-hall__title span,
.region-immersive-hall__archive span {
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.region-immersive-hall__title h1 {
  margin: 12px 0 12px;
  color: #fff0cf;
  font-size: 58px;
  line-height: 1;
  letter-spacing: 0;
}

.region-immersive-hall__title p {
  margin: 0;
  max-width: 380px;
  color: rgba(246, 238, 224, 0.72);
  line-height: 1.8;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.82);
}

.region-immersive-hall__title-current {
  margin: 0 0 14px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.region-immersive-hall__title-current span {
  padding: 5px 8px;
  color: rgba(151, 239, 229, 0.82);
  border: 1px solid rgba(151, 239, 229, 0.18);
  background: rgba(0, 0, 0, 0.28);
}

.region-immersive-hall__title-current strong {
  color: rgba(255, 240, 207, 0.92);
  font-size: 18px;
}

.region-immersive-hall__hud {
  position: fixed;
  right: clamp(20px, 3vw, 50px);
  top: 88px;
  z-index: 4;
  width: min(310px, 28vw);
  padding: 14px;
  border: 1px solid rgba(244, 199, 111, 0.18);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(14px);
  will-change: transform, opacity, filter;
}

.region-immersive-hall__hud span,
.region-immersive-hall__exhibit span {
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.region-immersive-hall__hud b {
  display: block;
  margin: 8px 0 6px;
  color: #f4c76f;
  font-size: 13px;
}

.region-immersive-hall__hud p,
.region-immersive-hall__hud small {
  margin: 0;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.region-immersive-hall__hud small {
  display: block;
  margin-top: 10px;
}

.region-immersive-hall__hud small.is-error {
  color: #ffd8c4;
}

.region-immersive-hall__reticle {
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

.region-immersive-hall__reticle::before,
.region-immersive-hall__reticle::after,
.region-immersive-hall__reticle span {
  content: '';
  position: absolute;
  border-radius: 50%;
}

.region-immersive-hall__reticle::before {
  inset: 0;
  border: 1px solid rgba(246, 238, 224, 0.14);
  box-shadow: 0 0 24px rgba(147, 239, 229, 0.12);
}

.region-immersive-hall__reticle::after {
  inset: 26px;
  background: rgba(244, 199, 111, 0.72);
  box-shadow: 0 0 18px rgba(244, 199, 111, 0.42);
}

.region-immersive-hall__reticle span {
  width: 1px;
  height: 42px;
  background: rgba(246, 238, 224, 0.22);
}

.region-immersive-hall__prompt {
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

.region-immersive-hall__prompt.is-active {
  border-color: rgba(244, 199, 111, 0.5);
  box-shadow: 0 0 38px rgba(244, 199, 111, 0.18);
}

.region-immersive-hall__prompt span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: #1b1208;
  font-weight: 900;
  background: #f4c76f;
}

.region-immersive-hall__prompt p {
  margin: 0;
}

.region-immersive-hall__switch {
  position: fixed;
  left: 50%;
  top: 68%;
  z-index: 5;
  min-width: min(360px, calc(100vw - 42px));
  padding: 11px 16px;
  transform: translateX(-50%);
  display: grid;
  gap: 6px;
  text-align: center;
  color: rgba(246, 238, 224, 0.9);
  border: 1px solid rgba(147, 239, 229, 0.26);
  background:
    linear-gradient(90deg, transparent, rgba(147, 239, 229, 0.08), transparent),
    rgba(0, 0, 0, 0.38);
  box-shadow: 0 0 42px rgba(147, 239, 229, 0.14);
  backdrop-filter: blur(12px);
  pointer-events: none;
  will-change: transform, opacity, filter;
}

.region-immersive-hall__switch span {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.78);
}

.region-immersive-hall__switch b {
  color: rgba(244, 199, 111, 0.92);
  font-size: 14px;
}

.region-immersive-hall__exhibit {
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
  will-change: transform, opacity, filter;
}

.region-immersive-hall__exhibit-close {
  position: absolute;
  right: 18px;
  top: 18px;
}

.region-immersive-hall__exhibit h2 {
  margin: 14px 0 12px;
  color: #f4c76f;
  font-size: clamp(30px, 5vw, 54px);
  line-height: 1.04;
  letter-spacing: 0;
}

.region-immersive-hall__exhibit p {
  margin: 0;
  color: rgba(246, 238, 224, 0.76);
  line-height: 1.85;
}

.region-immersive-hall__exhibit dl {
  margin: 22px 0 0;
  display: grid;
  gap: 12px;
}

.region-immersive-hall__exhibit dl > div {
  padding-top: 12px;
  border-top: 1px solid rgba(246, 238, 224, 0.1);
}

.region-immersive-hall__exhibit dt {
  margin-bottom: 5px;
  color: rgba(244, 199, 111, 0.88);
  font-weight: 800;
}

.region-immersive-hall__exhibit dd {
  margin: 0;
  color: rgba(246, 238, 224, 0.72);
  line-height: 1.7;
}

.region-immersive-hall__exit {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 5;
}

.region-immersive-hall__guide {
  position: fixed;
  left: 50%;
  top: 22px;
  z-index: 6;
  width: min(430px, calc(100vw - 42px));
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

.region-immersive-hall__guide span {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.76);
}

.region-immersive-hall__guide b {
  display: block;
  margin: 7px 0 5px;
  color: rgba(244, 199, 111, 0.96);
}

.region-immersive-hall__guide p {
  margin: 0;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.55;
  font-size: 12px;
}

.region-immersive-hall__guide div {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.region-immersive-hall__guide button {
  min-height: 30px;
  padding: 0 10px;
  color: rgba(244, 199, 111, 0.92);
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(0, 0, 0, 0.34);
  cursor: pointer;
}

.region-immersive-hall__guide small {
  color: rgba(151, 239, 229, 0.7);
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
}

.region-immersive-hall__state {
  position: fixed;
  left: 50%;
  top: 50%;
  z-index: 6;
  min-width: 280px;
  min-height: 96px;
  padding: 24px;
  display: grid;
  gap: 14px;
  place-items: center;
  transform: translate(-50%, -50%);
  color: rgba(246, 238, 224, 0.78);
  border: 1px solid rgba(244, 199, 111, 0.22);
  background: rgba(0, 0, 0, 0.54);
  backdrop-filter: blur(12px);
}

.region-immersive-hall__state--error {
  color: #ffd8c4;
}

.region-immersive-hall__notice {
  position: fixed;
  left: 50%;
  top: 22px;
  z-index: 6;
  padding: 10px 14px;
  transform: translateX(-50%);
  color: #ffd8c4;
  border: 1px solid rgba(255, 138, 101, 0.3);
  background: rgba(0, 0, 0, 0.46);
  backdrop-filter: blur(12px);
}

@media (max-width: 980px) {
  .region-immersive-hall__title {
    top: 76px;
    left: 16px;
    width: calc(100vw - 32px);
  }

  .region-immersive-hall__title h1 {
    font-size: 40px;
  }

  .region-immersive-hall__hud {
    left: 16px;
    right: auto;
    top: auto;
    bottom: 118px;
    width: min(300px, calc(100vw - 32px));
    padding: 12px;
  }

  .region-immersive-hall__exit {
    display: none;
  }
}
</style>
