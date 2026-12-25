<template>
  <Transition name="exhibit-panel">
    <aside
      v-if="exhibit"
      ref="panelElement"
      class="exhibit-panel"
      role="dialog"
      aria-modal="true"
      :aria-label="currentPage.title || labels.exhibit"
      tabindex="-1"
      @keydown.left.prevent="showPrevious"
      @keydown.right.prevent="showNext"
      @keydown.home.prevent="showPage(0)"
      @keydown.end.prevent="showPage(pageCount - 1)"
    >
      <button type="button" class="exhibit-panel__close" @click="$emit('close')">
        <span aria-hidden="true">&#8592;</span>
        {{ labels.close }}
      </button>

      <div :key="pageKey" class="exhibit-panel__page" aria-live="polite">
        <header class="exhibit-panel__header">
          <div class="exhibit-panel__meta">
            <span class="exhibit-panel__index">{{ currentPage.index }}</span>
            <span class="exhibit-panel__section">{{ labels.archive }}</span>
          </div>
          <output v-if="hasMultiplePages" class="exhibit-panel__count">
            {{ activeIndex + 1 }} / {{ pageCount }}
          </output>
        </header>

        <div class="exhibit-panel__title-block">
          <p v-if="currentPage.englishTitle" class="exhibit-panel__eyebrow">{{ currentPage.englishTitle }}</p>
          <h2>{{ currentPage.title }}</h2>
          <div v-if="currentPage.demoMode || reviewRequired" class="exhibit-panel__status">
            <strong v-if="currentPage.demoMode" class="exhibit-panel__badge is-demo">{{ labels.demoMode }}</strong>
            <strong v-if="reviewRequired" class="exhibit-panel__badge is-review">{{ labels.reviewRequired }}</strong>
          </div>
        </div>

        <figure
          v-if="hasMediaSlot"
          class="exhibit-panel__media"
          :class="[`is-${mediaFit}`, { 'is-fallback': mediaFailed || !mediaUrl }]"
        >
          <video
            v-if="mediaUrl && isVideo && !mediaFailed"
            :src="mediaUrl"
            muted
            loop
            controls
            autoplay
            playsinline
            @error="handleMediaError"
          ></video>
          <img
            v-else-if="mediaUrl && !mediaFailed"
            :src="mediaUrl"
            :alt="mediaAlt"
            @error="handleMediaError"
          />
          <div v-else class="exhibit-panel__media-fallback" role="img" :aria-label="labels.mediaUnavailable">
            <span>{{ labels.mediaArchive }}</span>
            <strong>{{ currentPage.title || labels.exhibit }}</strong>
            <small>{{ labels.mediaUnavailable }}</small>
          </div>
          <figcaption v-if="mediaCaption">{{ mediaCaption }}</figcaption>
        </figure>

        <div class="exhibit-panel__body">
          <p class="exhibit-panel__summary">{{ currentPage.summary || labels.summaryFallback }}</p>
          <p v-if="sourceLabel" class="exhibit-panel__source">
            <span>{{ labels.source }}</span>
            {{ sourceLabel }}
          </p>
        </div>

        <div v-if="displayTags.length" class="exhibit-panel__tags" :aria-label="labels.tags">
          <i v-for="tag in displayTags" :key="tag">{{ tag }}</i>
        </div>
      </div>

      <nav v-if="hasMultiplePages" class="exhibit-panel__pagination" :aria-label="labels.pagination">
        <button type="button" :aria-label="labels.previous" @click="showPrevious">&#8592;</button>
        <div class="exhibit-panel__dots">
          <button
            v-for="(page, index) in pages"
            :key="page.id || index"
            type="button"
            :class="{ active: index === activeIndex }"
            :aria-label="`${labels.page} ${index + 1}`"
            :aria-current="index === activeIndex ? 'page' : undefined"
            @click="showPage(index)"
          ></button>
        </div>
        <button type="button" :aria-label="labels.next" @click="showNext">&#8594;</button>
      </nav>
    </aside>
  </Transition>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps({
  exhibit: {
    type: Object,
    default: null
  }
})

defineEmits(['close'])

const labels = Object.freeze({
  close: '\u8fd4\u56de',
  exhibit: '\u5c55\u9879',
  pagination: '\u5c55\u9879\u5206\u9875',
  previous: '\u4e0a\u4e00\u9875',
  next: '\u4e0b\u4e00\u9875',
  page: '\u7b2c',
  demoMode: '\u6f14\u793a\u5185\u5bb9',
  reviewRequired: '\u5f85\u4eba\u5de5\u5ba1\u6838',
  archive: 'COLLECTION ARCHIVE',
  mediaArchive: 'MEDIA ARCHIVE',
  mediaUnavailable: '\u5f71\u50cf\u6682\u4e0d\u53ef\u7528\uff0c\u5c55\u9879\u6587\u5b57\u4ecd\u53ef\u9605\u8bfb',
  summaryFallback: '\u6682\u65e0\u66f4\u591a\u7b56\u5c55\u8bf4\u660e\u3002',
  source: '\u8d44\u6599\u6765\u6e90',
  tags: '\u5c55\u9879\u6807\u7b7e'
})

const panelElement = ref(null)
const activeIndex = ref(0)
const mediaFailed = ref(false)

const internalTags = new Set([
  'origin', 'regions', 'craft', 'characters', 'heritage', 'ai-lab', 'ai',
  'curated', 'fallback', 'daily', 'daily_appreciation', 'region_shadow',
  'overview', 'timeline', 'artifact', 'media', 'map', 'compare', 'process',
  'tools', 'material', 'catalog', 'person', 'archive', 'protection', 'station',
  'showcase', 'explain', 'history', 'craft_step', 'region_profile', 'region',
  'content_entry', 'content_item', 'interactive_asset', 'interactive_material',
  'media_asset', 'curated_fallback',
  'image', 'video', 'audio', 'web_map'
])

const sourceTypeLabels = Object.freeze({
  history: '\u5386\u53f2\u6863\u6848',
  craft_step: '\u5de5\u827a\u6d41\u7a0b',
  region_profile: '\u5730\u57df\u6863\u6848',
  content_item: '\u5185\u5bb9\u6863\u6848',
  content_entry: '\u5185\u5bb9\u6863\u6848',
  daily_appreciation: '\u6bcf\u65e5\u4e00\u8d4f',
  interactive_material: '\u4e92\u52a8\u7d20\u6750',
  interactive_asset: '\u4e92\u52a8\u7d20\u6750',
  media_asset: '\u5a92\u4f53\u8d44\u6e90',
  curated_fallback: '\u672c\u5730\u7b56\u5c55'
})

const pages = computed(() => {
  const exhibit = props.exhibit
  if (!exhibit) return []
  const items = Array.isArray(exhibit.items) ? exhibit.items.filter(Boolean) : []
  if (!items.length) return [exhibit]

  return items.map((item, index) => ({
    ...exhibit,
    ...item,
    id: item.id || `${exhibit.id || 'exhibit'}-${index + 1}`,
    index: item.index || String(index + 1).padStart(2, '0'),
    title: item.title || exhibit.title,
    englishTitle: item.englishTitle || item.english_title || exhibit.englishTitle,
    summary: item.summary || item.description || exhibit.summary,
    media: item.media || (index === 0 ? exhibit.media : null),
    asset: item.asset || (index === 0 ? exhibit.asset : ''),
    tags: Array.isArray(item.tags) ? item.tags : exhibit.tags,
    items: undefined
  }))
})

const pageCount = computed(() => pages.value.length)
const hasMultiplePages = computed(() => pageCount.value > 1)
const currentPage = computed(() => pages.value[activeIndex.value] || props.exhibit || {})
const pageKey = computed(() => `${currentPage.value.id || 'page'}:${activeIndex.value}`)
const mediaUrl = computed(() => currentPage.value?.media?.url || currentPage.value?.asset || '')
const isVideo = computed(() => {
  const mediaKind = String(currentPage.value?.media?.kind || '').toLowerCase()
  if (mediaKind) return mediaKind.includes('video')
  return currentPage.value?.type === 'video-screen' && /\.(mp4|webm|ogg)(?:$|[?#])/i.test(mediaUrl.value)
})
const hasMediaSlot = computed(() => Boolean(mediaUrl.value) || currentPage.value?.type !== 'text-plaque')
const mediaFit = computed(() => {
  const explicitFit = String(
    currentPage.value?.media?.fit ||
    currentPage.value?.media?.objectFit ||
    currentPage.value?.mediaFit ||
    ''
  ).toLowerCase()
  if (explicitFit === 'cover' || explicitFit === 'contain') return explicitFit
  if (isVideo.value) return 'cover'

  const type = String(currentPage.value?.type || '').toLowerCase()
  if (['vitrine-item', 'map-layer', 'text-plaque', 'ai-station'].includes(type)) return 'contain'
  if (/\.(?:png|svg|webp)(?:$|[?#])/i.test(mediaUrl.value)) return 'contain'
  return 'cover'
})
const mediaAlt = computed(() => (
  currentPage.value?.media?.altText ||
  currentPage.value?.media?.alt ||
  currentPage.value?.title ||
  labels.exhibit
))
const mediaCaption = computed(() => (
  currentPage.value?.media?.title ||
  currentPage.value?.media?.caption ||
  ''
))
const sourceLabel = computed(() => {
  const page = currentPage.value || {}
  const source = page.source && typeof page.source === 'object' ? page.source : {}
  const namedSource = source.title || source.name || page.sourceTitle || page.sourceName
  const type = normalizeTag(page.sourceType || page.source_type || source.type)
  const typeLabel = sourceTypeLabels[type] || ''
  if (namedSource && namedSource !== page.title) return [typeLabel, namedSource].filter(Boolean).join(' \u00b7 ')
  return typeLabel || namedSource || ''
})
const reviewRequired = computed(() => {
  const page = currentPage.value || {}
  const status = String(page.reviewStatus || page.review_status || '').toLowerCase()
  if (['pending', 'draft', 'review'].includes(status)) return true
  return (Array.isArray(page.tags) ? page.tags : []).some((tag) => String(tag).includes('\u5f85\u4eba\u5de5\u5ba1\u6838'))
})
const displayTags = computed(() => {
  const rawTags = Array.isArray(currentPage.value?.tags) ? currentPage.value.tags : []
  const seen = new Set()
  return rawTags.reduce((result, tag) => {
    const label = String(tag || '').trim()
    const normalized = normalizeTag(label)
    if (!label || internalTags.has(normalized) || label.includes('\u5f85\u4eba\u5de5\u5ba1\u6838')) return result
    if (seen.has(normalized)) return result
    seen.add(normalized)
    result.push(label.replace(/[_-]+/g, ' '))
    return result
  }, []).slice(0, 4)
})

function showPage(index) {
  if (!pageCount.value) return
  activeIndex.value = (index + pageCount.value) % pageCount.value
}

function showPrevious() {
  showPage(activeIndex.value - 1)
}

function showNext() {
  showPage(activeIndex.value + 1)
}

function handleMediaError() {
  mediaFailed.value = true
}

function normalizeTag(value = '') {
  return String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
}

watch(() => props.exhibit, async () => {
  activeIndex.value = 0
  await nextTick()
  panelElement.value?.focus({ preventScroll: true })
}, { immediate: true })

watch(pageKey, () => {
  mediaFailed.value = false
})
</script>
