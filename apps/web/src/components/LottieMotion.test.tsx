import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LottieMotion } from './LottieMotion'

const lottie = vi.hoisted(() => ({
  addEventListener: vi.fn(),
  destroy: vi.fn(),
  goToAndStop: vi.fn(),
  loadAnimation: vi.fn(),
  pause: vi.fn(),
  play: vi.fn(),
  setSpeed: vi.fn(),
}))

vi.mock('lottie-web/build/player/lottie_svg', () => ({
  default: { loadAnimation: lottie.loadAnimation },
}))

describe('LottieMotion', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Object.values(lottie).forEach((mock) => mock.mockClear())
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: undefined })
  })

  it('shows the configured still frame when reduced motion is requested', async () => {
    lottie.loadAnimation.mockReturnValue({
      addEventListener: lottie.addEventListener,
      destroy: lottie.destroy,
      goToAndStop: lottie.goToAndStop,
      pause: lottie.pause,
      play: lottie.play,
      setSpeed: lottie.setSpeed,
      isLoaded: true,
    })
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn().mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }) })

    const { unmount } = render(
      <LottieMotion
        ariaLabel="Animated wordmark"
        reducedMotionFrame={96}
        src="/wordmark.json"
      />,
    )

    await waitFor(() => expect(lottie.loadAnimation).toHaveBeenCalledOnce())
    expect(lottie.setSpeed).toHaveBeenCalledWith(1)
    expect(lottie.goToAndStop).toHaveBeenCalledWith(96, true)

    unmount()
    expect(lottie.destroy).toHaveBeenCalledOnce()
  })

  it('reports ready when an inline animation loaded before DOMLoaded subscription', async () => {
    const onReady = vi.fn()
    lottie.loadAnimation.mockImplementation(({ container }: { container: HTMLElement }) => {
      container.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
      return {
      addEventListener: lottie.addEventListener,
      destroy: lottie.destroy,
      goToAndStop: lottie.goToAndStop,
      pause: lottie.pause,
      play: lottie.play,
      setSpeed: lottie.setSpeed,
      isLoaded: true,
      }
    })

    render(<LottieMotion animationData={{ v: '5.13.0' }} ariaLabel="标题动画" onReady={onReady} />)

    await waitFor(() => expect(onReady).toHaveBeenCalledOnce())
  })
})
