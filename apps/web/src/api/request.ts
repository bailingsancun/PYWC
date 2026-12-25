import createClient from 'openapi-fetch'
import type { components, paths } from './schema'
import { SessionRenewalCoordinator } from './sessionRenewalCoordinator'

export type ApiUser = components['schemas']['User']
export type ApiAuthentication = components['schemas']['Authentication']
export type CulturalEntitySummary = components['schemas']['CulturalEntitySummary']
export type CulturalEntity = components['schemas']['CulturalEntity']
export type ContentDiscovery = components['schemas']['ContentDiscovery']
export type Problem = components['schemas']['Problem']

const DEFAULT_API_BASE_URL = '/api/v2'

export const apiBaseUrl = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL)

let accessToken: string | null = null
let renewalPromise: Promise<ApiAuthentication | null> | null = null
const authListeners = new Set<(authentication: ApiAuthentication | null) => void>()

function normalizeApiBaseUrl(configured: string | undefined) {
  const value = configured?.trim() || DEFAULT_API_BASE_URL
  const resolved = new URL(value, window.location.origin)
  if (!['http:', 'https:'].includes(resolved.protocol) || resolved.search || resolved.hash) {
    throw new Error('VITE_API_BASE_URL must be an HTTP(S) URL without query or fragment')
  }

  const pathname = resolved.pathname.replace(/\/+$/, '')
  if (!pathname) throw new Error('VITE_API_BASE_URL must include an API path')
  return value.startsWith('/') ? pathname : `${resolved.origin}${pathname}`
}

function apiEndpoint(path: string) {
  return `${apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`
}

function notifyAuth(authentication: ApiAuthentication | null) {
  accessToken = authentication?.accessToken ?? null
  authListeners.forEach((listener) => listener(authentication))
}

function withAuthorization(request: Request) {
  if (!accessToken) return request
  const headers = new Headers(request.headers)
  headers.set('Authorization', `Bearer ${accessToken}`)
  return new Request(request, { headers })
}

function isAuthenticationPath(pathname: string) {
  const apiBasePath = new URL(apiBaseUrl, window.location.origin).pathname
  return pathname === `${apiBasePath}/sessions`
    || pathname === `${apiBasePath}/session-renewals`
    || pathname === `${apiBasePath}/users`
}

async function performRenewal(): Promise<ApiAuthentication | null> {
  const response = await fetch(apiEndpoint('/session-renewals'), {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    notifyAuth(null)
    return null
  }
  const authentication = (await response.json()) as ApiAuthentication
  notifyAuth(authentication)
  return authentication
}

const renewalCoordinator = new SessionRenewalCoordinator(performRenewal, notifyAuth)

export function renewSession() {
  renewalPromise ??= renewalCoordinator.renew().finally(() => {
    renewalPromise = null
  })
  return renewalPromise
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const resolvedInput = typeof input === 'string'
    ? new URL(input, window.location.origin)
    : input
  const original = new Request(resolvedInput, { ...init, credentials: 'include' })
  let response = await fetch(withAuthorization(original.clone()))
  const pathname = new URL(original.url, window.location.origin).pathname
  if (response.status !== 401 || isAuthenticationPath(pathname)) return response

  const authentication = await renewSession()
  if (!authentication) return response
  response = await fetch(withAuthorization(original.clone()))
  return response
}

export function setAuthentication(authentication: ApiAuthentication | null) {
  notifyAuth(authentication)
  renewalCoordinator.publish(authentication)
}

export function subscribeToAuthentication(listener: (authentication: ApiAuthentication | null) => void) {
  authListeners.add(listener)
  return () => {
    authListeners.delete(listener)
  }
}

export function getAccessToken() {
  return accessToken
}

export const api = createClient<paths>({
  baseUrl: apiBaseUrl,
  fetch: apiFetch,
})

export function problemMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'detail' in error && typeof error.detail === 'string') {
    return error.detail
  }
  return fallback
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => renewalCoordinator.close())
}
