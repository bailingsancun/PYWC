import { defaultAppearance, type AppearancePreferences, type StoredAppearance, type ThemeMode } from './types'

const ANONYMOUS_KEY = 'cloud-shadow.appearance.anonymous.v1'
const BOOTSTRAP_KEY = 'cloud-shadow.appearance.bootstrap.v1'
const USER_KEY_PREFIX = 'cloud-shadow.appearance.user.v1.'
const MERGED_KEY_PREFIX = 'cloud-shadow.appearance.merged.v1.'

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system'
}

function parseStored(value: string | null): StoredAppearance | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as Partial<StoredAppearance>
    if (
      parsed.version !== 1
      || !parsed.appearance
      || !isThemeMode(parsed.appearance.themeMode)
      || typeof parsed.appearance.magneticCursorEnabled !== 'boolean'
      || typeof parsed.changedAt !== 'string'
      || Number.isNaN(Date.parse(parsed.changedAt))
    ) return null
    return {
      version: 1,
      appearance: {
        themeMode: parsed.appearance.themeMode,
        magneticCursorEnabled: parsed.appearance.magneticCursorEnabled,
      },
      changedAt: parsed.changedAt,
    }
  } catch {
    return null
  }
}

function read(key: string) {
  if (typeof window === 'undefined') return null
  try {
    return parseStored(window.localStorage.getItem(key))
  } catch {
    return null
  }
}

function write(key: string, value: StoredAppearance) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Appearance remains active for the current page in restricted storage modes.
  }
}

export function loadAnonymousAppearance(): StoredAppearance {
  return read(ANONYMOUS_KEY) ?? {
    version: 1,
    appearance: defaultAppearance,
    changedAt: new Date(0).toISOString(),
  }
}

export function saveAnonymousAppearance(value: StoredAppearance) {
  write(ANONYMOUS_KEY, value)
}

export function saveBootstrapAppearance(value: StoredAppearance) {
  write(BOOTSTRAP_KEY, value)
}

export function loadUserAppearance(userId: string) {
  return read(`${USER_KEY_PREFIX}${userId}`)
}

export function saveUserAppearance(userId: string, value: StoredAppearance) {
  write(`${USER_KEY_PREFIX}${userId}`, value)
}

export function hasMergedAnonymousAppearance(userId: string) {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(`${MERGED_KEY_PREFIX}${userId}`) === 'true'
  } catch {
    return false
  }
}

export function markAnonymousAppearanceMerged(userId: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${MERGED_KEY_PREFIX}${userId}`, 'true')
  } catch {
    // A later login can safely repeat the timestamp comparison.
  }
}

export function newestStoredAppearance(...values: Array<StoredAppearance | null>) {
  return values.filter((value): value is StoredAppearance => Boolean(value)).sort(
    (left, right) => Date.parse(right.changedAt) - Date.parse(left.changedAt),
  )[0] ?? null
}

export function createStoredAppearance(appearance: AppearancePreferences): StoredAppearance {
  return { version: 1, appearance, changedAt: new Date().toISOString() }
}
