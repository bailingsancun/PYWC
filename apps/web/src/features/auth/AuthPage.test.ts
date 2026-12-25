import { describe, expect, it } from 'vitest'
import { safeRedirect } from './AuthPage'

describe('safeRedirect', () => {
  it('keeps local paths and rejects external protocol-relative redirects', () => {
    expect(safeRedirect('/explore/puppets')).toBe('/explore/puppets')
    expect(safeRedirect('//attacker.example/path')).toBe('/account')
    expect(safeRedirect('https://attacker.example')).toBe('/account')
  })
})
