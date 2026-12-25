import { listInteractiveMaterials, normalizeInteractiveMaterial } from '../../../shared/api/modules/interaction.api'
import { resolveAssetUrl } from '../../../shared/api/request'

const WALL_MATERIAL_COUNT = 8

export async function getGalleryWallMaterials(count = WALL_MATERIAL_COUNT) {
  try {
    const materials = await listInteractiveMaterials({ timeout: 4000 })
    return materials.slice(0, count).map(normalizeInteractiveMaterial)
  } catch (error) {
    console.info('[CloudShadow] Gallery wall materials fallback to empty set.', error)
    return []
  }
}

export function getGalleryVideoUrl() {
  const configured = import.meta.env.VITE_GALLERY_VIDEO_URL
  if (configured === 'off') return undefined
  if (configured) return resolveAssetUrl(configured)
  return resolveAssetUrl('/videos/home/intro.mp4')
}
