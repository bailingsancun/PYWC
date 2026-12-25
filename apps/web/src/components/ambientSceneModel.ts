export type AmbientSceneKind =
  | 'explore'
  | 'puppets'
  | 'regions'
  | 'craft'
  | 'detail'
  | 'account'
  | 'auth'
  | 'legal'
  | 'not-found'

export type AmbientSceneDescriptor = {
  kind: AmbientSceneKind
  sceneKey: string
}

export function resolveAmbientScene(pathname: string, search = ''): AmbientSceneDescriptor | null {
  if (pathname === '/explore/history') return null
  if (pathname === '/explore') return { kind: 'explore', sceneKey: pathname }
  if (pathname === '/explore/puppets') return { kind: 'puppets', sceneKey: `${pathname}${search}` }
  if (pathname === '/explore/regions') return { kind: 'regions', sceneKey: `${pathname}${search}` }
  if (pathname === '/explore/craft') return { kind: 'craft', sceneKey: pathname }
  if (pathname.startsWith('/archive/')) return { kind: 'detail', sceneKey: pathname }
  if (pathname === '/account') return { kind: 'account', sceneKey: pathname }
  if (pathname === '/auth' || pathname === '/verify-email') return { kind: 'auth', sceneKey: `${pathname}${search}` }
  if (pathname === '/privacy' || pathname === '/terms') return { kind: 'legal', sceneKey: pathname }
  return { kind: 'not-found', sceneKey: pathname }
}
