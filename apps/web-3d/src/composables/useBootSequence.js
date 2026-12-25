import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useBootSequence(options = {}) {
  const duration = options.duration ?? 2600
  const settleDelay = options.settleDelay ?? 220
  const morphDuration = options.morphDuration ?? 1100
  const openingDuration = options.openingDuration ?? 1800
  const tickRate = options.tickRate ?? 16
  const waitForReady = Boolean(options.waitForReady)
  const waitingProgress = Math.min(98, Math.max(1, options.waitingProgress ?? 90))

  const loadingProgress = ref(0)
  const revealProgress = ref(0)
  const isLoading = ref(true)
  const isLeaving = ref(false)
  const isIntroActive = ref(false)
  const loadingPhase = ref('loading')

  let loadTimer = 0
  let transitionTimer = 0
  let settleTimer = 0
  let hasCompleted = false
  let minimumDurationElapsed = false
  let ready = !waitForReady

  function getNow() {
    return globalThis.performance?.now?.() ?? Date.now()
  }

  function easeOutCubic(value) {
    return 1 - Math.pow(1 - value, 3)
  }

  function easeInOutCubic(value) {
    const x = Math.min(1, Math.max(0, value))
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
  }

  function stopLoadingTimer() {
    window.clearInterval(loadTimer)
    loadTimer = 0
  }

  function stopTransitionTimer() {
    window.clearInterval(transitionTimer)
    transitionTimer = 0
  }

  function startTransition() {
    loadingPhase.value = 'morphing'
    isIntroActive.value = true
    const start = getNow()
    const transitionDuration = morphDuration + openingDuration

    function tick() {
      const elapsed = getNow() - start
      const raw = Math.min(elapsed / transitionDuration, 1)
      const morphRatio = morphDuration / transitionDuration
      const openingRatio = openingDuration / transitionDuration
      const phaseProgress = raw < morphDuration / transitionDuration
        ? raw
        : morphRatio + easeInOutCubic((elapsed - morphDuration) / openingDuration) * openingRatio

      revealProgress.value = Math.min(1, phaseProgress)

      if (elapsed >= morphDuration && loadingPhase.value !== 'opening') {
        loadingPhase.value = 'opening'
        isLeaving.value = true
      }

      if (raw >= 1) {
        stopTransitionTimer()
        loadingPhase.value = 'done'
        revealProgress.value = 1
        isLoading.value = false
        isLeaving.value = false
      }
    }

    tick()
    transitionTimer = window.setInterval(tick, tickRate)
  }

  function complete() {
    if (hasCompleted) return
    hasCompleted = true
    stopLoadingTimer()
    loadingProgress.value = 100
    loadingPhase.value = 'settling'
    settleTimer = window.setTimeout(startTransition, settleDelay)
  }

  function markReady() {
    ready = true
    if (minimumDurationElapsed) complete()
  }

  function setProgress(value) {
    if (hasCompleted || !Number.isFinite(value)) return
    loadingProgress.value = Math.max(
      loadingProgress.value,
      Math.min(99, Math.max(0, Math.round(value)))
    )
  }

  onMounted(() => {
    const start = getNow()

    function tick() {
      const raw = Math.min((getNow() - start) / duration, 1)
      const eased = easeOutCubic(raw)
      const progressCeiling = waitForReady ? waitingProgress : 100
      setProgress(eased * progressCeiling)

      if (raw >= 1) {
        minimumDurationElapsed = true
        stopLoadingTimer()
        if (ready) complete()
      }
    }

    tick()
    loadTimer = window.setInterval(tick, tickRate)
  })

  onBeforeUnmount(() => {
    stopLoadingTimer()
    stopTransitionTimer()
    window.clearTimeout(settleTimer)
  })

  return {
    loadingProgress,
    revealProgress,
    isLoading,
    isLeaving,
    isIntroActive,
    loadingPhase,
    setProgress,
    markReady,
    complete
  }
}
