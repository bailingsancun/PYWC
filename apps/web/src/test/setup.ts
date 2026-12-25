import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

vi.mock('lottie-web/build/player/lottie_svg', () => ({
  default: {
    loadAnimation: () => ({
      addEventListener: vi.fn(),
      destroy: vi.fn(),
      goToAndStop: vi.fn(),
      pause: vi.fn(),
      play: vi.fn(),
      setSpeed: vi.fn(),
    }),
  },
}))
