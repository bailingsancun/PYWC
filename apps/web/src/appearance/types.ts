export type ThemeMode = 'light' | 'dark' | 'system'

export type AppearancePreferences = {
  themeMode: ThemeMode
  magneticCursorEnabled: boolean
}

export type StoredAppearance = {
  version: 1
  appearance: AppearancePreferences
  changedAt: string
}

export type UserPreferences = {
  version: 1
  revision: number
  appearance: AppearancePreferences
  updatedAt: string
}

export const defaultAppearance: AppearancePreferences = {
  themeMode: 'system',
  magneticCursorEnabled: true,
}
