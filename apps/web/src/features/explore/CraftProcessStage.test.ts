import { describe, expect, it } from 'vitest'
import { nextCraftStep } from './craftProcessMotion'

describe('nextCraftStep', () => {
  it('moves immediately by one step in the wheel direction', () => {
    expect(nextCraftStep(2, 1, 8)).toBe(3)
    expect(nextCraftStep(2, 120, 8)).toBe(3)
    expect(nextCraftStep(2, -1, 8)).toBe(1)
  })

  it('keeps the sequence inside its boundaries', () => {
    expect(nextCraftStep(0, -120, 8)).toBe(0)
    expect(nextCraftStep(7, 120, 8)).toBe(7)
    expect(nextCraftStep(3, 0, 8)).toBe(3)
  })
})
