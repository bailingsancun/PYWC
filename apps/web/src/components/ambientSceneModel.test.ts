import { describe, expect, it } from 'vitest'
import { resolveAmbientScene } from './ambientSceneModel'

describe('resolveAmbientScene', () => {
  it('keeps the history page on its dedicated atmosphere', () => {
    expect(resolveAmbientScene('/explore/history')).toBeNull()
  })

  it('assigns semantic scenes to regular product pages', () => {
    expect(resolveAmbientScene('/explore')?.kind).toBe('explore')
    expect(resolveAmbientScene('/explore/puppets')?.kind).toBe('puppets')
    expect(resolveAmbientScene('/explore/regions', '?tradition=shanxi')).toEqual({
      kind: 'regions',
      sceneKey: '/explore/regions?tradition=shanxi',
    })
    expect(resolveAmbientScene('/explore/craft')?.kind).toBe('craft')
    expect(resolveAmbientScene('/archive/019fb000')?.kind).toBe('detail')
    expect(resolveAmbientScene('/account')?.kind).toBe('account')
  })

  it('uses quiet scenes for utility routes', () => {
    expect(resolveAmbientScene('/auth')?.kind).toBe('auth')
    expect(resolveAmbientScene('/privacy')?.kind).toBe('legal')
    expect(resolveAmbientScene('/missing')?.kind).toBe('not-found')
  })
})
