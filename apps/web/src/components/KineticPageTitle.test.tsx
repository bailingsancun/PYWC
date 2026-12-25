import { describe, expect, it } from 'vitest'
import { createKineticTitleAnimation } from './KineticPageTitle'

describe('createKineticTitleAnimation', () => {
  it('gives every title glyph its own motion layer with safe horizontal spacing', () => {
    const animation = createKineticTitleAnimation('影偶与藏品图鉴')
    const textLayers = animation.layers.filter((layer) => layer.ty === 5)

    expect(textLayers).toHaveLength(7)
    expect(textLayers.map((layer) => layer.t?.d.k[0]?.s.t).join('')).toBe('影偶与藏品图鉴')
    const xPositions = textLayers.map((layer) => layer.ks.p.k[0]?.s[0] as number)
    expect(xPositions[1] - xPositions[0]).toBeGreaterThanOrEqual(110)
  })
})
