import request, { resolveAssetUrl } from '../request'

export async function listInteractiveMaterials(options = {}) {
  const materials = await request.get('/interactive-materials', null, options)
  return Array.isArray(materials) ? materials : []
}

export async function randomInteractiveMaterials(count = 8, options = {}) {
  const materials = await request.get('/interactive-materials/random', { count }, options)
  return Array.isArray(materials) ? materials : []
}

export function normalizeInteractiveMaterial(item = {}) {
  const imageUrl = item.imageUrl || item.mediaUrl || item.url || item.imageFullUrl
  return {
    ...item,
    resolvedImageUrl: resolveAssetUrl(imageUrl)
  }
}
