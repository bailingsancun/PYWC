<template>
  <div class="regions-hall" :class="`regions-hall--${viewMode}`">
    <RegionProjectionHall
      v-if="viewMode === 'selection'"
      ref="regionMap"
      :map-url="chinaMapUrl"
      :schools="schools"
      :regions="regions"
      :loading="loading"
      :error="error"
      :pending-region="pendingRegion"
      :map-open="mapOpen"
      @select-region="handleMapSelect"
      @hover-region="handleMapHover"
      @confirm-region="startTransitionToRegion"
      @cancel-region="clearPendingRegion"
      @open-map="openMap"
      @close-map="closeMap"
    />

    <RegionImmersiveHall
      v-else
      :region="profile"
      :school-regions="visibleSchoolRegions"
      :active-region-code="selectedRegionCode"
      :loading="profileLoading"
      :error="profileError"
      :school-regions-loading="schoolRegionsLoading"
      :school-regions-error="schoolRegionsError"
      @back="backToMap"
      @select-region="selectSchoolRegion"
      @ready="handleRegionHallReady"
    />

    <RegionGestureOverlay
      v-if="mapSelectionVisible"
      :state="gesture.state"
      :connections="gesture.connections"
      @toggle="gesture.toggleGesture"
    />

    <RegionTransitionLayer
      v-if="transition.active"
      :region="transition.region"
      :phase="transition.phase"
      :timed-out="transition.timedOut"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RegionGestureOverlay from './components/RegionGestureOverlay.vue'
import RegionImmersiveHall from './components/RegionImmersiveHall.vue'
import RegionProjectionHall from './components/RegionProjectionHall.vue'
import RegionTransitionLayer from './components/RegionTransitionLayer.vue'
import {
  chinaMapUrl,
  getRegionProfile,
  listRegionSchools,
  listRegions,
  listSchoolRegions,
  prefetchRegionHallBundle
} from './api/regionsHall.api'
import { useRegionGestureSelection } from './composables/useRegionGestureSelection'

defineProps({
  hall: {
    type: Object,
    required: true
  }
})

const route = useRoute()
const router = useRouter()
const regionMap = ref(null)
const schools = ref([])
const regions = ref([])
const profile = ref(null)
const schoolRegions = ref([])
const pendingRegion = ref(null)
const loading = ref(false)
const error = ref('')
const profileLoading = ref(false)
const profileError = ref('')
const schoolRegionsLoading = ref(false)
const schoolRegionsError = ref('')
const mapOpen = ref(false)
const transition = reactive({
  id: 0,
  active: false,
  region: null,
  phase: 'idle',
  startedAt: 0,
  minDone: false,
  hallReady: false,
  timedOut: false,
  targetRegionCode: ''
})
const timers = new Set()
let schoolRegionsRequestId = 0
let hoverPrefetchTimer = 0
const prefetchedRegionKeys = new Set()

const TRANSITION_ROUTE_DELAY = 520
const TRANSITION_COMPILE_DELAY = 760
const TRANSITION_MIN_DURATION = 1800
const TRANSITION_TIMEOUT = 5200
const TRANSITION_REVEAL_DURATION = 520

const selectedRegionCode = computed(() => String(route.query.region || ''))
const selectedSchoolCode = computed(() => String(route.query.school || ''))
const viewMode = computed(() => (selectedRegionCode.value ? 'regionHall' : 'selection'))
const activeSchoolCode = computed(() => {
  if (selectedSchoolCode.value) return selectedSchoolCode.value
  if (profile.value?.code === selectedRegionCode.value) return profile.value?.schoolCode || ''
  return ''
})
const fallbackSchoolRegions = computed(() => {
  if (!activeSchoolCode.value) return []
  return regions.value.filter((region) => region.schoolCode === activeSchoolCode.value)
})
const visibleSchoolRegions = computed(() => (
  schoolRegions.value.length ? schoolRegions.value : fallbackSchoolRegions.value
))
const mapSelectionVisible = computed(() => (
  viewMode.value === 'selection' &&
  mapOpen.value &&
  !loading.value &&
  !error.value &&
  !transition.active
))

const gesture = useRegionGestureSelection({
  mapRef: regionMap,
  mapAvailable: mapSelectionVisible,
  onConfirmRegion: startTransitionToRegion
})

function schedule(callback, delay) {
  const timer = window.setTimeout(() => {
    timers.delete(timer)
    callback()
  }, delay)
  timers.add(timer)
  return timer
}

function clearTransitionTimers() {
  timers.forEach((timer) => window.clearTimeout(timer))
  timers.clear()
}

function getRegionCode(region) {
  return String(region?.code || region?.regionCode || region?.region_code || '')
}

function getRegionSchoolCode(region) {
  return String(region?.school || region?.schoolCode || region?.school_code || selectedSchoolCode.value || '')
}

function prefetchRegion(region, { immediate = false } = {}) {
  const regionCode = getRegionCode(region)
  if (!regionCode) return

  const schoolCode = getRegionSchoolCode(region)
  const key = `${schoolCode || 'default'}:${regionCode}`
  if (prefetchedRegionKeys.has(key)) return

  const run = () => {
    prefetchedRegionKeys.add(key)
    prefetchRegionHallBundle(
      {
        ...region,
        schoolCode: schoolCode || region?.schoolCode
      },
      { timeout: 12000 }
    ).catch((error) => {
      prefetchedRegionKeys.delete(key)
      console.warn('[CloudShadow] Region hall prefetch failed.', error)
    })
  }

  window.clearTimeout(hoverPrefetchTimer)
  if (immediate) {
    run()
    return
  }
  hoverPrefetchTimer = window.setTimeout(run, 220)
}

function resetTransition({ clearScheduled = true } = {}) {
  if (clearScheduled) clearTransitionTimers()
  transition.id += 1
  transition.active = false
  transition.region = null
  transition.phase = 'idle'
  transition.startedAt = 0
  transition.minDone = false
  transition.hallReady = false
  transition.timedOut = false
  transition.targetRegionCode = ''
}

function finishTransitionWhenReady(id = transition.id) {
  if (!transition.active || transition.id !== id) return
  if (!transition.minDone || (!transition.hallReady && !transition.timedOut)) return

  transition.phase = 'revealing'
  schedule(() => {
    if (!transition.active || transition.id !== id) return
    transition.active = false
    transition.region = null
    transition.phase = 'idle'
    transition.startedAt = 0
    transition.minDone = false
    transition.hallReady = false
    transition.timedOut = false
    transition.targetRegionCode = ''
  }, TRANSITION_REVEAL_DURATION)
}

function needsMapDataRefresh() {
  return Boolean(error.value) || !schools.value.length || !regions.value.length
}

async function loadMapData() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const [schoolData, regionData] = await Promise.all([
      listRegionSchools({ timeout: 20000 }),
      listRegions({ timeout: 20000 })
    ])
    schools.value = schoolData
    regions.value = regionData
  } catch (err) {
    console.error('[CloudShadow] Failed to load regions hall map data.', err)
    error.value = '地域数据暂时无法加载'
    schools.value = []
    regions.value = []
  } finally {
    loading.value = false
  }
}

async function loadProfile() {
  if (!selectedRegionCode.value) {
    profile.value = null
    profileError.value = ''
    profileLoading.value = false
    return
  }

  profileLoading.value = true
  profileError.value = ''
  try {
    profile.value = await getRegionProfile(
      selectedRegionCode.value,
      selectedSchoolCode.value || undefined,
      { timeout: 8000 }
    )
    prefetchRegion(profile.value, { immediate: true })
  } catch (err) {
    console.error('[CloudShadow] Failed to load region profile.', err)
    profile.value = {
      code: selectedRegionCode.value,
      schoolCode: selectedSchoolCode.value,
      provinceName: selectedRegionCode.value,
      schoolName: '地域流派',
      summary: '地域档案暂时无法加载，展厅以占位内容展示。'
    }
    profileError.value = '地域档案暂时无法加载'
  } finally {
    profileLoading.value = false
  }
}

async function loadSchoolRegionList(schoolCode) {
  const requestId = ++schoolRegionsRequestId
  if (!schoolCode || viewMode.value !== 'regionHall') {
    schoolRegions.value = []
    schoolRegionsError.value = ''
    schoolRegionsLoading.value = false
    return
  }

  schoolRegionsLoading.value = true
  schoolRegionsError.value = ''
  schoolRegions.value = []
  try {
    const data = await listSchoolRegions(schoolCode, { timeout: 10000 })
    if (requestId !== schoolRegionsRequestId) return
    schoolRegions.value = data
  } catch (err) {
    if (requestId !== schoolRegionsRequestId) return
    console.error('[CloudShadow] Failed to load school regions.', err)
    schoolRegions.value = fallbackSchoolRegions.value
    schoolRegionsError.value = '同流派地区暂时无法加载，已使用本地数据兜底'
  } finally {
    if (requestId === schoolRegionsRequestId) {
      schoolRegionsLoading.value = false
    }
  }
}

function handleMapSelect(region) {
  if (!region?.code || transition.active) return
  pendingRegion.value = region
  prefetchRegion(region, { immediate: true })
  regionMap.value?.setGesturePreview?.(region.code)
}

function handleMapHover(region) {
  if (pendingRegion.value) return
  if (region?.code) {
    prefetchRegion(region)
    regionMap.value?.setGesturePreview?.(region.code)
  } else {
    window.clearTimeout(hoverPrefetchTimer)
    regionMap.value?.clearGesturePreview?.()
  }
}

function clearPendingRegion() {
  pendingRegion.value = null
  regionMap.value?.clearGesturePreview?.()
}

function openMap() {
  if (viewMode.value !== 'selection' || transition.active) return
  mapOpen.value = true
  if (needsMapDataRefresh()) {
    loadMapData()
  }
}

function closeMap() {
  pendingRegion.value = null
  mapOpen.value = false
  gesture.stopGesture()
  regionMap.value?.clearGesturePreview?.()
}

function startTransitionToRegion(region) {
  const regionCode = getRegionCode(region)
  if (!regionCode || transition.active) return
  prefetchRegion(region, { immediate: true })

  clearTransitionTimers()
  const id = transition.id + 1
  pendingRegion.value = null
  mapOpen.value = false
  transition.id = id
  transition.region = region
  transition.active = true
  transition.phase = 'extracting'
  transition.startedAt = window.performance?.now?.() || Date.now()
  transition.minDone = false
  transition.hallReady = false
  transition.timedOut = false
  transition.targetRegionCode = regionCode
  gesture.stopGesture()
  regionMap.value?.setGesturePreview?.(regionCode)

  schedule(() => {
    if (!transition.active || transition.id !== id) return
    transition.phase = 'compiling'
  }, TRANSITION_COMPILE_DELAY)

  schedule(() => {
    if (!transition.active || transition.id !== id) return
    const schoolCode = region.school || region.schoolCode
    router.push({
      path: '/halls/regions',
      query: {
        ...(schoolCode ? { school: schoolCode } : {}),
        region: regionCode
      }
    })
  }, TRANSITION_ROUTE_DELAY)

  schedule(() => {
    if (!transition.active || transition.id !== id) return
    transition.minDone = true
    finishTransitionWhenReady(id)
  }, TRANSITION_MIN_DURATION)

  schedule(() => {
    if (!transition.active || transition.id !== id) return
    transition.timedOut = true
    transition.phase = 'compiling'
    finishTransitionWhenReady(id)
  }, TRANSITION_TIMEOUT)
}

function handleRegionHallReady(payload = {}) {
  if (!transition.active) return
  const readyRegionCode = String(payload.regionCode || '')
  if (readyRegionCode && readyRegionCode !== transition.targetRegionCode) return
  transition.hallReady = true
  if (transition.phase !== 'revealing') transition.phase = 'compiling'
  finishTransitionWhenReady(transition.id)
}

function selectSchoolRegion(region) {
  if (!region?.code) return
  const schoolCode = region.school || region.schoolCode || activeSchoolCode.value
  prefetchRegion({ ...region, schoolCode }, { immediate: true })
  router.push({
    path: '/halls/regions',
    query: {
      ...(schoolCode ? { school: schoolCode } : {}),
      region: region.code
    }
  })
}

function backToMap() {
  resetTransition()
  pendingRegion.value = null
  mapOpen.value = false
  gesture.stopGesture()
  router.push({ path: '/halls/regions' })
}

function handleKeyDown(event) {
  if (event.code !== 'Escape') return
  if (viewMode.value === 'regionHall') return
  if (pendingRegion.value) {
    event.preventDefault()
    clearPendingRegion()
  } else if (mapOpen.value) {
    event.preventDefault()
    closeMap()
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
  loadMapData()
  loadProfile()
  document.addEventListener('keydown', handleKeyDown, true)
})

watch(
  () => [selectedRegionCode.value, selectedSchoolCode.value],
  () => {
    loadProfile()
  }
)

watch(
  activeSchoolCode,
  (schoolCode) => {
    loadSchoolRegionList(schoolCode)
  },
  { immediate: true }
)

watch(viewMode, (mode) => {
  window.scrollTo(0, 0)
  if (mode !== 'selection') {
    gesture.stopGesture()
    pendingRegion.value = null
    mapOpen.value = false
  } else {
    schoolRegions.value = []
    schoolRegionsError.value = ''
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown, true)
  clearTransitionTimers()
  window.clearTimeout(hoverPrefetchTimer)
})
</script>

<style scoped>
.regions-hall {
  position: relative;
  width: 100vw;
  min-height: 100vh;
  overflow: hidden;
  background: #050403;
}
</style>
