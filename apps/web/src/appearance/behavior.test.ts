import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveEffectiveMode } from './AppearanceContext'
import { runThemeTransition } from './themeTransition'

describe('appearance behavior', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('resolves System mode from the operating-system preference', () => {
    expect(resolveEffectiveMode('system', true)).toBe('dark')
    expect(resolveEffectiveMode('system', false)).toBe('light')
    expect(resolveEffectiveMode('light', true)).toBe('light')
    expect(resolveEffectiveMode('dark', false)).toBe('dark')
  })

  it('applies the theme without View Transition when reduced motion is requested', async () => {
    const startViewTransition = vi.fn()
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('matchMedia', matchMedia)
    Object.defineProperty(document, 'startViewTransition', { configurable: true, value: startViewTransition })
    const update = vi.fn()

    await runThemeTransition(document.createElement('button'), update)

    expect(update).toHaveBeenCalledOnce()
    expect(startViewTransition).not.toHaveBeenCalled()
  })
})
