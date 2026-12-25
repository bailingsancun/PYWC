const compactGallerySlotSchema = Object.freeze({
  origin: [
    slot('overview', 'ANCHOR_origin_overview_001', 'text-plaque', 'Origin Overview', ['overview', 'intro', 'origin']),
    slot('timeline', 'ANCHOR_origin_timeline_001', 'image-panel', 'Historical Timeline', ['timeline', 'history', 'chronology']),
    slot('artifact', 'ANCHOR_origin_artifact_001', 'vitrine-item', 'Origin Artifact', ['artifact', 'object', 'archive']),
    slot('media', 'ANCHOR_origin_media_001', 'video-screen', 'Origin Media', ['media', 'video', 'audio'])
  ],
  regions: [
    slot('map', 'ANCHOR_regions_map_001', 'map-layer', 'Regional Map', ['map', 'geo', 'province']),
    slot('compare', 'ANCHOR_regions_compare_001', 'image-panel', 'School Comparison', ['compare', 'school', 'style']),
    slot('artifact', 'ANCHOR_regions_artifact_001', 'vitrine-item', 'Regional Artifact', ['artifact', 'object', 'puppet']),
    slot('media', 'ANCHOR_regions_media_001', 'video-screen', 'Regional Media', ['media', 'video', 'audio'])
  ],
  craft: [
    slot('process', 'ANCHOR_craft_process_001', 'image-panel', 'Craft Process', ['process', 'step', 'carve']),
    slot('tools', 'ANCHOR_craft_tools_001', 'vitrine-item', 'Craft Tools', ['tool', 'knife', 'punch']),
    slot('material', 'ANCHOR_craft_material_001', 'vitrine-item', 'Materials and Colour', ['material', 'leather', 'pigment']),
    slot('media', 'ANCHOR_craft_media_001', 'video-screen', 'Craft Media', ['media', 'video', 'audio'])
  ],
  characters: [
    slot('hero_001', 'ANCHOR_characters_hero_001', 'vitrine-item', 'Featured Puppet I', ['hero-001', 'featured-1']),
    slot('hero_002', 'ANCHOR_characters_hero_002', 'vitrine-item', 'Featured Puppet II', ['hero-002', 'featured-2']),
    slot('catalog', 'ANCHOR_characters_catalog_001', 'image-panel', 'Character Catalogue', ['catalog', 'character', 'category']),
    slot('media', 'ANCHOR_characters_media_001', 'video-screen', 'Character Media', ['media', 'video', 'audio'])
  ],
  heritage: [
    slot('person', 'ANCHOR_heritage_person_001', 'image-panel', 'Heritage People', ['person', 'inheritor', 'artist']),
    slot('archive', 'ANCHOR_heritage_archive_001', 'text-plaque', 'Oral Archive', ['archive', 'oral', 'record']),
    slot('protection', 'ANCHOR_heritage_protection_001', 'image-panel', 'Protection in Practice', ['protection', 'preservation', 'education']),
    slot('media', 'ANCHOR_heritage_media_001', 'video-screen', 'Heritage Media', ['media', 'video', 'audio'])
  ],
  'ai-lab': [
    slot('station', 'ANCHOR_ai_station_001', 'ai-station', 'AI Co-creation Station', ['station', 'create', 'generate']),
    slot('process', 'ANCHOR_ai_process_001', 'image-panel', 'Generation Process', ['process', 'workflow', 'model']),
    slot('showcase', 'ANCHOR_ai_showcase_001', 'image-panel', 'AI Showcase', ['showcase', 'gallery', 'result']),
    slot('explain', 'ANCHOR_ai_explain_001', 'text-plaque', 'Demonstration Notes', ['explain', 'ethics', 'notice'])
  ]
})

const slotAliases = Object.freeze({
  ANCHOR_regions_map_screen_001: 'ANCHOR_regions_map_001',
  ANCHOR_craft_step_select_001: 'ANCHOR_craft_process_001'
})

const AI_DEMO_TAG = '\u6f14\u793a\u6a21\u5f0f'
const CURATION_REVIEW_TAG = '\u7b56\u5c55\u8349\u6848\u00b7\u5f85\u4eba\u5de5\u5ba1\u6838'

/**
 * Collapses legacy per-record exhibits into the compact gallery's four
 * physical carriers. The original records remain available as carousel pages.
 */
export function groupGalleryExhibitsBySlot(zoneId, exhibits = []) {
  const normalizedZoneId = normalizeZoneId(zoneId)
  const schema = compactGallerySlotSchema[normalizedZoneId]
  if (!schema) return Array.isArray(exhibits) ? exhibits : []

  const groups = schema.map(() => [])
  const sourceItems = flattenExhibits(exhibits)

  sourceItems.forEach((item) => {
    const directIndex = findDirectSlotIndex(schema, item)
    const targetIndex = directIndex >= 0 ? directIndex : findSemanticSlotIndex(schema, item)
    groups[targetIndex >= 0 ? targetIndex : findLeastPopulatedGroup(groups)].push(item)
  })

  return schema.map((definition, index) => createCarrier(normalizedZoneId, definition, groups[index], index))
}

export function getCompactGallerySlots(zoneId) {
  return compactGallerySlotSchema[normalizeZoneId(zoneId)] || []
}

export function getCompactGallerySlotCount() {
  return Object.values(compactGallerySlotSchema).reduce((total, slots) => total + slots.length, 0)
}

function slot(key, slotId, type, title, keywords) {
  return Object.freeze({ key, slotId, type, title, englishTitle: title, keywords })
}

function flattenExhibits(exhibits) {
  if (!Array.isArray(exhibits)) return []
  return exhibits.flatMap((exhibit) => {
    if (!exhibit || typeof exhibit !== 'object') return []
    if (!Array.isArray(exhibit.items) || !exhibit.items.length) return [exhibit]
    return exhibit.items.map((item, index) => ({
      ...exhibit,
      ...item,
      id: item.id || `${exhibit.id || 'exhibit'}-item-${index + 1}`,
      slotId: item.slotId || exhibit.slotId,
      contentGroup: item.contentGroup || exhibit.contentGroup,
      items: undefined
    }))
  })
}

function findDirectSlotIndex(schema, item) {
  const rawSlotId = String(item.slotId || item.anchorId || item.anchor_id || '')
  const aliasedSlotId = slotAliases[rawSlotId] || rawSlotId
  const direct = schema.findIndex((definition) => definition.slotId === aliasedSlotId)
  if (direct >= 0) return direct

  const group = normalizeHint(item.contentGroup || item.content_group || item.slotKey || item.slot_key)
  return schema.findIndex((definition) => (
    group === normalizeHint(definition.key) ||
    group.endsWith(`:${normalizeHint(definition.key)}`) ||
    group.endsWith(`-${normalizeHint(definition.key)}`)
  ))
}

function findSemanticSlotIndex(schema, item) {
  const haystack = normalizeHint([
    item.id,
    item.slotId,
    item.type,
    item.slotType,
    item.contentGroup,
    item.title,
    item.englishTitle,
    ...(Array.isArray(item.tags) ? item.tags : [item.tags])
  ].filter(Boolean).join(' '))

  let bestIndex = -1
  let bestScore = 0
  schema.forEach((definition, index) => {
    const score = definition.keywords.reduce((total, keyword) => (
      haystack.includes(normalizeHint(keyword)) ? total + 1 : total
    ), 0)
    if (score > bestScore) {
      bestIndex = index
      bestScore = score
    }
  })
  return bestIndex
}

function findLeastPopulatedGroup(groups) {
  return groups.reduce((bestIndex, group, index) => (
    group.length < groups[bestIndex].length ? index : bestIndex
  ), 0)
}

function createCarrier(zoneId, definition, items, index) {
  const pages = items.length ? items : [createCuratedFallbackPage(zoneId, definition, index)]
  const lead = pages[0]
  const isAiDemo = zoneId === 'ai-lab'
  const requiresCurationReview = zoneId === 'origin' || zoneId === 'heritage'
  const tags = unique([
    ...(Array.isArray(lead.tags) ? lead.tags : []),
    zoneId,
    definition.key,
    ...(isAiDemo ? [AI_DEMO_TAG] : []),
    ...(requiresCurationReview ? [CURATION_REVIEW_TAG] : [])
  ])

  return {
    ...lead,
    id: `${zoneId}-${definition.key}`,
    zoneId,
    index: String(index + 1).padStart(2, '0'),
    slotId: definition.slotId,
    slotType: definition.type,
    contentGroup: `${zoneId}:${definition.key}`,
    type: definition.type,
    // The physical label should identify the first curated record, not expose
    // the GLB slot contract as if it were the exhibit title.  The stable slot
    // name remains available as a quiet collection/category line.
    title: lead.title || definition.title,
    englishTitle: definition.englishTitle,
    collectionTitle: definition.title,
    summary: lead.summary || lead.description || '',
    tags,
    items: pages.map((page, pageIndex) => ({
      ...page,
      id: page.id || `${zoneId}-${definition.key}-${pageIndex + 1}`,
      zoneId,
      index: String(page.index || pageIndex + 1).padStart(2, '0'),
      contentGroup: `${zoneId}:${definition.key}`,
      tags: unique([
        ...(Array.isArray(page.tags) ? page.tags : []),
        ...(isAiDemo ? [AI_DEMO_TAG] : []),
        ...(requiresCurationReview ? [CURATION_REVIEW_TAG] : [])
      ])
    })),
    demoMode: isAiDemo || Boolean(lead.demoMode)
  }
}

function createCuratedFallbackPage(zoneId, definition, index) {
  const mediaByZone = {
    origin: '/assets/creative/timeline-bg.jpg',
    regions: '/assets/creative/china-map.png',
    craft: '/assets/creative/process-carve.png',
    characters: '/assets/creative/catalog-character.png',
    heritage: '/assets/creative/timeline-bg.jpg',
    'ai-lab': '/assets/creative/catalog-prop.png'
  }
  const summary = zoneId === 'ai-lab'
    ? '\u6f14\u793a\u6a21\u5f0f\uff1a\u672c\u8f7d\u4f53\u4ec5\u7528\u4e8e\u8bf4\u660e AI \u5171\u521b\u6d41\u7a0b\uff0c\u4e0d\u4ee3\u8868\u5df2\u751f\u6210\u6216\u5ba1\u6838\u7684\u6b63\u5f0f\u5c55\u54c1\u3002'
    : zoneId === 'origin' || zoneId === 'heritage'
      ? '\u7b56\u5c55\u8349\u6848\u00b7\u5f85\u4eba\u5de5\u5ba1\u6838\u3002\u5f53\u524d\u663e\u793a\u672c\u5730\u9759\u6001\u5185\u5bb9\uff0c\u4e0d\u4f5c\u4e3a\u672a\u5ba1\u6838\u5386\u53f2\u6216\u4eba\u7269\u4e8b\u5b9e\u3002'
      : '\u672c\u5730\u7b56\u5c55\u5185\u5bb9\u3002\u8054\u7f51\u8bb0\u5f55\u53ef\u7528\u540e\u5c06\u5728\u539f\u8f7d\u4f53\u4e2d\u66ff\u6362\u3002'
  return {
    id: `${zoneId}-${definition.key}-curated`,
    index: String(index + 1).padStart(2, '0'),
    title: definition.title,
    englishTitle: definition.englishTitle,
    summary,
    media: { kind: 'image', url: mediaByZone[zoneId] || '' },
    tags: [
      'curated',
      definition.key,
      ...(zoneId === 'ai-lab' ? [AI_DEMO_TAG] : []),
      ...(zoneId === 'origin' || zoneId === 'heritage' ? [CURATION_REVIEW_TAG] : [])
    ],
    sourceType: 'curated-fallback'
  }
}

function normalizeZoneId(value = '') {
  const normalized = String(value || '').trim().toLowerCase().replace(/_/g, '-')
  return normalized === 'ai' ? 'ai-lab' : normalized
}

function normalizeHint(value = '') {
  return String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, '-')
}

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}
