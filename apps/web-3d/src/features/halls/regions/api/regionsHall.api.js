import request, { resolveAssetUrl } from '../../../../shared/api/request'

const schoolColors = {
  qinjin: '#ff8a65',
  luanzhou: '#4db6ac',
  shandong: '#ffd54f',
  hangzhou: '#9575cd',
  chuanedian: '#66bb6a',
  xianggan: '#42a5f5',
  chaozhou: '#ec407a',
  other: '#78909c'
}

const fallbackSchoolColor = '#d7c7a7'
const strongPuppetImageKeywords = ['影人', '皮影人物', '人物', '角色', '生旦净丑', '影偶', 'puppet character', 'character']
const mediumPuppetImageKeywords = ['皮影', '地域皮影', '造型', 'shadow puppet', 'puppet', 'shadow']
const weakPuppetImageKeywords = ['剪影', '戏偶', 'shadow']
const characterUsageKeywords = ['character', 'puppet', 'figure', 'role', '影人', '人物', '角色', '造型']
const imageDemotionKeywords = ['地图', '展厅', '流派', '纹样', 'logo', '背景', '海报', '入口', 'map', 'gallery', 'logo', 'background']

export const chinaMapUrl = resolveAssetUrl('/data/maps/china.json')
const requestCache = new Map()
const imagePreloadCache = new Map()

export function withSchoolColor(school = {}, index = 0) {
  const fallbackPalette = ['#d9a35f', '#79c9bf', '#f0d982', '#a992d9', '#81c784', '#77aee8', '#dc6b92']
  return {
    ...school,
    color: schoolColors[school.code] || fallbackPalette[index % fallbackPalette.length] || fallbackSchoolColor
  }
}

export function normalizeRegion(item = {}) {
  const images = Array.isArray(item.images) ? item.images : []
  return {
    ...item,
    id: item.id,
    profileId: item.profileId || item.profile_id,
    code: item.code || item.regionCode || item.region_code,
    provinceName: item.provinceName || item.province_name || item.name,
    shortName: item.shortName || item.short_name,
    schoolCode: item.schoolCode || item.school_code,
    schoolName: item.schoolName || item.school_name,
    region: item.region,
    shapeFeatures: item.shapeFeatures || item.shape_features,
    colorFeatures: item.colorFeatures || item.color_features,
    singingFeatures: item.singingFeatures || item.singing_features,
    representativePlays: item.representativePlays || item.representative_plays,
    summary: item.summary,
    detailContent: item.detailContent || item.detail_content,
    heritageLevel: item.heritageLevel || item.heritage_level,
    images: images.map(normalizeRegionImage)
  }
}

export function normalizeRegionImage(image = {}) {
  const source = image.fullUrl || image.url
  return {
    ...image,
    url: image.url,
    fullUrl: resolveAssetUrl(source),
    title: image.title || image.caption || image.altText || ''
  }
}

export function normalizePuppetImage(item = {}, sourceType = 'region') {
  const source = item.imageFullUrl || item.fullUrl || item.resolvedImageUrl || item.imageUrl || item.url
  const title = item.title || item.name || item.caption || item.altText || '皮影人物'
  return {
    id: item.id ?? item.mediaId ?? item.media_id ?? `${sourceType}-${source || item.title || item.name || ''}`,
    title,
    description: item.description || item.caption || item.altText || '',
    fullUrl: resolveAssetUrl(source),
    sourceType,
    sourceLabel: getPuppetSourceLabel(sourceType),
    sourceTier: getPuppetSourceTier(sourceType),
    qualityLabel: '待校准',
    regionSpecific: false,
    personLike: false,
    score: Number(item.score || 0),
    region: item.region || ''
  }
}

export async function listDailyAppreciations(options = {}) {
  return cachedRequest('daily-appreciations', options, async () => {
    const data = await request.get('/daily-appreciations', null, options)
    return Array.isArray(data) ? data : data.items || []
  })
}

export async function listInteractiveMaterials(options = {}) {
  return cachedRequest('interactive-materials', options, async () => {
    const data = await request.get('/interactive-materials', null, options)
    return Array.isArray(data) ? data : data.items || []
  })
}

export async function listRegionPuppetImages(region = {}, options = {}) {
  return cachedRequest(`puppet-images:${getRegionCacheKey(region)}`, options, async () => {
    const regionImages = collectRegionPuppetImages(region)
    let dailyImages = []

    try {
      const dailyItems = await listDailyAppreciations(options)
      dailyImages = dailyItems
        .filter((item) => isRegionShadowDaily(item) && matchesRegionInItem(item, region))
        .map((item) => scorePuppetImage(normalizePuppetImage(item, 'daily-region-shadow'), region, item))
        .filter((image) => image.score > 0)
    } catch (err) {
      if (!regionImages.length) throw err
    }

    let images = uniquePuppetImages([...dailyImages, ...regionImages]).sort(sortPuppetImages)

    if (images.length < 3) {
      try {
        const materials = await listInteractiveMaterials(options)
        images = uniquePuppetImages([
          ...images,
          ...materials
            .map((item) => scorePuppetImage(normalizePuppetImage(item, 'interactive-material'), region, item))
            .filter((image) => image.score > 0)
        ]).sort(sortPuppetImages)
      } catch (err) {
        if (!images.length) throw err
      }
    }

    const result = images.slice(0, 10)
    preloadPuppetImages(result)
    return result
  })
}

export async function listRegionSchools(options = {}) {
  return cachedRequest('schools', options, async () => {
    const data = await request.get('/schools', null, options)
    return (Array.isArray(data) ? data : []).map(withSchoolColor)
  })
}

export async function listRegions(options = {}) {
  return cachedRequest('regions:profile-map', options, async () => {
    const data = await request.get('/regions', { includeProfile: true, includeImages: false }, options)
    const items = Array.isArray(data) ? data : data.items || []
    return items.map(normalizeRegion)
  })
}

export async function listSchoolRegions(schoolCode, options = {}) {
  if (!schoolCode) return []
  return cachedRequest(`school-regions:${schoolCode}`, options, async () => {
    const data = await request.get(`/schools/${encodeURIComponent(schoolCode)}/regions`, null, options)
    const items = Array.isArray(data) ? data : data.items || []
    return items.map(normalizeRegion)
  })
}

export async function getRegionProfile(regionCode, schoolCode, options = {}) {
  const params = schoolCode ? { schoolCode } : undefined
  return cachedRequest(`region-profile:${schoolCode || 'default'}:${regionCode}`, options, async () => {
    const data = await request.get(`/regions/${regionCode}/profile`, params, options)
    return normalizeRegion(data)
  })
}

export function preloadPuppetImages(images = []) {
  if (typeof window === 'undefined') return Promise.resolve([])
  const tasks = images
    .map((image) => String(image?.fullUrl || '').trim())
    .filter(Boolean)
    .map(preloadImage)
  return Promise.allSettled(tasks)
}

export function prefetchRegionHallBundle(region = {}, options = {}) {
  const regionCode = region.code || region.regionCode || region.region_code
  if (!regionCode) return Promise.resolve([])

  const schoolCode = region.school || region.schoolCode || region.school_code
  const profilePromise = getRegionProfile(regionCode, schoolCode, options)
    .catch((error) => {
      console.warn('[CloudShadow] Region profile prefetch skipped.', error)
      return normalizeRegion(region)
    })

  const schoolRegionsPromise = profilePromise
    .then((profile) => {
      const nextSchoolCode = profile?.schoolCode || schoolCode
      return nextSchoolCode ? listSchoolRegions(nextSchoolCode, options) : []
    })
    .catch((error) => {
      console.warn('[CloudShadow] School regions prefetch skipped.', error)
      return []
    })

  const puppetImagesPromise = profilePromise
    .then((profile) => listRegionPuppetImages(profile || region, options))
    .then((images) => preloadPuppetImages(images).then(() => images))
    .catch((error) => {
      console.warn('[CloudShadow] Region puppet image prefetch skipped.', error)
      return []
    })

  return Promise.allSettled([profilePromise, schoolRegionsPromise, puppetImagesPromise])
}

export function clearRegionsHallCache() {
  requestCache.clear()
  imagePreloadCache.clear()
}

function collectRegionPuppetImages(region = {}) {
  const images = Array.isArray(region?.images) ? region.images : []
  return images
    .filter((image) => String(image.mediaType || image.media_type || 'image').toLowerCase().includes('image'))
    .map((image) => scorePuppetImage(normalizePuppetImage(image, 'region-profile-media'), region, image))
    .filter((image) => image.score > 0)
    .sort(sortPuppetImages)
}

function isRegionShadowDaily(item = {}) {
  const category = String(item.category || '').toLowerCase()
  const tag = String(item.tag || '')
  return category === 'region_shadow' || tag.includes('地域皮影')
}

function scorePuppetImage(image = {}, region = {}, raw = {}) {
  const text = collectSearchText(image, raw)
  const regionSpecific = matchesRegionInItem(raw, region) || matchesRegion(image.region, region) || matchesRegion(text, region)
  const strongScore = scoreKeywordSet(text, strongPuppetImageKeywords, 1)
  const mediumScore = scoreKeywordSet(text, mediumPuppetImageKeywords, 1)
  const usageScore = scoreKeywordSet(text, characterUsageKeywords, 1)
  const demotionScore = scoreKeywordSet(text, imageDemotionKeywords, 1)
  const personLike = strongScore > 0 || (mediumScore > 0 && usageScore > 0 && demotionScore === 0)
  let score = 0

  if (image.sourceType === 'daily-region-shadow') score += 80
  if (image.sourceType === 'region-profile-media') score += 54
  if (image.sourceType === 'interactive-material') score += 12
  if (isRegionShadowDaily(raw)) score += 36
  if (regionSpecific) score += 42
  if (personLike) score += 24

  score += scoreKeywordSet(text, strongPuppetImageKeywords, 34)
  score += scoreKeywordSet(text, mediumPuppetImageKeywords, 18)
  score += scoreKeywordSet(text, weakPuppetImageKeywords, 8)
  score -= scoreKeywordSet(text, imageDemotionKeywords, 30)

  const sourceTier = getPuppetSourceTier(image.sourceType, { regionSpecific, personLike })
  return {
    ...image,
    personLike,
    regionSpecific,
    sourceTier,
    qualityLabel: getPuppetQualityLabel({ ...image, sourceTier, personLike, regionSpecific }),
    score,
    sourceLabel: getPuppetSourceLabel(image.sourceType, sourceTier)
  }
}

function collectSearchText(image = {}, raw = {}) {
  return [
    image.title,
    image.description,
    image.region,
    image.fullUrl,
    raw.region,
    raw.regionName,
    raw.region_name,
    raw.provinceName,
    raw.province_name,
    raw.category,
    raw.tag,
    raw.tags,
    raw.type,
    raw.usageType,
    raw.usage_type,
    raw.mediaKey,
    raw.media_key,
    raw.title,
    raw.name,
    raw.caption,
    raw.description,
    raw.altText,
    raw.alt_text,
    raw.url,
    raw.imageUrl
  ].filter(Boolean).join(' ').toLowerCase()
}

function scoreKeywordSet(text = '', keywords = [], weight = 0) {
  return keywords.reduce((score, keyword) => (
    text.includes(String(keyword).toLowerCase()) ? score + weight : score
  ), 0)
}

function sortPuppetImages(a, b) {
  return getPuppetSourceRank(b) - getPuppetSourceRank(a) ||
    Number(Boolean(b.personLike)) - Number(Boolean(a.personLike)) ||
    Number(Boolean(b.regionSpecific)) - Number(Boolean(a.regionSpecific)) ||
    (b.score || 0) - (a.score || 0)
}

function matchesRegionInItem(item = {}, region = {}) {
  return [
    item.region,
    item.regionName,
    item.region_name,
    item.provinceName,
    item.province_name,
    item.title,
    item.name,
    item.caption,
    item.description,
    item.altText,
    item.alt_text
  ].some((value) => matchesRegion(value, region))
}

function matchesRegion(value = '', region = {}) {
  const source = normalizeRegionToken(value)
  if (!source) return false
  return getRegionAliases(region).some((alias) => {
    const target = normalizeRegionToken(alias)
    return target && (source.includes(target) || target.includes(source))
  })
}

function getRegionAliases(region = {}) {
  return [
    region.provinceName,
    region.province_name,
    region.shortName,
    region.short_name,
    region.name,
    region.region
  ].filter(Boolean)
}

function getPuppetSourceLabel(sourceType = '', sourceTier = '') {
  if (sourceTier === 'current-region-character') return '当前地区人物'
  if (sourceTier === 'current-region-shadow') return '当前地区皮影'
  if (sourceTier === 'region-profile-character') return '地域档案人物'
  if (sourceTier === 'region-profile-shadow') return '地域档案'
  if (sourceType === 'interactive-material') return '通用素材'
  return '整理中'
}

function getPuppetSourceTier(sourceType = '', { regionSpecific = false, personLike = false } = {}) {
  if (sourceType === 'daily-region-shadow') {
    return personLike ? 'current-region-character' : 'current-region-shadow'
  }
  if (sourceType === 'region-profile-media') {
    if (regionSpecific && personLike) return 'region-profile-character'
    return 'region-profile-shadow'
  }
  if (sourceType === 'interactive-material') return 'generic-character'
  return 'placeholder'
}

function getPuppetQualityLabel(image = {}) {
  if (image.sourceTier === 'current-region-character') return '人物优先'
  if (image.sourceTier === 'current-region-shadow') return '地域皮影'
  if (image.sourceTier === 'region-profile-character') return '档案人物'
  if (image.sourceTier === 'region-profile-shadow') return '地域档案'
  if (image.sourceTier === 'generic-character') return '通用降权'
  return '占位'
}

function getPuppetSourceRank(image = {}) {
  const ranks = {
    'current-region-character': 500,
    'current-region-shadow': 420,
    'region-profile-character': 330,
    'region-profile-shadow': 260,
    'generic-character': 80,
    placeholder: 0
  }
  return ranks[image.sourceTier] ?? 0
}

function normalizeRegionToken(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市|地区|等地/g, '')
    .replace(/[、,，;；。.\-—]/g, '')
}

function uniquePuppetImages(images = []) {
  const seen = new Set()
  return images.filter((image) => {
    const key = image.fullUrl || image.id
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function cachedRequest(key, options = {}, loader) {
  if (options.forceRefresh) requestCache.delete(key)
  const cached = requestCache.get(key)
  if (cached?.value) return Promise.resolve(cached.value)
  if (cached?.promise) return cached.promise

  const promise = loader()
    .then((value) => {
      requestCache.set(key, { value })
      return value
    })
    .catch((error) => {
      requestCache.delete(key)
      throw error
    })

  requestCache.set(key, { promise })
  return promise
}

function preloadImage(url) {
  const value = String(url || '').trim()
  if (!value) return Promise.resolve(false)
  const cached = imagePreloadCache.get(value)
  if (cached) return cached

  const promise = new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(true)
    image.onerror = () => resolve(false)
    image.src = value
  })
  imagePreloadCache.set(value, promise)
  return promise
}

function getRegionCacheKey(region = {}) {
  const code = region.code || region.regionCode || region.region_code || region.provinceName || region.shortName || 'unknown'
  const schoolCode = region.school || region.schoolCode || region.school_code || 'default'
  const imageSignature = Array.isArray(region.images)
    ? region.images.map((image) => image.fullUrl || image.url || image.id || image.mediaId).join('|')
    : ''
  return `${schoolCode}:${code}:${imageSignature}`
}
