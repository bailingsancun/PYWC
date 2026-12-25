import { onBeforeUnmount, reactive, unref, watch } from 'vue'

const REGION_DWELL_MS = 2000
const ACTION_DWELL_MS = 1000
const HAND_LOST_CLOSE_MS = 3000
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
]

export function useRegionGestureSelection({ mapRef, mapAvailable, onConfirmRegion }) {
  const state = reactive({
    enabled: false,
    loading: false,
    running: false,
    error: '',
    message: '开启手势后，用食指指向省份并停留 2 秒确认',
    hasHand: false,
    landmarks: [],
    pointer: null,
    pinchRatio: null,
    frameId: 0,
    hoverRegion: null,
    pendingRegion: null,
    hoverStartedAt: 0,
    regionProgress: 0,
    activeAction: '',
    actionStartedAt: 0,
    actionProgress: 0
  })

  let tracker = null
  let trackerModulePromise = null
  let lastHandSeenAt = 0

  function getMap() {
    return mapRef.value
  }

  function isMapAvailable() {
    return unref(mapAvailable)
  }

  async function ensureTracker() {
    if (tracker) return tracker

    trackerModulePromise ||= import('../../../../shared/gesture/handGestureTracker')
    const { createHandGestureTracker } = await trackerModulePromise
    tracker = createHandGestureTracker({
      onFrame: handleFrame,
      onStatus: handleStatus,
      onError: handleError
    })
    return tracker
  }

  function handleStatus(status) {
    if (status === 'loading-model') {
      state.loading = true
      state.message = '正在加载手势识别模型'
    } else if (status === 'request-camera') {
      state.loading = true
      state.message = '正在请求摄像头权限'
    } else if (status === 'running') {
      state.loading = false
      state.running = true
      state.error = ''
      state.message = '指向省份停留 2 秒，出现确认框后停留选择'
    } else if (status === 'idle') {
      state.loading = false
      state.running = false
    }
  }

  function handleError(error) {
    console.error('[CloudShadow] Gesture tracker failed.', error)
    state.loading = false
    state.running = false
    state.enabled = false
    state.error = error?.message || '手势识别暂时不可用'
    state.message = '手势识别暂时不可用，可以继续使用鼠标选择地图'
  }

  function clearHover() {
    state.hoverRegion = null
    state.hoverStartedAt = 0
    state.regionProgress = 0
  }

  function clearAction() {
    state.activeAction = ''
    state.actionStartedAt = 0
    state.actionProgress = 0
  }

  function clearPendingRegion() {
    state.pendingRegion = null
    clearAction()
  }

  function clearGesturePreview() {
    getMap()?.clearGesturePreview?.()
  }

  function updateMapPreview(region) {
    const map = getMap()
    if (!map) return

    if (region?.code) {
      map.setGesturePreview?.(region.code)
    } else if (state.pendingRegion?.code) {
      map.setGesturePreview?.(state.pendingRegion.code)
    } else {
      map.clearGesturePreview?.()
    }
  }

  function resolveRegionAtPointer(pointer) {
    if (!pointer || !isMapAvailable()) return null
    return getMap()?.getRegionAtPoint?.(pointer.x, pointer.y, { magnetic: true }) || null
  }

  function showConfirm(region) {
    state.pendingRegion = region
    state.message = `确认进入 ${region.provinceName}？将手势光标停留在按钮上选择`
    state.regionProgress = 1
    clearAction()
    updateMapPreview(region)
  }

  function updateRegionDwell(region, now) {
    if (state.pendingRegion) return

    if (!region?.code) {
      clearHover()
      state.message = state.running ? '请将食指光标移到有效省份上' : state.message
      return
    }

    if (state.hoverRegion?.code !== region.code) {
      state.hoverRegion = region
      state.hoverStartedAt = now
      state.regionProgress = 0
      state.message = `已磁吸 ${region.provinceName}，保持指向 2 秒`
      return
    }

    const elapsed = now - state.hoverStartedAt
    state.regionProgress = Math.min(elapsed / REGION_DWELL_MS, 1)
    if (elapsed >= REGION_DWELL_MS) {
      showConfirm(region)
    }
  }

  function getGestureActionAtPointer(pointer) {
    if (!pointer || !state.pendingRegion) return ''
    const element = document.elementFromPoint(pointer.x, pointer.y)
    return element?.closest?.('[data-gesture-action]')?.dataset?.gestureAction || ''
  }

  function confirmAction(action) {
    if (action === 'enter' && state.pendingRegion?.code) {
      const region = state.pendingRegion
      state.message = `正在进入 ${region.provinceName}`
      stopGesture({ keepTracker: true })
      if (typeof onConfirmRegion === 'function') {
        onConfirmRegion(region)
      } else {
        getMap()?.selectRegionByCode?.(region.code)
      }
      return
    }

    if (action === 'cancel') {
      state.message = '已取消选择，请重新指向省份'
      clearPendingRegion()
      clearHover()
      clearGesturePreview()
    }
  }

  function updateActionDwell(pointer, now) {
    const action = getGestureActionAtPointer(pointer)

    if (!action) {
      clearAction()
      return
    }

    if (state.activeAction !== action) {
      state.activeAction = action
      state.actionStartedAt = now
      state.actionProgress = 0
      state.message = action === 'enter' ? '停留进入按钮 1 秒后进入' : '停留取消按钮 1 秒后关闭'
      return
    }

    const elapsed = now - state.actionStartedAt
    state.actionProgress = Math.min(elapsed / ACTION_DWELL_MS, 1)
    if (elapsed >= ACTION_DWELL_MS) {
      confirmAction(action)
    }
  }

  function handleHandLost(now) {
    state.hoverRegion = null
    state.pointer = null
    state.landmarks = []
    state.hasHand = false
    state.regionProgress = 0
    clearAction()

    if (lastHandSeenAt && now - lastHandSeenAt > HAND_LOST_CLOSE_MS) {
      clearPendingRegion()
      clearGesturePreview()
      state.message = state.running ? '未识别到手部，确认框已关闭' : state.message
    }
  }

  function handleFrame(frame) {
    const now = Date.now()

    state.hasHand = frame.hasHand
    state.landmarks = frame.landmarks
    state.pointer = frame.pointer
    state.pinchRatio = frame.pinchRatio
    state.frameId += 1

    if (!frame.hasHand) {
      handleHandLost(now)
      return
    }

    lastHandSeenAt = now
    if (state.pendingRegion) {
      updateMapPreview(state.pendingRegion)
      updateActionDwell(frame.pointer, now)
      return
    }

    const region = resolveRegionAtPointer(frame.pointer)
    updateMapPreview(region)
    updateRegionDwell(region, now)
  }

  async function startGesture() {
    if (!isMapAvailable() || state.running || state.loading) return

    state.enabled = true
    state.loading = true
    state.error = ''
    clearHover()
    clearPendingRegion()
    try {
      const gestureTracker = await ensureTracker()
      await gestureTracker.start()
    } catch (error) {
      handleError(error)
    }
  }

  function stopGesture({ keepTracker = false } = {}) {
    state.enabled = false
    state.loading = false
    state.running = false
    state.hasHand = false
    state.landmarks = []
    state.pointer = null
    clearHover()
    clearPendingRegion()
    clearGesturePreview()
    tracker?.stop()

    if (!keepTracker) {
      state.message = '开启手势后，用食指指向省份并停留 2 秒确认'
    }
  }

  function toggleGesture() {
    if (state.running || state.loading) {
      stopGesture()
      return
    }
    startGesture()
  }

  watch(
    () => isMapAvailable(),
    (available) => {
      if (!available) stopGesture()
    }
  )

  onBeforeUnmount(() => {
    tracker?.destroy()
    tracker = null
  })

  return {
    state,
    connections: HAND_CONNECTIONS,
    startGesture,
    stopGesture,
    toggleGesture
  }
}
