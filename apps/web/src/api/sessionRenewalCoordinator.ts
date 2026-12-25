import type { components } from './schema'

type Authentication = components['schemas']['Authentication']
type RenewalResult = Authentication | null
type ExclusiveLock = <T>(work: () => Promise<T>) => Promise<T>
type ChannelConnection = {
  post: (authentication: RenewalResult) => void
  close: () => void
}
type OpenChannel = (listener: (authentication: RenewalResult) => void) => ChannelConnection | null

export type SessionRenewalCoordinatorOptions = {
  withExclusiveLock?: ExclusiveLock
  openChannel?: OpenChannel
}

const LOCK_NAME = 'cloud-shadow:session-renewal:v1'
const CHANNEL_NAME = 'cloud-shadow:authentication:v1'

type AuthenticationMessage = {
  kind: 'cloud-shadow:authentication'
  version: 1
  authentication: RenewalResult
}

export class SessionRenewalCoordinator {
  private readonly withExclusiveLock: ExclusiveLock
  private readonly channel: ChannelConnection | null
  private broadcastGeneration = 0
  private latestBroadcast: RenewalResult = null

  constructor(
    private readonly executeRenewal: () => Promise<RenewalResult>,
    onBroadcast: (authentication: RenewalResult) => void,
    options: SessionRenewalCoordinatorOptions = {},
  ) {
    this.withExclusiveLock = options.withExclusiveLock ?? withBrowserLock
    this.channel = (options.openChannel ?? openBrowserChannel)((authentication) => {
      this.latestBroadcast = authentication
      this.broadcastGeneration += 1
      onBroadcast(authentication)
    })
  }

  renew() {
    const observedGeneration = this.broadcastGeneration
    return this.withExclusiveLock(async () => {
      if (this.broadcastGeneration !== observedGeneration) return this.latestBroadcast

      const authentication = await this.executeRenewal()
      this.channel?.post(authentication)
      return authentication
    })
  }

  publish(authentication: RenewalResult) {
    this.channel?.post(authentication)
  }

  close() {
    this.channel?.close()
  }
}

async function withBrowserLock<T>(work: () => Promise<T>): Promise<T> {
  type LockManagerLike = {
    request: <Value>(name: string, options: { mode: 'exclusive' }, callback: () => Value | PromiseLike<Value>) => Promise<Value>
  }
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks
  if (!locks) return work()
  return locks.request<T>(LOCK_NAME, { mode: 'exclusive' }, work)
}

function openBrowserChannel(listener: (authentication: RenewalResult) => void): ChannelConnection | null {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') return null

  const channel = new window.BroadcastChannel(CHANNEL_NAME)
  let closed = false
  const receive = (event: MessageEvent<unknown>) => {
    if (!isAuthenticationMessage(event.data)) return
    listener(event.data.authentication)
  }
  channel.addEventListener('message', receive)
  return {
    post(authentication) {
      if (closed) return
      const message: AuthenticationMessage = {
        kind: 'cloud-shadow:authentication',
        version: 1,
        authentication,
      }
      channel.postMessage(message)
    },
    close() {
      if (closed) return
      closed = true
      channel.removeEventListener('message', receive)
      channel.close()
    },
  }
}

function isAuthenticationMessage(value: unknown): value is AuthenticationMessage {
  if (!value || typeof value !== 'object') return false
  const message = value as Partial<AuthenticationMessage>
  if (message.kind !== 'cloud-shadow:authentication' || message.version !== 1) return false
  if (message.authentication === null) return true
  return Boolean(
    message.authentication
      && typeof message.authentication.accessToken === 'string'
      && typeof message.authentication.user === 'object',
  )
}
