import { describe, expect, it } from 'vitest'
import { createCraftTitleAnimation } from './CraftKineticTitle'

describe('createCraftTitleAnimation', () => {
  it('creates an independently colored layer for every glyph', () => {
    const animation = createCraftTitleAnimation('从一张皮开始', ['#171413', '#8b2e2e', '#315c56', '#8a6b28'], 'ambient')
    const textLayers = animation.layers.filter((layer) => layer.ty === 5)

    expect(textLayers).toHaveLength(6)
    expect(textLayers.map((layer) => layer.t.d.k[0]?.s.t).join('')).toBe('从一张皮开始')
    expect(new Set(textLayers.map((layer) => layer.t.d.k[0]?.s.fc.join(','))).size).toBe(4)
  })

  it('uses a readable held frame for a one-shot step reveal', () => {
    const animation = createCraftTitleAnimation('雕刻', ['#f8f3e8', '#e8a19f'], 'reveal')
    const firstLayer = animation.layers[0]
    const opacityKeys = firstLayer.ks.o.k

    expect(Array.isArray(opacityKeys)).toBe(true)
    if (!Array.isArray(opacityKeys)) throw new Error('reveal opacity must be animated')
    expect(opacityKeys[0]?.s).toEqual([0])
    expect(opacityKeys.at(-1)?.s).toEqual([100])
    expect(animation.op).toBe(120)
  })
})
