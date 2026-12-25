import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiBaseUrl, apiFetch, setAuthentication } from './request'

const authentication = {
  accessToken: 'fresh-access-token',
  expiresIn: 900,
  session: { id: '019fb000-0000-7000-8000-000000000001', deviceLabel: 'Chrome 浏览器', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(), current: true, revoked: false },
  user: { id: '019fb000-0000-7000-8000-000000000002', email: 'editor@example.com', emailVerified: true, displayName: '编辑', locale: 'zh-CN', roles: ['editor'], permissions: ['content.read.internal'], createdAt: new Date().toISOString() },
}

describe('request', () => {
  beforeEach(() => setAuthentication(null))

  it('uses the configured API base path', () => {
    expect(apiBaseUrl).toBe('/api/v2')
  })

  it('merges concurrent renewals and retries each request once', async () => {
    let renewalCalls = 0
    let protectedCalls = 0
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const request = new Request(typeof input === 'string' ? new URL(input, window.location.origin) : input)
      if (new URL(request.url, window.location.origin).pathname.endsWith('/session-renewals')) {
        renewalCalls += 1
        await Promise.resolve()
        return new Response(JSON.stringify(authentication), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      protectedCalls += 1
      if (!request.headers.has('Authorization')) return new Response(null, { status: 401 })
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }))

    const [first, second] = await Promise.all([
      apiFetch('/api/v2/users/me'),
      apiFetch('/api/v2/users/me/sessions'),
    ])

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(renewalCalls).toBe(1)
    expect(protectedCalls).toBe(4)
  })
})
