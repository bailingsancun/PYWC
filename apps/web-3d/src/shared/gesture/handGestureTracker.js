import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
]

const DEFAULT_WASM_BASE_URL = '/vendor/mediapipe/wasm'
const DEFAULT_MODEL_URL = '/vendor/mediapipe/hand_landmarker.task'
const PINCH_START_RATIO = 0.45
const PINCH_RELEASE_RATIO = 0.65
const POINTER_SMOOTHING = 0.35

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function createHiddenVideo() {
  const video = document.createElement('video')
  video.autoplay = true
  video.muted = true
  video.playsInline = true
  video.style.position = 'fixed'
  video.style.left = '-9999px'
  video.style.top = '-9999px'
  video.style.width = '1px'
  video.style.height = '1px'
  video.setAttribute('aria-hidden', 'true')
  return video
}

function waitForVideo(video) {
  if (video.readyState >= 2) return Promise.resolve()

  return new Promise((resolve, reject) => {
    const handleLoaded = () => {
      cleanup()
      resolve()
    }
    const handleError = () => {
      cleanup()
      reject(new Error('摄像头画面无法读取'))
    }
    const cleanup = () => {
      video.removeEventListener('loadeddata', handleLoaded)
      video.removeEventListener('error', handleError)
    }

    video.addEventListener('loadeddata', handleLoaded, { once: true })
    video.addEventListener('error', handleError, { once: true })
  })
}

function toScreenLandmarks(landmarks, viewport) {
  return landmarks.map((landmark) => ({
    x: (1 - landmark.x) * viewport.width,
    y: landmark.y * viewport.height,
    z: landmark.z || 0
  }))
}

function smoothPointer(previous, next) {
  if (!previous) return next
  return {
    x: previous.x + (next.x - previous.x) * POINTER_SMOOTHING,
    y: previous.y + (next.y - previous.y) * POINTER_SMOOTHING,
    z: next.z
  }
}

async function createLandmarker({ wasmBaseUrl, modelUrl }) {
  const vision = await FilesetResolver.forVisionTasks(wasmBaseUrl)
  const baseOptions = {
    modelAssetPath: modelUrl,
    delegate: 'GPU'
  }
  const options = {
    baseOptions,
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.58,
    minHandPresenceConfidence: 0.58,
    minTrackingConfidence: 0.55
  }

  try {
    return await HandLandmarker.createFromOptions(vision, options)
  } catch (error) {
    console.warn('[CloudShadow] GPU hand landmarker failed, fallback to CPU.', error)
    return HandLandmarker.createFromOptions(vision, {
      ...options,
      baseOptions: {
        ...baseOptions,
        delegate: 'CPU'
      }
    })
  }
}

export function createHandGestureTracker({
  wasmBaseUrl = DEFAULT_WASM_BASE_URL,
  modelUrl = DEFAULT_MODEL_URL,
  onFrame,
  onStatus,
  onError
} = {}) {
  let video = null
  let stream = null
  let landmarker = null
  let rafId = 0
  let running = false
  let loading = false
  let lastPointer = null
  let pinchLocked = false

  const notifyStatus = (status) => onStatus?.(status)
  const notifyError = (error) => onError?.(error)

  async function ensureLandmarker() {
    if (landmarker) return landmarker
    notifyStatus('loading-model')
    landmarker = await createLandmarker({ wasmBaseUrl, modelUrl })
    return landmarker
  }

  async function ensureCamera() {
    if (!window.isSecureContext) {
      throw new Error('当前页面不是安全上下文，请使用 HTTPS 或 localhost 调试手势识别')
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前浏览器不支持摄像头访问')
    }

    notifyStatus('request-camera')
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 960 },
        height: { ideal: 720 }
      },
      audio: false
    })
    video = createHiddenVideo()
    video.srcObject = stream
    await video.play()
    await waitForVideo(video)
  }

  function emitEmptyFrame() {
    lastPointer = null
    pinchLocked = false
    onFrame?.({
      hasHand: false,
      landmarks: [],
      pointer: null,
      pinchRatio: null,
      pinchStarted: false
    })
  }

  function analyzeFrame(result) {
    const landmarks = result.landmarks?.[0]
    if (!landmarks?.length) {
      emitEmptyFrame()
      return
    }

    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight
    }
    const screenLandmarks = toScreenLandmarks(landmarks, viewport)
    const indexTip = screenLandmarks[8]
    const thumbTip = screenLandmarks[4]
    const indexMcp = screenLandmarks[5]
    const pinkyMcp = screenLandmarks[17]
    const palmWidth = Math.max(distance(indexMcp, pinkyMcp), 1)
    const pinchRatio = distance(thumbTip, indexTip) / palmWidth
    const pointer = smoothPointer(lastPointer, indexTip)
    let pinchStarted = false

    if (!pinchLocked && pinchRatio < PINCH_START_RATIO) {
      pinchStarted = true
      pinchLocked = true
    } else if (pinchLocked && pinchRatio > PINCH_RELEASE_RATIO) {
      pinchLocked = false
    }

    lastPointer = pointer
    onFrame?.({
      hasHand: true,
      landmarks: screenLandmarks,
      pointer,
      pinchRatio,
      pinchStarted
    })
  }

  function loop() {
    if (!running) return

    try {
      if (video?.readyState >= 2 && landmarker) {
        analyzeFrame(landmarker.detectForVideo(video, performance.now()))
      }
    } catch (error) {
      notifyError(error)
    }

    rafId = window.requestAnimationFrame(loop)
  }

  async function start() {
    if (running || loading) return

    loading = true
    try {
      await ensureLandmarker()
      await ensureCamera()
      running = true
      notifyStatus('running')
      loop()
    } catch (error) {
      notifyError(error)
      stop()
    } finally {
      loading = false
    }
  }

  function stop() {
    running = false
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }

    stream?.getTracks().forEach((track) => track.stop())
    stream = null
    if (video) {
      video.pause()
      video.srcObject = null
      video.remove()
      video = null
    }
    emitEmptyFrame()
    notifyStatus('idle')
  }

  function destroy() {
    stop()
    landmarker?.close()
    landmarker = null
  }

  return {
    start,
    stop,
    destroy,
    get running() {
      return running
    }
  }
}
