import request, { resolveAssetUrl } from '../../../../shared/api/request'
import { listInteractiveMaterials, normalizeInteractiveMaterial } from '../../../../shared/api/modules/interaction.api'

export const craftSteps = [
  {
    id: 'select',
    index: '01',
    title: '选皮',
    kicker: 'SELECT HIDE',
    summary: '筛选透光、坚韧且厚薄均匀的皮料，决定皮影成品的基础质感。',
    imageUrl: '/images/art/v2/process/process_img_step_1.png',
    keywords: ['选皮', '皮料', '牛皮', '羊皮', '驴皮', '材料', 'select', 'hide', 'skin']
  },
  {
    id: 'prep',
    index: '02',
    title: '制皮',
    kicker: 'MATERIAL PREP',
    summary: '浸泡、刮制、阴干，让生皮转化为可雕刻的透明皮材。',
    imageUrl: '/images/art/v2/process/process_img_step_2.png',
    keywords: ['制皮', '净皮', '灰皮', '刮制', '浸泡', '阴干', 'prep', 'material']
  },
  {
    id: 'draft',
    index: '03',
    title: '画稿',
    kicker: 'DRAFT LINE',
    summary: '将人物、纹样与关节位置转成线稿，为后续雕刻建立轮廓基准。',
    imageUrl: '/images/art/v2/process/process_img_step_3.png',
    keywords: ['画稿', '样谱', '线稿', '纹样', '图样', '轮廓', 'draft', 'line']
  },
  {
    id: 'transfer',
    index: '04',
    title: '过稿',
    kicker: 'TRACE COPY',
    summary: '醒皮后将样谱精准转印到皮面，固定在木板上准备雕刻。',
    imageUrl: '/images/art/v2/process/process_img_step_4.png',
    keywords: ['过稿', '醒皮', '转印', '钢针', '拷贝', '固定', 'trace', 'copy']
  },
  {
    id: 'carve',
    index: '05',
    title: '镂刻',
    kicker: 'CARVE PATH',
    summary: '用刀路和针孔塑造皮影的镂空纹理，形成透光后的细节层次。',
    imageUrl: '/images/art/v2/process/process_img_step_5.png',
    keywords: ['镂刻', '雕刻', '镂空', '刻刀', '刀路', '刻', '孔', 'carve', 'cut']
  },
  {
    id: 'paint',
    index: '06',
    title: '敷彩透光',
    kicker: 'COLOR LAYER',
    summary: '将色彩敷在皮料上，让影人在灯幕后呈现通透的红、黄、青、绿。',
    imageUrl: '/images/art/v2/process/process_img_step_6.png',
    keywords: ['敷彩', '上色', '色彩', '颜料', '染色', '彩绘', 'paint', 'color']
  },
  {
    id: 'finish',
    index: '07',
    title: '发汗熨平',
    kicker: 'HEAT SET',
    summary: '通过压制、熨烫或烘烤让色彩渗入皮料，并完成定型固色。',
    imageUrl: '/images/art/v2/process/process_img_step_7.png',
    keywords: ['发汗', '熨平', '定型', '固色', '压制', '烘烤', 'heat', 'set']
  },
  {
    id: 'assemble',
    index: '08',
    title: '缀结合成',
    kicker: 'JOINT RIG',
    summary: '通过铆钉、关节和操纵杆连接影人，让造型可以被表演者驱动。',
    imageUrl: '/images/art/v2/process/process_img_step_8.png',
    keywords: ['装订', '铆钉', '关节', '连杆', '操纵杆', '装配', 'assemble', 'joint', 'rig']
  }
]

export async function listCraftHallContent(options = {}) {
  const steps = await listCraftProcessSteps(options)
  const materials = await listCraftHallMaterials({ ...options, steps })
  return { steps, materials }
}

export async function listCraftProcessSteps(options = {}) {
  try {
    const items = await request.get('/craft-process/steps', null, { timeout: 8000, ...options })
    const normalized = (Array.isArray(items) ? items : [])
      .map(normalizeCraftProcessStep)
      .filter((item) => item.title || item.imageUrl)
      .sort((a, b) => Number(a.stepSort || 0) - Number(b.stepSort || 0))

    if (normalized.length) return normalized
  } catch (error) {
    console.warn('[CloudShadow] Craft process steps request wrapper failed.', error)
  }

  try {
    const fallbackItems = await fetchCraftProcessStepsDirect(options)
    if (fallbackItems.length) return fallbackItems
  } catch (error) {
    console.warn('[CloudShadow] Craft process steps direct fetch failed.', error)
  }

  return craftSteps
}

export async function listCraftHallMaterials(options = {}) {
  const steps = options.steps || craftSteps
  try {
    const { steps: _steps, ...requestOptions } = options
    const items = await listInteractiveMaterials({ timeout: 5000, ...requestOptions })
    return classifyCraftMaterials(items.map(normalizeCraftMaterial), steps)
  } catch (error) {
    console.info('[CloudShadow] Craft hall materials fallback to procedural placeholders.', error)
    return classifyCraftMaterials([], steps)
  }
}

export function classifyCraftMaterials(items = [], steps = craftSteps) {
  const byStep = Object.fromEntries(steps.map((step) => [step.id, []]))
  const normalized = items.map(normalizeCraftMaterial)

  normalized.forEach((item) => {
    const matched = steps
      .map((step) => ({
        step,
        score: scoreMaterialForStep(item, step)
      }))
      .sort((a, b) => b.score - a.score)[0]

    if (matched?.score > 0) {
      byStep[matched.step.id].push({
        ...item,
        craftStepId: matched.step.id,
        matchScore: matched.score
      })
    }
  })

  Object.keys(byStep).forEach((stepId) => {
    byStep[stepId] = uniqueMaterials(byStep[stepId])
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 4)
  })

  return {
    all: normalized,
    byStep,
    hasBackendMaterials: normalized.length > 0,
    matchedCount: Object.values(byStep).reduce((total, group) => total + group.length, 0)
  }
}

function normalizeCraftProcessStep(item = {}, index = 0) {
  const fallback = craftSteps[Math.max(Number(item.stepSort || index + 1) - 1, 0)] || craftSteps[index] || craftSteps[0]
  const imageUrl = item.imageFullUrl || item.mediaFullUrl || item.fullUrl || item.imageUrl || item.mediaUrl || ''
  const title = cleanStepTitle(item.title || fallback.title)
  return {
    ...fallback,
    rawId: item.id,
    id: fallback.id,
    index: String(item.stepSort || fallback.index || index + 1).padStart(2, '0'),
    stepSort: item.stepSort || Number(fallback.index || index + 1),
    title,
    subtitle: item.subtitle || fallback.subtitle || '',
    summary: item.summary || fallback.summary || '',
    detailsContent: item.detailsContent || '',
    imageUrl: resolveAssetUrl(imageUrl),
    imageSourceUrl: imageUrl,
    imageTitle: item.title || title,
    sourceType: item.id ? 'craft-process' : 'fallback'
  }
}

async function fetchCraftProcessStepsDirect(options = {}) {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return []
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), options.timeout || 8000)
  try {
    const response = await window.fetch('/api/v1/craft-process/steps', {
      credentials: 'include',
      signal: controller.signal
    })
    if (!response.ok) return []
    const result = await response.json()
    const items = Array.isArray(result) ? result : (Array.isArray(result?.data) ? result.data : [])
    return items
      .map(normalizeCraftProcessStep)
      .filter((item) => item.title || item.imageUrl)
      .sort((a, b) => Number(a.stepSort || 0) - Number(b.stepSort || 0))
  } finally {
    window.clearTimeout(timer)
  }
}

function cleanStepTitle(value = '') {
  return String(value || '')
    .replace(/^[一二三四五六七八九十]+[、.．]\s*/, '')
    .replace(/^\d+[、.．]\s*/, '')
    .trim()
}

function normalizeCraftMaterial(item = {}) {
  const normalized = normalizeInteractiveMaterial(item)
  return {
    ...normalized,
    id: normalized.id ?? normalized.materialId ?? normalized.mediaId ?? normalized.title,
    title: normalized.title || normalized.name || normalized.caption || '工艺素材',
    description: normalized.description || normalized.summary || normalized.caption || '',
    imageUrl: normalized.resolvedImageUrl || '',
    usageType: normalized.usageType || normalized.usage_type || normalized.type || '',
    tags: normalized.tags || normalized.tag || ''
  }
}

function scoreMaterialForStep(item, step) {
  const text = [
    item.title,
    item.description,
    item.usageType,
    item.tags,
    item.category,
    item.imageUrl,
    item.url
  ].filter(Boolean).join(' ').toLowerCase()

  return step.keywords.reduce((score, keyword) => (
    text.includes(String(keyword).toLowerCase()) ? score + 1 : score
  ), 0)
}

function uniqueMaterials(items = []) {
  const seen = new Set()
  return items.filter((item) => {
    const key = item.imageUrl || item.id || item.title
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
