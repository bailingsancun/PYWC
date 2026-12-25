import type { CulturalEntity } from '../api/request'
import { apiFetch } from '../api/request'

const requests = new Map<string, Promise<Blob>>()
const CACHE_WINDOW_MS = 10_000

function cacheKey(assetId: string, profileCode: string) {
  return `${assetId}:${profileCode}`
}

export function loadAuthenticatedImageBlob(assetId: string, profileCode: string) {
  const key = cacheKey(assetId, profileCode)
  const cached = requests.get(key)
  if (cached) return cached

  const request = apiFetch(`/api/v2/assets/${encodeURIComponent(assetId)}/renditions/${encodeURIComponent(profileCode)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error(`image request failed: ${response.status}`)
      return response.blob()
    })
    .catch((error: unknown) => {
      requests.delete(key)
      throw error
    })

  requests.set(key, request)
  window.setTimeout(() => {
    if (requests.get(key) === request) requests.delete(key)
  }, CACHE_WINDOW_MS)
  return request
}

export async function preloadEntityMedia(entity: CulturalEntity) {
  await Promise.allSettled(
    entity.media.map((item) => loadAuthenticatedImageBlob(item.assetId, item.profileCode)),
  )
}
