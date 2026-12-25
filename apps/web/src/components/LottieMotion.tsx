import type { AnimationItem } from 'lottie-web/build/player/lottie_svg'
import { useEffect, useRef } from 'react'

type LottieMotionProps = {
  animationData?: Record<string, unknown>
  ariaLabel: string
  className?: string
  decorative?: boolean
  loop?: boolean
  reducedMotionFrame?: number
  speed?: number
  src?: string
  playOnce?: boolean
  onReady?: () => void
  readyWhen?: (host: HTMLDivElement) => boolean
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function LottieMotion({
  animationData,
  ariaLabel,
  className,
  decorative = false,
  loop = true,
  reducedMotionFrame = 0,
  speed = 1,
  src,
  playOnce = false,
  onReady,
  readyWhen,
}: LottieMotionProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host || (!animationData && !src)) return
    const motionQuery = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION_QUERY) : null
    let animation: AnimationItem | null = null
    let observer: IntersectionObserver | null = null
    let disposed = false
    let visible = false
    let completed = false
    let readyNotified = false
    let readyFrame = 0

    const notifyReady = () => {
      if (readyNotified || disposed) return true
      const ready = readyWhen ? readyWhen(host) : Boolean(host.querySelector('svg'))
      if (!ready) return false
      readyNotified = true
      onReady?.()
      return true
    }

    const scheduleReadyCheck = () => {
      if (!onReady || notifyReady()) return
      readyFrame = window.requestAnimationFrame(scheduleReadyCheck)
    }

    const updateMotion = (event: MediaQueryListEvent) => {
      if (!animation) return
      if (event.matches) animation.goToAndStop(reducedMotionFrame, true)
      else if (visible && !completed) animation.play()
    }

    motionQuery?.addEventListener?.('change', updateMotion)
    void import('lottie-web/build/player/lottie_svg').then(({ default: lottie }) => {
      if (disposed) return
      const source = src
        ? { path: src }
        : { animationData: structuredClone(animationData as Record<string, unknown>) }
      animation = lottie.loadAnimation({
        container: host,
        renderer: 'svg',
        loop: playOnce ? false : loop,
        autoplay: false,
        ...source,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          focusable: false,
          title: ariaLabel,
          description: '',
        },
      })
      animation.addEventListener('DOMLoaded', scheduleReadyCheck)
      if (animation.isLoaded) scheduleReadyCheck()
      animation.setSpeed(speed)
      animation.addEventListener('complete', () => { completed = true })
      if (motionQuery?.matches) {
        animation.goToAndStop(reducedMotionFrame, true)
      } else if (typeof IntersectionObserver === 'undefined') {
        visible = true
        animation.play()
      } else {
        observer = new IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting)
          if (!animation || completed) return
          if (visible) animation.play()
          else animation.pause()
        }, { rootMargin: '120px 0px', threshold: 0.08 })
        observer.observe(host)
      }
    })
    return () => {
      disposed = true
      window.cancelAnimationFrame(readyFrame)
      motionQuery?.removeEventListener?.('change', updateMotion)
      observer?.disconnect()
      animation?.destroy()
    }
  }, [animationData, ariaLabel, loop, onReady, playOnce, readyWhen, reducedMotionFrame, speed, src])

  return (
    <div
      ref={hostRef}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : ariaLabel}
    />
  )
}
