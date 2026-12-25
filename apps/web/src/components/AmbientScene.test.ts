import { describe, expect, it } from 'vitest'
import { createCloudShadowScheme, CLOUD_SHADOW_SEED } from '../theme'
import { paletteFromScheme } from './AmbientScene'

describe('AmbientScene theme palette', () => {
  it('uses the current generated MD3 scheme instead of DOM variables', () => {
    const light = createCloudShadowScheme(CLOUD_SHADOW_SEED, false)
    const dark = createCloudShadowScheme(CLOUD_SHADOW_SEED, true)

    document.documentElement.style.setProperty('--cs-sys-color-primary', dark.primary)

    expect(paletteFromScheme(light)).toEqual({
      primary: light.primary,
      secondary: light.secondary,
      tertiary: light.tertiary,
      outline: light.outline,
      onSurface: light.onSurface,
    })
    expect(paletteFromScheme(light)).not.toEqual(paletteFromScheme(dark))
  })
})
