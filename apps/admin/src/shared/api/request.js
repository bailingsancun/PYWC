const LAN_BACKEND_ORIGIN = 'https://192.168.1.159:8080'
const API_PREFIX = '/api/v1'
const DEFAULT_API_PORT = '8080'
const DEFAULT_TIMEOUT = 60000
const CLIENT_VERSION = '1.0.0'
export const TOKEN_KEY = 'cloud-shadow-admin-token'

const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '')
const encodeAssetUrl = (value = '') => encodeURI(value).replace(/%25([0-9A-Fa-f]{2})/g, '%$1')
const isBrowser = () => typeof window !== 'undefined'
const browserOrigin = () => (isBrowser() ? window.location.origin : 'https://localhost')
const isHttpsPage = () => isBrowser() && window.location.protocol === 'https:'
const isAbsoluteUrl = (value = '') => /^https?:\/\//i.test(String(value))
const isRelativeUrl = (value = '') => String(value).startsWith('/')
const isProxyAssetPath = (pathname = '') => /^\/(images|videos|data)\//i.test(pathname)
const isFormDataValue = (value) => typeof FormData !== 'undefined' && value instanceof FormData

const configuredBaseUrl = () => {
  const envBaseUrl = import.meta.env.VITE_API_BASE_URL
  const envHost = import.meta.env.VITE_API_HOST
  const envPort = import.meta.env.VITE_API_PORT

  if (envBaseUrl && !(isHttpsPage() && /^http:\/\//i.test(envBaseUrl))) return envBaseUrl
  if (isHttpsPage()) return API_PREFIX
  if (!envHost) return LAN_BACKEND_ORIGIN
  return `https://${String(envHost).replace(/^https?:\/\//, '')}:${envPort || DEFAULT_API_PORT}`
}

const normalizeApiBaseUrl = (value = '') => {
  const raw = trimTrailingSlash(value || LAN_BACKEND_ORIGIN)
  if (isRelativeUrl(raw)) {
    if (raw.endsWith(API_PREFIX)) return raw
    if (raw.endsWith('/api')) return `${raw}/v1`
    return raw
  }
  if (raw.endsWith(API_PREFIX)) return raw
  if (raw.endsWith('/api')) return `${raw}/v1`
  return `${raw}${API_PREFIX}`
}

export const API_BASE_URL = normalizeApiBaseUrl(configuredBaseUrl())
export const ASSET_BASE_URL = API_BASE_URL.replace(new RegExp(`${API_PREFIX}$`), '')
const REQUEST_API_BASE_URL = isRelativeUrl(API_BASE_URL) ? `${browserOrigin()}${API_BASE_URL}` : API_BASE_URL
const REQUEST_ASSET_BASE_URL = isRelativeUrl(API_BASE_URL)
  ? `${browserOrigin()}${ASSET_BASE_URL}`
  : ASSET_BASE_URL

const getToken = () => {
  if (!isBrowser()) return ''
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''
}

const buildUrl = (url = '', data, method = 'GET') => {
  const value = String(url || '')
  const path = isAbsoluteUrl(value) ? value : `${API_BASE_URL}${value.startsWith('/') ? value : `/${value}`}`
  const target = new URL(path, browserOrigin())

  if (method === 'GET' && data && typeof data === 'object' && !isFormDataValue(data)) {
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        target.searchParams.set(key, value)
      }
    })
  }

  return target.toString()
}

const normalizeRequestOptions = (input, params, options = {}) => {
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    return {
      ...input,
      data: input.data ?? input.params ?? params,
      method: (input.method || 'GET').toUpperCase()
    }
  }

  return {
    ...options,
    url: input,
    data: options.data ?? params,
    method: (options.method || 'GET').toUpperCase()
  }
}

const unwrapApiResponse = (result) => {
  if (
    result &&
    typeof result === 'object' &&
    Object.prototype.hasOwnProperty.call(result, 'code') &&
    (
      Object.prototype.hasOwnProperty.call(result, 'data') ||
      Object.prototype.hasOwnProperty.call(result, 'message') ||
      Object.prototype.hasOwnProperty.call(result, 'msg')
    )
  ) {
    if (result.code === 0 || result.code === 200) return result.data ?? result
    const error = new Error(result.message || result.msg || '请求失败')
    error.data = result
    throw error
  }

  return result
}

export const resolveAssetUrl = (url = '') => {
  const value = String(url || '').trim()
  if (!value) return ''
  if (value.startsWith('/@fs/')) return encodeAssetUrl(value)
  if (value.startsWith('data:') || value.startsWith('blob:')) return value
  if (isAbsoluteUrl(value)) {
    try {
      const target = new URL(value)
      if (
        isBrowser() &&
        isRelativeUrl(API_BASE_URL) &&
        isProxyAssetPath(target.pathname) &&
        (target.port === DEFAULT_API_PORT || target.origin === LAN_BACKEND_ORIGIN)
      ) {
        return encodeAssetUrl(`${target.pathname}${target.search}${target.hash}`)
      }
    } catch {
      return value
    }
    return value
  }
  if (/^\/\//.test(value)) return value
  const path = value.startsWith('/') ? value : `/${value}`
  return encodeAssetUrl(`${ASSET_BASE_URL}${path}`)
}

export async function request(input, params, options = {}) {
  const requestOptions = normalizeRequestOptions(input, params, options)
  const method = requestOptions.method
  const data = requestOptions.data
  const isFormData = isFormDataValue(data)
  const headers = {
    'X-Client-Platform': 'admin',
    'X-Client-Version': CLIENT_VERSION,
    'X-Api-Base-Url': REQUEST_API_BASE_URL,
    'X-Backend-Origin': REQUEST_ASSET_BASE_URL,
    ...(requestOptions.headers || requestOptions.header || {})
  }
  const token = getToken()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), requestOptions.timeout || DEFAULT_TIMEOUT)

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`
  }
  if (!isFormData && data && method !== 'GET' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json;charset=utf-8'
  }

  try {
    const response = await fetch(buildUrl(requestOptions.url, data, method), {
      method,
      headers,
      credentials: requestOptions.credentials || 'include',
      signal: controller.signal,
      body: method === 'GET' ? undefined : (isFormData ? data : JSON.stringify(data || {}))
    })

    const contentType = response.headers.get('content-type') || ''
    const result = contentType.includes('application/json') ? await response.json() : await response.text()

    if (!response.ok) {
      const message = result?.message || result?.msg || result?.error || `HTTP ${response.status}`
      const error = new Error(message)
      error.status = response.status
      error.data = result
      throw error
    }

    return unwrapApiResponse(result)
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('请求超时，请稍后重试')
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

request.get = (url, data, options = {}) => request(url, data, { ...options, method: 'GET' })
request.post = (url, data, options = {}) => request(url, data, { ...options, method: 'POST' })
request.put = (url, data, options = {}) => request(url, data, { ...options, method: 'PUT' })
request.delete = (url, data, options = {}) => request(url, data, { ...options, method: 'DELETE' })

export default request
