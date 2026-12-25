export const ZONE_CONTRACT = Object.freeze([
  zone('origin', '01', '起源序厅', 'Origin', [
    slot('ANCHOR_origin_overview_001', '起源概览', 'text-plaque'),
    slot('ANCHOR_origin_timeline_001', '历史时间轴', 'image-panel'),
    slot('ANCHOR_origin_artifact_001', '起源藏品', 'vitrine-item'),
    slot('ANCHOR_origin_media_001', '起源影像', 'video-screen')
  ]),
  zone('regions', '02', '地域影系', 'Regions', [
    slot('ANCHOR_regions_map_001', '地域地图', 'map-layer'),
    slot('ANCHOR_regions_compare_001', '影系比较', 'image-panel'),
    slot('ANCHOR_regions_artifact_001', '地域藏品', 'vitrine-item'),
    slot('ANCHOR_regions_media_001', '地域影像', 'video-screen')
  ]),
  zone('craft', '03', '制作工艺', 'Craft', [
    slot('ANCHOR_craft_process_001', '制作流程', 'image-panel'),
    slot('ANCHOR_craft_tools_001', '工艺工具', 'vitrine-item'),
    slot('ANCHOR_craft_material_001', '材料与色彩', 'vitrine-item'),
    slot('ANCHOR_craft_media_001', '工艺影像', 'video-screen')
  ]),
  zone('characters', '04', '角色精选', 'Characters', [
    slot('ANCHOR_characters_hero_001', '精选皮影 I', 'vitrine-item'),
    slot('ANCHOR_characters_hero_002', '精选皮影 II', 'vitrine-item'),
    slot('ANCHOR_characters_catalog_001', '角色图鉴', 'image-panel'),
    slot('ANCHOR_characters_media_001', '角色影像', 'video-screen')
  ]),
  zone('heritage', '05', '非遗传承', 'Heritage', [
    slot('ANCHOR_heritage_person_001', '传承人物', 'image-panel'),
    slot('ANCHOR_heritage_archive_001', '口述档案', 'text-plaque'),
    slot('ANCHOR_heritage_protection_001', '保护实践', 'image-panel'),
    slot('ANCHOR_heritage_media_001', '非遗影像', 'video-screen')
  ]),
  zone('ai-lab', '06', 'AI 共创实验室', 'AI Lab', [
    slot('ANCHOR_ai_station_001', 'AI 共创站', 'ai-station'),
    slot('ANCHOR_ai_process_001', '生成流程', 'image-panel'),
    slot('ANCHOR_ai_showcase_001', 'AI 作品展示', 'image-panel'),
    slot('ANCHOR_ai_explain_001', '演示说明', 'text-plaque')
  ])
])

export const SOURCE_TYPES = Object.freeze([
  source('history', '历史时间轴'),
  source('craft_step', '制作工艺'),
  source('region_profile', '地域档案'),
  source('content_item', '内容条目'),
  source('daily_appreciation', '每日一赏'),
  source('interactive_material', '互动素材'),
  source('media_asset', '媒体资源')
])

export const ITEM_STATUSES = Object.freeze([
  { label: '草稿', value: 'draft', type: 'warning' },
  { label: '已发布', value: 'published', type: 'success' },
  { label: '已归档', value: 'archived', type: 'info' }
])

function zone(id, number, title, englishTitle, slots) {
  return Object.freeze({ id, number, title, englishTitle, slots: Object.freeze(slots) })
}

function slot(id, title, type) {
  return Object.freeze({ id, title, type })
}

function source(value, label) {
  return Object.freeze({ value, label, titleFields: Object.freeze(['title']) })
}

export function zoneContract(zoneId) {
  return ZONE_CONTRACT.find(zone => zone.id === zoneId)
}

export function sourceDefinition(sourceType) {
  return SOURCE_TYPES.find(source => source.value === sourceType)
}

export function sourceTitle(item, definition = {}) {
  if (!item) return ''
  const fields = definition.titleFields || ['title', 'name']
  const values = fields.map(field => item[field]).filter(Boolean)
  return values.length ? values.join(' · ') : `ID ${item.id}`
}

export function sourceSummary(item = {}) {
  return item.summary || item.description || item.detailContent || item.detailsContent || item.body || item.altText || ''
}

export function sourceImage(item = {}) {
  return item.imageFullUrl || item.coverFullUrl || item.fullUrl || item.imageUrl || item.coverUrl || item.url || ''
}
