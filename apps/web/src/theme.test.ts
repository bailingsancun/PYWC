import { describe, expect, it } from 'vitest'
import { applyCloudShadowCssVariables, createCloudShadowScheme, CLOUD_SHADOW_SEED } from './theme'

describe('Cloud-Shadow Material theme', () => {
  it('generates distinct accessible semantic schemes for light and dark modes', () => {
    const light = createCloudShadowScheme(CLOUD_SHADOW_SEED, false)
    const dark = createCloudShadowScheme(CLOUD_SHADOW_SEED, true)

    expect(light.surface).not.toBe(dark.surface)
    expect(light.onSurface).not.toBe(dark.onSurface)
    expect(light.primary).toMatch(/^#[0-9a-f]{6}$/)
    expect(dark.primaryContainer).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('applies both MD3 roles and Cloud-Shadow compatibility aliases', () => {
    const target = document.createElement('div')
    const colors = createCloudShadowScheme(CLOUD_SHADOW_SEED, false)
    applyCloudShadowCssVariables(colors, target)

    expect(target.style.getPropertyValue('--cs-sys-color-primary')).toBe(colors.primary)
    expect(target.style.getPropertyValue('--cs-sys-color-surface-low')).toBe(colors.surfaceContainerLow)
    expect(target.style.getPropertyValue('--cs-sys-color-deep-jade')).toBe(colors.onSecondaryContainer)
  })
})
