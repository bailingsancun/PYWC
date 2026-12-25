import request, { resolveAssetUrl } from '../../../shared/api/request'
import { experienceSections } from '../../../config/experienceSections'
import { listCraftHallContent } from '../../halls/craft/api/craftHall.api'
import { listCharactersHallContent } from '../../halls/characters/api/charactersHall.api'
import { listRegions } from '../../halls/regions/api/regionsHall.api'
import { groupGalleryExhibitsBySlot } from '../content/compactGallerySlots'

const fallbackZoneOrder = ['origin', 'regions', 'craft', 'characters', 'heritage', 'ai-lab']
const sectionById = Object.fromEntries(experienceSections.map((section) => [section.id, section]))
const zoneContentCache = new Map()

export async function listGalleryZones(options = {}) {
  try {
    const data = await request.get('/gallery/zones', null, { timeout: 4500, ...options })
    const items = Array.isArray(data) ? data : data?.items || data?.zones || []
    if (items.length) return items.map(normalizeGalleryZone)
  } catch (error) {
    console.info('[CloudShadow] Gallery zones fallback to local registry.', error)
  }

  return fallbackZoneOrder.map((id, index) => normalizeGalleryZone({
    id,
    index: index + 1,
    title: sectionById[id]?.title || sectionById[id]?.englishTitle || id,
    englishTitle: sectionById[id]?.englishTitle || id,
    summary: sectionById[id]?.summary || '',
    tags: sectionById[id]?.tags || []
  }))
}

export async function listGalleryZoneExhibits(zoneId, options = {}) {
  const id = normalizeZoneId(zoneId)
  if (!id) return []
  if (!options.forceRefresh && zoneContentCache.has(id)) return zoneContentCache.get(id)

  let exhibits = []
  try {
    const data = await request.get(`/gallery/zones/${encodeURIComponent(id)}/exhibits`, null, {
      timeout: 5500,
      ...options
    })
    const items = Array.isArray(data) ? data : data?.items || data?.exhibits || []
    exhibits = items.map((item, index) => normalizeGalleryExhibit(item, id, index))
  } catch (error) {
    console.info(`[CloudShadow] Gallery zone ${id} aggregate content fallback.`, error)
  }

  if (!exhibits.length) {
    try {
      exhibits = await listAdaptiveZoneExhibits(id, options)
    } catch (error) {
      console.info(`[CloudShadow] Gallery zone ${id} adaptive content fallback.`, error)
    }
  }

  if (!exhibits.length) {
    exhibits = getFallbackZoneExhibits(id).map((item, index) => normalizeGalleryExhibit(item, id, index))
  }

  const compactExhibits = groupGalleryExhibitsBySlot(id, exhibits)
  zoneContentCache.set(id, compactExhibits)
  return compactExhibits
}

export function clearGalleryContentCache() {
  zoneContentCache.clear()
}

export function normalizeGalleryZone(item = {}) {
  const id = normalizeZoneId(item.id || item.zoneId || item.code)
  const section = sectionById[id] || {}
  return {
    ...section,
    ...item,
    id,
    zoneId: id,
    index: String(item.index || section.index || fallbackZoneOrder.indexOf(id) + 1).padStart(2, '0'),
    title: item.title || section.title || item.name || id,
    englishTitle: item.englishTitle || item.english_title || section.englishTitle || id,
    summary: item.summary || item.description || section.summary || '',
    tags: Array.isArray(item.tags) ? item.tags : section.tags || []
  }
}

export function normalizeGalleryExhibit(item = {}, zoneId, index = 0) {
  const id = item.id || item.exhibitId || `${zoneId}-exhibit-${index + 1}`
  const media = normalizeMedia(item.media || item)
  const zone = sectionById[zoneId] || {}
  const title = item.title || item.name || item.caption || `${zone.englishTitle || zoneId} ${index + 1}`
  const nestedItems = Array.isArray(item.items)
    ? item.items.map((nestedItem, nestedIndex) => normalizeGalleryPage(nestedItem, zoneId, nestedIndex, zone))
    : []
  return {
    ...item,
    id,
    zoneId,
    index: String(item.index || index + 1).padStart(2, '0'),
    slotId: item.slotId || item.slot_id || item.anchorId || item.anchor_id,
    type: item.type || getTypeFromMedia(media),
    title,
    shortTitle: item.shortTitle || item.short_title || title,
    englishTitle: item.englishTitle || item.english_title || zone.englishTitle || zoneId,
    summary: item.summary || item.description || item.caption || zone.summary || '',
    tags: Array.isArray(item.tags) ? item.tags : normalizeTags(item.tags || item.tag || zone.tags),
    media,
    asset: media.url || item.asset || zone.asset,
    items: nestedItems,
    interactionType: 'exhibit',
    interactionRadius: positiveNumber(item.interactionRadius || item.interaction_radius),
    doorOpen: false,
    displayStatus: {
      signLabel: 'Inspect',
      hudClosed: item.hint || 'Press E to inspect this exhibit.',
      hudOpen: item.hint || 'Press E to inspect this exhibit.',
      hudPortal: item.hint || 'Press E to inspect this exhibit.',
      glowScale: 0.8,
      doorOpacity: 1,
      portalIntensity: 0.85
    }
  }
}

function normalizeGalleryPage(item = {}, zoneId, index, zone = {}) {
  const media = normalizeMedia(item.media || item)
  const title = item.title || item.name || item.caption || `${zone.englishTitle || zoneId} ${index + 1}`
  return {
    ...item,
    id: item.id || item.exhibitId || `${zoneId}-item-${index + 1}`,
    zoneId,
    index: String(item.index || index + 1).padStart(2, '0'),
    title,
    shortTitle: item.shortTitle || item.short_title || title,
    englishTitle: item.englishTitle || item.english_title || zone.englishTitle || zoneId,
    summary: item.summary || item.description || item.caption || zone.summary || '',
    tags: Array.isArray(item.tags) ? item.tags : normalizeTags(item.tags || item.tag || zone.tags),
    media,
    asset: media.url || item.asset || zone.asset
  }
}

async function listAdaptiveZoneExhibits(zoneId, options = {}) {
  if (zoneId === 'craft') return listCraftAdaptiveExhibits(options)
  if (zoneId === 'characters') return listCharacterAdaptiveExhibits(options)
  if (zoneId === 'regions') return listRegionAdaptiveExhibits(options)
  return []
}

async function listCraftAdaptiveExhibits(options = {}) {
  const content = await listCraftHallContent({ timeout: 5000, ...options })
  const steps = Array.isArray(content.steps) ? content.steps : []
  return steps.slice(0, 8).map((step, index) => ({
    id: `craft-${step.id || index + 1}`,
    zoneId: 'craft',
    slotId: `ANCHOR_craft_step_${step.id || `step_${index + 1}`}_001`,
    type: 'image-panel',
    title: step.title,
    englishTitle: step.kicker || 'Craft Process',
    summary: step.summary,
    media: {
      kind: 'image',
      url: isLocalCraftFallbackStep(step) ? getCraftFallbackImage(step, index) : step.imageUrl
    },
    tags: ['craft', step.id || `step-${index + 1}`]
  }))
}

async function listCharacterAdaptiveExhibits(options = {}) {
  const content = await listCharactersHallContent({ timeout: 5000, ...options })
  const categories = Array.isArray(content.categories) ? content.categories : []
  const materials = Array.isArray(content.materials) ? content.materials : []
  const items = [...categories, ...materials].slice(0, 36)
  return items.map((item, index) => ({
    id: `characters-${item.id || index + 1}`,
    zoneId: 'characters',
    slotId: `ANCHOR_characters_vitrine_${String(index + 1).padStart(3, '0')}`,
    type: 'vitrine-item',
    title: item.title || item.name,
    englishTitle: item.subtitle || item.sourceLabel || 'Character Gallery',
    summary: item.summary || item.description || item.fullDescription || '',
    media: {
      kind: 'image',
      url: item.coverFullUrl || item.imageFullUrl || item.images?.[0]?.fullUrl
    },
    tags: ['characters', item.code || item.category || 'catalog']
  }))
}

async function listRegionAdaptiveExhibits(options = {}) {
  const regions = await listRegions({ timeout: 5000, ...options })
  const branchItems = regions.slice(0, 8).map((region, index) => ({
    id: `regions-${region.code || index + 1}`,
    zoneId: 'regions',
    slotId: `ANCHOR_regions_branch_${String(index + 1).padStart(3, '0')}`,
    type: 'image-panel',
    title: region.provinceName || region.name,
    englishTitle: region.schoolName || 'Regional School',
    summary: region.summary || region.shapeFeatures || region.detailContent || '',
    media: {
      kind: 'image',
      url: region.images?.[0]?.fullUrl || region.images?.[0]?.url
    },
    tags: ['regions', region.schoolName || region.region || 'map']
  }))

  return [
    {
      id: 'regions-map-main',
      zoneId: 'regions',
      slotId: 'ANCHOR_regions_map_screen_001',
      type: 'map-layer',
      title: 'Regional Map',
      englishTitle: 'Regional Schools',
      summary: 'Interactive regional overview.',
      media: {
        kind: 'image',
        url: '/assets/creative/china-map.png'
      },
      tags: ['map', 'regions']
    },
    ...branchItems
  ]
}

function getFallbackZoneExhibits(zoneId) {
  const factories = {
    origin: () => range(13).map((index) => ({
      id: `origin-timeline-${index + 1}`,
      zoneId,
      slotId: `ANCHOR_origin_timeline_${pad(index + 1)}`,
      type: 'image-panel',
      title: `Timeline Chapter ${index + 1}`,
      englishTitle: 'Origin Archive',
      summary: 'Origin timeline placeholder for backend historical content.',
      media: { kind: 'image', url: index % 2 ? '/assets/creative/timeline-bg.jpg' : '/assets/creative/stage-bg.jpg' },
      tags: ['origin', 'timeline']
    })),
    regions: () => [
      {
        id: 'regions-map-main',
        zoneId,
        slotId: 'ANCHOR_regions_map_screen_001',
        type: 'map-layer',
        title: 'Regional Map',
        englishTitle: 'Regional Schools',
        summary: 'Map projection placeholder.',
        media: { kind: 'image', url: '/assets/creative/china-map.png' },
        tags: ['regions', 'map']
      },
      ...range(8).map((index) => ({
        id: `regions-branch-${index + 1}`,
        zoneId,
        slotId: `ANCHOR_regions_branch_${pad(index + 1)}`,
        type: 'image-panel',
        title: `Regional Branch ${index + 1}`,
        englishTitle: 'Regional Schools',
        summary: 'Regional branch placeholder for backend material.',
        media: { kind: 'image', url: '/assets/creative/china-map.png' },
        tags: ['regions', 'school']
      }))
    ],
    craft: () => ['select', 'prep', 'draft', 'transfer', 'carve', 'paint', 'finish', 'assemble'].map((step, index) => ({
      id: `craft-${step}`,
      zoneId,
      slotId: `ANCHOR_craft_step_${step}_001`,
      type: 'image-panel',
      title: `Craft Step ${index + 1}`,
      englishTitle: step.toUpperCase(),
      summary: 'Craft process placeholder for backend content.',
      media: { kind: 'image', url: getCraftFallbackImage({ id: step }, index) },
      tags: ['craft', step]
    })),
    characters: () => range(36).map((index) => ({
      id: `characters-vitrine-${index + 1}`,
      zoneId,
      slotId: `ANCHOR_characters_vitrine_${pad(index + 1)}`,
      type: 'vitrine-item',
      title: `Character Vitrine ${index + 1}`,
      englishTitle: 'Character Gallery',
      summary: 'Character catalog placeholder for backend media.',
      media: { kind: 'image', url: '/assets/creative/catalog-character.png' },
      tags: ['characters', 'catalog']
    })),
    heritage: () => [{
      id: 'heritage-archive-overview',
      zoneId,
      slotId: 'ANCHOR_heritage_archive_001',
      type: 'text-plaque',
      title: 'Living Heritage Archive',
      englishTitle: 'Living Heritage',
      summary: 'Curated archive overview. Named inheritor records are shown only after editorial review.',
      media: { kind: 'image', url: '/assets/creative/timeline-bg.jpg' },
      tags: ['heritage', 'archive', 'curated'],
      sourceType: 'curated-fallback'
    }],
    'ai-lab': () => range(9).map((index) => ({
      id: `ai-station-${index + 1}`,
      zoneId,
      slotId: `ANCHOR_ai_station_${pad(index + 1)}`,
      type: 'ai-station',
      title: `AI Station ${index + 1}`,
      englishTitle: 'Generative Lab',
      summary: 'AI co-creation station placeholder.',
      media: { kind: 'image', url: '/assets/creative/catalog-prop.png' },
      tags: ['AI', 'lab']
    }))
  }

  return factories[zoneId]?.() || []
}

function normalizeMedia(media = {}) {
  const source = media.url || media.mediaUrl || media.media_url || media.imageUrl || media.imageFullUrl || media.fullUrl || ''
  return {
    ...media,
    kind: media.kind || media.mediaType || media.type || (source ? 'image' : 'text'),
    url: resolveAssetUrl(source)
  }
}

function getTypeFromMedia(media = {}) {
  if (String(media.kind).includes('video')) return 'video-screen'
  if (String(media.kind).includes('map')) return 'map-layer'
  return 'image-panel'
}

function normalizeZoneId(value = '') {
  return String(value || '').trim().replace(/_/g, '-')
}

function normalizeTags(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (!value) return []
  return String(value).split(/[,\s]+/).filter(Boolean)
}

function positiveNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : undefined
}

function range(count) {
  return Array.from({ length: count }, (_, index) => index)
}

function pad(value) {
  return String(value).padStart(3, '0')
}

function getCraftFallbackImage(step = {}, index = 0) {
  if (step.id === 'carve') return '/assets/creative/process-carve.png'
  return index % 2 ? '/assets/creative/stage-bg.jpg' : '/assets/creative/process-carve.png'
}

function isLocalCraftFallbackStep(step = {}) {
  return (
    step.sourceType === 'fallback' ||
    (!step.rawId && String(step.imageUrl || '').startsWith('/images/art/v2/process/'))
  )
}
