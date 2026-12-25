import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/request'
import { useAuth } from '../auth/AuthContext'
import { applyCloudShadowCssVariables, buildCloudShadowTheme, CLOUD_SHADOW_SEED, type CloudShadowColorScheme } from '../theme'
import {
  createStoredAppearance,
  hasMergedAnonymousAppearance,
  loadAnonymousAppearance,
  loadUserAppearance,
  markAnonymousAppearanceMerged,
  newestStoredAppearance,
  saveAnonymousAppearance,
  saveBootstrapAppearance,
  saveUserAppearance,
} from './storage'
import { runThemeTransition } from './themeTransition'
import { type AppearancePreferences, type StoredAppearance, type ThemeMode, type UserPreferences } from './types'

type SyncStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'error'

type AppearanceContextValue = {
  appearance: AppearancePreferences
  colors: CloudShadowColorScheme
  effectiveMode: 'light' | 'dark'
  syncStatus: SyncStatus
  setThemeMode: (mode: ThemeMode, trigger?: HTMLElement | null) => void
  setMagneticCursorEnabled: (enabled: boolean) => void
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null)

export function resolveEffectiveMode(mode: ThemeMode, systemDark: boolean): 'light' | 'dark' {
  return mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
}

function isServerPreferences(value: unknown): value is UserPreferences {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<UserPreferences>
  return candidate.version === 1
    && typeof candidate.revision === 'number'
    && typeof candidate.updatedAt === 'string'
    && Boolean(candidate.appearance)
    && ['light', 'dark', 'system'].includes(candidate.appearance?.themeMode ?? '')
    && typeof candidate.appearance?.magneticCursorEnabled === 'boolean'
}

function asStored(value: UserPreferences): StoredAppearance {
  return { version: 1, appearance: value.appearance, changedAt: value.updatedAt }
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  const initial = useMemo(loadAnonymousAppearance, [])
  const [appearance, setAppearance] = useState(initial.appearance)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const serverRef = useRef<UserPreferences | null>(null)
  const activeUserRef = useRef<string | null>(null)
  const saveQueueRef = useRef(Promise.resolve())

  const effectiveMode = resolveEffectiveMode(appearance.themeMode, systemDark)
  const material = useMemo(
    () => buildCloudShadowTheme(CLOUD_SHADOW_SEED, effectiveMode === 'dark'),
    [effectiveMode],
  )

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    applyCloudShadowCssVariables(material.colors, root)
    root.dataset.colorScheme = effectiveMode
    root.style.colorScheme = effectiveMode
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', material.colors.surface)
  }, [effectiveMode, material.colors])

  useEffect(() => {
    if (!ready) return
    saveBootstrapAppearance({ version: 1, appearance, changedAt: new Date().toISOString() })
  }, [appearance, ready])

  const persistToServer = useCallback((userId: string, stored: StoredAppearance) => {
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      if (activeUserRef.current !== userId) return
      setSyncStatus('saving')
      let server = serverRef.current
      if (!server) {
        const result = await api.GET('/users/me/preferences')
        if (!result.data || !isServerPreferences(result.data)) throw new Error('无法读取外观偏好')
        server = result.data
      }
      let result = await api.PATCH('/users/me/preferences', {
        body: { appearance: stored.appearance, expectedRevision: server.revision },
      })
      if (result.response.status === 409) {
        const latest = await api.GET('/users/me/preferences')
        if (!latest.data || !isServerPreferences(latest.data)) throw new Error('无法解决外观偏好冲突')
        server = latest.data
        if (Date.parse(stored.changedAt) <= Date.parse(server.updatedAt)) {
          serverRef.current = server
          saveUserAppearance(userId, asStored(server))
          setAppearance(server.appearance)
          setSyncStatus('saved')
          return
        }
        result = await api.PATCH('/users/me/preferences', {
          body: { appearance: stored.appearance, expectedRevision: server.revision },
        })
      }
      if (!result.data || !isServerPreferences(result.data)) throw new Error('无法保存外观偏好')
      serverRef.current = result.data
      saveUserAppearance(userId, asStored(result.data))
      setSyncStatus('saved')
    }).catch(() => {
      if (activeUserRef.current === userId) setSyncStatus('error')
    })
  }, [])

  useEffect(() => {
    if (!ready) return
    const userId = user?.id ?? null
    activeUserRef.current = userId
    serverRef.current = null
    if (!userId) {
      const anonymous = loadAnonymousAppearance()
      setAppearance(anonymous.appearance)
      setSyncStatus('idle')
      return
    }

    const cached = loadUserAppearance(userId)
    if (cached) {
      setAppearance(cached.appearance)
    }
    setSyncStatus('loading')
    void api.GET('/users/me/preferences').then((result) => {
      if (activeUserRef.current !== userId) return
      if (!result.data || !isServerPreferences(result.data)) throw new Error('invalid preferences response')
      const server = result.data
      serverRef.current = server
      const anonymous = hasMergedAnonymousAppearance(userId) ? null : loadAnonymousAppearance()
      const local = newestStoredAppearance(cached, anonymous)
      if (local && Date.parse(local.changedAt) > Date.parse(server.updatedAt)) {
        setAppearance(local.appearance)
        saveUserAppearance(userId, local)
        persistToServer(userId, local)
      } else {
        const stored = asStored(server)
        setAppearance(server.appearance)
        saveUserAppearance(userId, stored)
        setSyncStatus('saved')
      }
      markAnonymousAppearanceMerged(userId)
    }).catch(() => {
      if (activeUserRef.current === userId) setSyncStatus('error')
    })
  }, [persistToServer, ready, user?.id])

  const updateAppearance = useCallback((next: AppearancePreferences) => {
    const stored = createStoredAppearance(next)
    setAppearance(next)
    const userId = activeUserRef.current
    if (userId) {
      saveUserAppearance(userId, stored)
      persistToServer(userId, stored)
    } else {
      saveAnonymousAppearance(stored)
    }
  }, [persistToServer])

  const setThemeMode = useCallback((mode: ThemeMode, trigger?: HTMLElement | null) => {
    if (mode === appearance.themeMode) return
    void runThemeTransition(trigger ?? null, () => updateAppearance({ ...appearance, themeMode: mode }))
  }, [appearance, updateAppearance])

  const setMagneticCursorEnabled = useCallback((enabled: boolean) => {
    if (enabled === appearance.magneticCursorEnabled) return
    updateAppearance({ ...appearance, magneticCursorEnabled: enabled })
  }, [appearance, updateAppearance])

  const value = useMemo<AppearanceContextValue>(() => ({
    appearance,
    colors: material.colors,
    effectiveMode,
    syncStatus,
    setThemeMode,
    setMagneticCursorEnabled,
  }), [appearance, effectiveMode, material.colors, setMagneticCursorEnabled, setThemeMode, syncStatus])

  return (
    <AppearanceContext.Provider value={value}>
      <ThemeProvider theme={material.theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </AppearanceContext.Provider>
  )
}

export function useAppearance() {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('useAppearance must be used within AppearanceProvider')
  return value
}
