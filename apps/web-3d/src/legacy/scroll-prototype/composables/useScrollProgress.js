import { onBeforeUnmount, onMounted, ref } from 'vue'

function clamp(value) {
  return Math.min(1, Math.max(0, value))
}

export function useScrollProgress(options = {}) {
  const scrollProgress = ref(0)
  let originalScrollRestoration = 'auto'

  function resetScrollToTop() {
    window.scrollTo(0, 0)
    updateScrollProgress()
  }

  function updateScrollProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight
    scrollProgress.value = scrollable > 0 ? clamp(window.scrollY / scrollable) : 0
  }

  onMounted(() => {
    if ('scrollRestoration' in window.history) {
      originalScrollRestoration = window.history.scrollRestoration
      window.history.scrollRestoration = 'manual'
    }
    if (options.resetOnMount) {
      resetScrollToTop()
    }
    updateScrollProgress()
    window.addEventListener('scroll', updateScrollProgress, { passive: true })
    window.addEventListener('resize', updateScrollProgress)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', updateScrollProgress)
    window.removeEventListener('resize', updateScrollProgress)
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = originalScrollRestoration
    }
  })

  return {
    scrollProgress,
    updateScrollProgress,
    resetScrollToTop
  }
}
