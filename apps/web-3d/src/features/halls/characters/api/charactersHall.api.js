import request, { resolveAssetUrl } from '../../../../shared/api/request'
import { listInteractiveMaterials, normalizeInteractiveMaterial } from '../../../../shared/api/modules/interaction.api'

export const fallbackPuppetCategories = [
  {
    id: 'fallback-head-piece',
    code: 'head-piece',
    title: '头茬',
    subtitle: '皮影人物头像造型',
    summary: '图鉴分类素材暂未接入时，展厅保留头茬分类占位。',
    fullDescription: '后端图鉴数据不可用时，角色图鉴展厅会以程序化灯箱保持空间结构，不把占位内容当作真实图鉴素材。',
    coverFullUrl: '',
    images: [],
    sortOrder: 1,
    sourceType: 'fallback'
  },
  {
    id: 'fallback-body-piece',
    code: 'body-piece',
    title: '影身',
    subtitle: '皮影人物躯干与服饰造型',
    summary: '图鉴分类素材暂未接入时，展厅保留影身分类占位。',
    fullDescription: '后端图鉴数据不可用时，角色图鉴展厅会以程序化灯箱保持空间结构，不把占位内容当作真实图鉴素材。',
    coverFullUrl: '',
    images: [],
    sortOrder: 2,
    sourceType: 'fallback'
  },
  {
    id: 'fallback-prop',
    code: 'prop',
    title: '道具与布景',
    subtitle: '皮影戏舞台空间元素',
    summary: '图鉴分类素材暂未接入时，展厅保留道具与布景分类占位。',
    fullDescription: '后端图鉴数据不可用时，角色图鉴展厅会以程序化灯箱保持空间结构，不把占位内容当作真实图鉴素材。',
    coverFullUrl: '',
    images: [],
    sortOrder: 3,
    sourceType: 'fallback'
  }
]

export async function listPuppetCategories(options = {}) {
  const items = await request.get('/puppet-categories', null, { timeout: 10000, ...options })
  return (Array.isArray(items) ? items : [])
    .map(normalizePuppetCategory)
    .filter((category) => category.title || category.images.length)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
}

export async function listCharacterMaterials(options = {}) {
  const items = await listInteractiveMaterials({ timeout: 7000, ...options })
  return (Array.isArray(items) ? items : [])
    .map(normalizeCharacterMaterial)
    .filter((item) => item.imageFullUrl)
    .sort(sortCharacterMaterials)
    .slice(0, 48)
}

export async function listCharactersHallContent(options = {}) {
  const [categories, materials] = await Promise.allSettled([
    listPuppetCategories(options),
    listCharacterMaterials(options)
  ])

  return {
    categories: categories.status === 'fulfilled' ? categories.value : [],
    materials: materials.status === 'fulfilled' ? materials.value : [],
    categoryError: categories.status === 'rejected' ? categories.reason : null,
    materialError: materials.status === 'rejected' ? materials.reason : null
  }
}

export function normalizePuppetCategory(item = {}, index = 0) {
  const images = uniqueImages(
    (Array.isArray(item.images) ? item.images : [])
      .map((image) => normalizeCategoryImage(image, item))
      .filter((image) => image.fullUrl)
  )

  const coverSource = item.coverUrl || item.coverFullUrl || images[0]?.url || images[0]?.fullUrl || ''
  const coverFullUrl = resolveAssetUrl(coverSource)
  const hasCoverInImages = coverFullUrl && images.some((image) => image.fullUrl === coverFullUrl)

  if (coverFullUrl && !hasCoverInImages) {
    images.unshift({
      id: `${item.id || item.code || index}-cover`,
      mediaId: null,
      title: item.title || '图鉴封面',
      caption: item.subtitle || item.summary || '',
      usageType: 'cover',
      url: item.coverUrl || coverFullUrl,
      fullUrl: coverFullUrl,
      sortOrder: 0
    })
  }

  return {
    id: item.id ?? item.code ?? `category-${index + 1}`,
    code: item.code || `category-${index + 1}`,
    title: item.title || item.name || `图鉴分类 ${index + 1}`,
    subtitle: item.subtitle || '',
    summary: item.summary || '',
    fullDescription: item.fullDescription || item.body || item.description || '',
    coverUrl: item.coverUrl || '',
    coverFullUrl,
    images,
    sortOrder: item.sortOrder ?? index + 1,
    sourceType: 'puppet-category'
  }
}

export function normalizeCategoryImage(image = {}, category = {}) {
  const source = image.url || image.imageUrl || image.fullUrl || image.imageFullUrl || ''
  return {
    id: image.id ?? image.mediaId ?? `${category.code || category.id || 'category'}-${source}`,
    mediaId: image.mediaId ?? image.media_id ?? null,
    title: image.title || image.caption || image.altText || category.title || '图鉴素材',
    altText: image.altText || image.alt_text || '',
    caption: image.caption || image.title || category.subtitle || '',
    usageType: image.usageType || image.usage_type || '',
    url: image.url || image.imageUrl || '',
    fullUrl: resolveAssetUrl(source),
    sortOrder: image.sortOrder ?? image.sort_order ?? 0
  }
}

export function normalizeCharacterMaterial(item = {}) {
  const normalized = normalizeInteractiveMaterial(item)
  const imageSource = normalized.resolvedImageUrl || normalized.imageUrl || normalized.url || normalized.imageFullUrl || ''
  return {
    id: normalized.id ?? normalized.materialId ?? normalized.mediaId ?? normalized.name,
    title: normalized.title || normalized.name || normalized.caption || '拓展影偶素材',
    name: normalized.name || normalized.title || '',
    description: normalized.description || normalized.summary || normalized.caption || '',
    category: normalized.category || 'material',
    region: normalized.region || '',
    tag: normalized.tag || normalized.tags || '',
    imageUrl: normalized.imageUrl || normalized.url || '',
    imageFullUrl: resolveAssetUrl(imageSource),
    sortOrder: normalized.sortOrder ?? normalized.sort_order ?? 0,
    sourceType: 'interactive-material',
    sourceLabel: '互动素材池'
  }
}

function sortCharacterMaterials(a, b) {
  return getMaterialRank(b) - getMaterialRank(a) ||
    Number(a.sortOrder || 0) - Number(b.sortOrder || 0) ||
    String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN')
}

function getMaterialRank(item = {}) {
  const category = String(item.category || '').toLowerCase()
  if (category === 'character') return 400
  if (category === 'prop') return 320
  if (category === 'region_shadow') return 260
  if (category.includes('figure')) return 220
  if (category.includes('history')) return 80
  return 120
}

function uniqueImages(images = []) {
  const seen = new Set()
  return images.filter((image) => {
    const key = image.fullUrl || image.url || image.id
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
