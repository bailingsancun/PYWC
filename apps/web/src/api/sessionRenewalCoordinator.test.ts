import { describe, expect, it, vi } from 'vitest'
import type { ApiAuthentication } from './request'
import { SessionRenewalCoordinator, type SessionRenewalCoordinatorOptions } from './sessionRenewalCoordinator'

const authentication = {
  accessToken: 'fresh-access-token',
  expiresIn: 900,
  session: { id: '019fb000-0000-7000-8000-000000000001', deviceLabel: 'Chrome 浏览器', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(), current: true, revoked: false },
  user: { id: '019fb000-0000-7000-8000-000000000002', email: 'editor@example.com', emailVerified: true, displayName: '编辑', locale: 'zh-CN', roles: ['editor'], permissions: ['content.read.internal'], createdAt: new Date().toISOString() },
} satisfies ApiAuthentication

describe('SessionRenewalCoordinator', () => {
  it('serializes concurrent tab renewals and shares the renewed authentication', async () => {
    const lock = createExclusiveLock()
    const channel = createChannelHub()
    let activeRenewals = 0
    let maximumActiveRenewals = 0
    const execute = vi.fn(async () => {
      activeRenewals += 1
      maximumActiveRenewals = Math.max(maximumActiveRenewals, activeRenewals)
      await Promise.resolve()
      activeRenewals -= 1
      return authentication
    })
    const received = vi.fn()
    const options = { withExclusiveLock: lock, openChannel: channel.open }
    const firstTab = new SessionRenewalCoordinator(execute, received, options)
    const secondTab = new SessionRenewalCoordinator(execute, received, options)

    const [first, second] = await Promise.all([firstTab.renew(), secondTab.renew()])

    expect(first).toEqual(authentication)
    expect(second).toEqual(authentication)
    expect(maximumActiveRenewals).toBe(1)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(received).toHaveBeenCalledWith(authentication)
  })

  it('keeps an HMR replacement behind an in-flight renewal lock', async () => {
    const lock = createExclusiveLock()
    const channel = createChannelHub()
    let releaseFirst: () => void = () => {}
    let activeRenewals = 0
    let maximumActiveRenewals = 0
    const firstStarted = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const firstExecute = vi.fn(async () => {
      activeRenewals += 1
      maximumActiveRenewals = Math.max(maximumActiveRenewals, activeRenewals)
      await firstStarted
      activeRenewals -= 1
      return authentication
    })
    const replacementExecute = vi.fn(async () => {
      activeRenewals += 1
      maximumActiveRenewals = Math.max(maximumActiveRenewals, activeRenewals)
      activeRenewals -= 1
      return authentication
    })
    const options = { withExclusiveLock: lock, openChannel: channel.open }
    const oldModule = new SessionRenewalCoordinator(firstExecute, vi.fn(), options)
    const oldRenewal = oldModule.renew()
    await Promise.resolve()

    oldModule.close()
    const replacementModule = new SessionRenewalCoordinator(replacementExecute, vi.fn(), options)
    const replacementRenewal = replacementModule.renew()
    releaseFirst()
    await Promise.all([oldRenewal, replacementRenewal])

    expect(maximumActiveRenewals).toBe(1)
    expect(firstExecute).toHaveBeenCalledTimes(1)
    expect(replacementExecute).toHaveBeenCalledTimes(1)
  })
})

function createExclusiveLock(): NonNullable<SessionRenewalCoordinatorOptions['withExclusiveLock']> {
  let tail = Promise.resolve()
  return async <T>(work: () => Promise<T>) => {
    const previous = tail
    let release: () => void = () => {}
    tail = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
    try {
      return await work()
    } finally {
      release()
    }
  }
}

function createChannelHub() {
  const listeners = new Set<(authentication: ApiAuthentication | null) => void>()
  return {
    open: ((listener: (authentication: ApiAuthentication | null) => void) => {
      listeners.add(listener)
      let closed = false
      return {
        post(authentication: ApiAuthentication | null) {
          if (closed) return
          listeners.forEach((candidate) => {
            if (candidate !== listener) candidate(authentication)
          })
        },
        close() {
          closed = true
          listeners.delete(listener)
        },
      }
    }) satisfies NonNullable<SessionRenewalCoordinatorOptions['openChannel']>,
  }
}
