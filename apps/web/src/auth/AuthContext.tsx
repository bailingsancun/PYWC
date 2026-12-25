import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { api, type ApiAuthentication, type ApiUser, renewSession, setAuthentication, subscribeToAuthentication } from '../api/request'

type LoginInput = {
  email: string
  password: string
  remember: boolean
}

type RegisterInput = {
  email: string
  password: string
  displayName: string
  termsAccepted: true
  privacyAccepted: true
}

type AuthContextValue = {
  user: ApiUser | null
  ready: boolean
  login: (input: LoginInput) => Promise<ApiUser>
  register: (input: RegisterInput) => Promise<ApiUser>
  logout: () => Promise<void>
  updateProfile: (displayName: string) => Promise<ApiUser>
  requestVerification: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeToAuthentication((authentication) => {
      setUser(authentication?.user ?? null)
    })
    void renewSession()
      .then((authentication) => setUser(authentication?.user ?? null))
      .finally(() => setReady(true))
    return unsubscribe
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    async login(input) {
      const { data, error } = await api.POST('/sessions', { body: input })
      if (!data) throw error
      setAuthentication(data)
      setUser(data.user)
      return data.user
    },
    async register(input) {
      const { data, error } = await api.POST('/users', { body: input })
      if (!data) throw error
      return data
    },
    async logout() {
      const currentSession = user ? await currentSessionId() : null
      try {
        if (currentSession) await api.DELETE('/sessions/{sessionId}', { params: { path: { sessionId: currentSession } } })
      } finally {
        setAuthentication(null)
        setUser(null)
      }
    },
    async updateProfile(displayName) {
      const { data, error } = await api.PATCH('/users/me', { body: { displayName, locale: 'zh-CN' } })
      if (!data) throw error
      setUser(data)
      return data
    },
    async requestVerification() {
      const { response, error } = await api.POST('/email-verification-requests')
      if (!response.ok) throw error
    },
  }), [ready, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

async function currentSessionId() {
  const { data } = await api.GET('/users/me/sessions')
  return data?.items.find((session) => session.current)?.id ?? null
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}

export function hasInternalPermission(user: ApiUser | null) {
  return user?.permissions.includes('content.read.internal') ?? false
}

export type { ApiAuthentication }
