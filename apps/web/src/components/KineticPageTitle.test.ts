import { describe, expect, it } from 'vitest'
import { createKineticTitleAnimation } from './KineticPageTitle'

describe('createKineticTitleAnimation', () => {
  it('creates a local, transparent text animation with a settled final frame', () => {
    const title = '一方水土，一套影法'
    const animation = createKineticTitleAnimation(title)

    expect(animation.w).toBeGreaterThan(850)
    expect(animation.h).toBe(180)
    expect(animation.op).toBe(240)
    expect(animation.assets).toEqual([])
    expect(animation.layers).toHaveLength(Array.from(title).length + 1)
    expect(animation.fonts.list[0]?.fFamily).toBe('ZCOOL XiaoWei')
  })
})
