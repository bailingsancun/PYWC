import { beforeEach, describe, expect, it } from 'vitest'
import {
  createStoredAppearance,
  hasMergedAnonymousAppearance,
  loadAnonymousAppearance,
  loadUserAppearance,
  markAnonymousAppearanceMerged,
  newestStoredAppearance,
  saveAnonymousAppearance,
  saveUserAppearance,
} from './storage'

describe('appearance storage', () => {
  beforeEach(() => window.localStorage.clear())

  it('uses System and enables the magnetic cursor by default', () => {
    expect(loadAnonymousAppearance().appearance).toEqual({
      themeMode: 'system',
      magneticCursorEnabled: true,
    })
  })

  it('keeps anonymous and account preferences isolated', () => {
    const anonymous = createStoredAppearance({ themeMode: 'dark', magneticCursorEnabled: false })
    const account = { ...createStoredAppearance({ themeMode: 'light', magneticCursorEnabled: true }), changedAt: new Date(Date.now() + 1_000).toISOString() }
    saveAnonymousAppearance(anonymous)
    saveUserAppearance('user-a', account)

    expect(loadAnonymousAppearance()).toEqual(anonymous)
    expect(loadUserAppearance('user-a')).toEqual(account)
    expect(loadUserAppearance('user-b')).toBeNull()
    expect(newestStoredAppearance(anonymous, account)).toEqual(account)
  })

  it('records the one-time anonymous merge per account', () => {
    expect(hasMergedAnonymousAppearance('user-a')).toBe(false)
    markAnonymousAppearanceMerged('user-a')
    expect(hasMergedAnonymousAppearance('user-a')).toBe(true)
    expect(hasMergedAnonymousAppearance('user-b')).toBe(false)
  })

  it('rejects malformed stored values', () => {
    window.localStorage.setItem('cloud-shadow.appearance.anonymous.v1', '{"version":1,"appearance":{"themeMode":"sepia"}}')
    expect(loadAnonymousAppearance().appearance.themeMode).toBe('system')
  })
})
