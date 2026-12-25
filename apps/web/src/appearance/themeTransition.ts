type ViewTransitionLike = {
  ready: Promise<void>
  finished: Promise<void>
  skipTransition: () => void
}

type TransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike
}

export async function runThemeTransition(trigger: HTMLElement | null, update: () => void) {
  const documentWithTransition = document as TransitionDocument
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!trigger || reducedMotion || document.visibilityState === 'hidden' || !documentWithTransition.startViewTransition) {
    update()
    return
  }

  const bounds = trigger.getBoundingClientRect()
  const x = Math.max(0, Math.min(window.innerWidth, bounds.left + bounds.width / 2))
  const y = Math.max(0, Math.min(window.innerHeight, bounds.top + bounds.height / 2))
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const transition = documentWithTransition.startViewTransition(update)
  try {
    await transition.ready
    const animation = document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      {
        duration: 620,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
        fill: 'both',
        pseudoElement: '::view-transition-new(root)',
      },
    )
    await Promise.allSettled([transition.finished, animation.finished])
  } catch {
    transition.skipTransition()
  }
}
