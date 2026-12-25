import request from '@/shared/api/request'

const ROOT = '/admin/gallery'

export async function fetchGalleryZones() {
  const result = await request.get(`${ROOT}/zones`)
  return Array.isArray(result) ? result : (result?.items || [])
}

export function updateGalleryZone(zoneId, payload) {
  return request.put(`${ROOT}/zones/${encodeURIComponent(zoneId)}`, payload)
}

export async function fetchGalleryZoneItems(zoneId) {
  const result = await request.get(`${ROOT}/zones/${encodeURIComponent(zoneId)}/items`)
  return Array.isArray(result) ? result : (result?.items || [])
}

export function createGalleryZoneItem(payload) {
  return request.post(`${ROOT}/items`, payload)
}

export function updateGalleryZoneItem(id, payload) {
  return request.put(`${ROOT}/items/${id}`, payload)
}

export function deleteGalleryZoneItem(id) {
  return request.delete(`${ROOT}/items/${id}`)
}

export async function reorderGalleryZoneItems(zoneId, itemIds) {
  const result = await request.put(`${ROOT}/zones/${encodeURIComponent(zoneId)}/items/order`, { itemIds })
  return Array.isArray(result) ? result : (result?.items || [])
}

export async function fetchGallerySources(sourceType, keyword = '', limit = 50) {
  const result = await request.get(`${ROOT}/sources`, { sourceType, keyword, limit })
  return Array.isArray(result) ? result : (result?.items || [])
}
