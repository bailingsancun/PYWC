<template>
  <section class="gallery-curation">
    <header class="page-heading">
      <div>
        <h1 class="page-title">展馆策展</h1>
        <p class="page-subtitle">将现有内容绑定到主展馆的 6 个展区与 24 个固定展位</p>
      </div>
      <el-button :icon="Refresh" :loading="zonesLoading || itemsLoading" @click="refreshAll">刷新</el-button>
    </header>

    <el-alert
      class="contract-alert"
      title="展位来自 R5 GLB 语义契约，不能自定义或跨展区移动。只有“已发布”的映射会在展馆中展示。"
      type="info"
      show-icon
      :closable="false"
    />

    <div v-loading="zonesLoading" class="zone-tabs-panel">
      <el-tabs v-model="activeZoneId" class="zone-tabs">
        <el-tab-pane v-for="zone in zones" :key="zone.zoneId" :name="zone.zoneId">
          <template #label>
            <span class="zone-tab-label">
              <b>{{ zone.number }}</b>
              <span>{{ zone.title }}</span>
              <i :class="{ inactive: zone.status !== 'published' }" />
            </span>
          </template>
        </el-tab-pane>
      </el-tabs>
    </div>

    <template v-if="activeZone">
      <section class="zone-summary-card">
        <div class="zone-index">{{ activeZone.number }}</div>
        <div class="zone-summary-copy">
          <div class="zone-title-row">
            <h2>{{ activeZone.title }}</h2>
            <span>{{ activeZone.englishTitle }}</span>
            <el-tag :type="statusMeta(activeZone.status).type" effect="plain">
              {{ statusMeta(activeZone.status).label }}
            </el-tag>
          </div>
          <p>{{ activeZone.summary || '暂无展区摘要，可在展区设置中补充。' }}</p>
        </div>
        <el-button :icon="Setting" @click="openZoneEditor">展区设置</el-button>
      </section>

      <div v-loading="itemsLoading" class="slot-grid">
        <section v-for="slot in activeSlots" :key="slot.id" class="slot-card">
          <header class="slot-header">
            <div>
              <div class="slot-title-row">
                <h3>{{ slot.title }}</h3>
                <el-tag size="small" effect="plain">{{ slot.type }}</el-tag>
              </div>
              <code>{{ slot.id }}</code>
            </div>
            <el-button :icon="Plus" type="primary" plain @click="openCreate(slot.id)">添加内容</el-button>
          </header>

          <div
            class="curation-list"
            :class="{ 'is-drop-target': dragState.slotId === slot.id }"
            @dragover.prevent
            @drop.prevent="dropItem(slot.id, null)"
          >
            <article
              v-for="item in itemsForSlot(slot.id)"
              :key="item.id"
              class="curation-item"
              :class="{ 'is-dragging': dragState.itemId === item.id }"
              @dragover.prevent
              @drop.stop.prevent="dropItem(slot.id, item.id)"
            >
              <span
                class="drag-handle"
                draggable="true"
                title="拖动排序"
                @dragstart="startDrag($event, item)"
                @dragend="endDrag"
              >
                <el-icon><Rank /></el-icon>
              </span>

              <div class="item-preview">
                <img v-if="itemImage(item)" :src="resolveAssetUrl(itemImage(item))" alt="" />
                <el-icon v-else><Document /></el-icon>
              </div>

              <div class="item-copy">
                <div class="item-title-line">
                  <strong>{{ itemTitle(item) }}</strong>
                  <el-tag :type="statusMeta(item.status).type" size="small" effect="plain">
                    {{ statusMeta(item.status).label }}
                  </el-tag>
                </div>
                <p>{{ itemSummary(item) || '暂无摘要' }}</p>
                <span>{{ sourceLabel(item.sourceType) }} · ID {{ item.sourceId }}</span>
              </div>

              <div class="item-actions">
                <el-button :icon="Edit" text type="primary" @click="openEdit(item)">编辑</el-button>
                <el-button
                  v-if="item.status === 'published'"
                  text
                  @click="changeStatus(item, 'archived')"
                >归档</el-button>
                <el-button v-else text type="success" @click="changeStatus(item, 'published')">发布</el-button>
                <el-button :icon="Delete" text type="danger" @click="removeItem(item)" />
              </div>
            </article>

            <div v-if="itemsForSlot(slot.id).length === 0" class="slot-empty">
              <el-icon><Collection /></el-icon>
              <span>该展位暂无策展内容</span>
              <el-button text type="primary" @click="openCreate(slot.id)">立即添加</el-button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <el-drawer
      v-model="itemDrawerVisible"
      :title="itemForm.id ? '编辑展位内容' : '添加展位内容'"
      size="720px"
      destroy-on-close
      @closed="resetItemForm"
    >
      <el-form ref="itemFormRef" :model="itemForm" :rules="itemRules" label-position="top">
        <div class="form-grid">
          <el-form-item label="所属展区">
            <el-input :model-value="`${activeZone?.number || ''} · ${activeZone?.title || ''}`" disabled />
          </el-form-item>
          <el-form-item label="固定展位" prop="slotId">
            <el-select v-model="itemForm.slotId" style="width: 100%">
              <el-option
                v-for="slot in activeSlots"
                :key="slot.id"
                :label="`${slot.title} · ${slot.type}`"
                :value="slot.id"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="内容来源" prop="sourceType">
            <el-select v-model="itemForm.sourceType" style="width: 100%" @change="onSourceTypeChange">
              <el-option v-for="source in SOURCE_TYPES" :key="source.value" :label="source.label" :value="source.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="来源记录" prop="sourceId">
            <el-select
              v-model="itemForm.sourceId"
              filterable
              remote
              clearable
              reserve-keyword
              :remote-method="loadSourceOptions"
              :loading="sourceLoading"
              placeholder="输入关键词搜索"
              style="width: 100%"
              @change="onSourceSelected"
            >
              <el-option
                v-for="option in sourceOptions"
                :key="option.id"
                :label="sourceOptionTitle(option)"
                :value="option.id"
              />
            </el-select>
          </el-form-item>
        </div>

        <section v-if="selectedSource" class="source-preview">
          <div class="source-preview-media">
            <img v-if="sourceImage(selectedSource)" :src="resolveAssetUrl(sourceImage(selectedSource))" alt="" />
            <el-icon v-else><Document /></el-icon>
          </div>
          <div>
            <span>来源预览</span>
            <strong>{{ sourceOptionTitle(selectedSource) }}</strong>
            <p>{{ sourceSummary(selectedSource) || '该条记录没有摘要。' }}</p>
          </div>
        </section>

        <el-divider content-position="left">展馆内容覆盖（可选）</el-divider>

        <div class="form-grid">
          <el-form-item label="标题覆盖">
            <el-input v-model="itemForm.titleOverride" maxlength="120" show-word-limit placeholder="留空则使用来源标题" />
          </el-form-item>
          <el-form-item label="展示状态" prop="status">
            <el-select v-model="itemForm.status" style="width: 100%">
              <el-option v-for="status in ITEM_STATUSES" :key="status.value" :label="status.label" :value="status.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="摘要覆盖" class="span-2">
            <el-input
              v-model="itemForm.summaryOverride"
              type="textarea"
              :rows="4"
              maxlength="500"
              show-word-limit
              placeholder="留空则使用来源摘要"
            />
          </el-form-item>
          <el-form-item label="排序值">
            <el-input-number v-model="itemForm.sortOrder" :min="0" :max="9999" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="媒体覆盖" class="span-2">
            <div class="media-override">
              <div class="media-override-preview">
                <img v-if="itemMediaPreview" :src="resolveAssetUrl(itemMediaPreview)" alt="" />
                <el-icon v-else><Picture /></el-icon>
              </div>
              <div>
                <strong>{{ itemForm.media?.title || (itemForm.mediaId ? `媒体 ID ${itemForm.mediaId}` : '使用来源媒体') }}</strong>
                <p>可为该展位指定独立的封面、图片、音频或视频。</p>
                <el-button :icon="Picture" @click="mediaPickerVisible = true">选择媒体</el-button>
                <el-button v-if="itemForm.mediaId" text type="danger" @click="clearMedia">清除覆盖</el-button>
              </div>
            </div>
          </el-form-item>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="itemDrawerVisible = false">取消</el-button>
        <el-button :loading="itemSaving" type="primary" @click="saveItem">保存</el-button>
      </template>
    </el-drawer>

    <el-dialog v-model="zoneDialogVisible" title="展区设置" width="560px">
      <el-form ref="zoneFormRef" :model="zoneForm" :rules="zoneRules" label-position="top">
        <el-form-item label="展区编码">
          <el-input v-model="zoneForm.zoneId" disabled />
        </el-form-item>
        <el-form-item label="展区名称" prop="title">
          <el-input v-model="zoneForm.title" maxlength="80" show-word-limit />
        </el-form-item>
        <el-form-item label="展区摘要">
          <el-input v-model="zoneForm.summary" type="textarea" :rows="4" maxlength="500" show-word-limit />
        </el-form-item>
        <div class="form-grid">
          <el-form-item label="状态">
            <el-select v-model="zoneForm.status" style="width: 100%">
              <el-option v-for="status in ITEM_STATUSES" :key="status.value" :label="status.label" :value="status.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="排序">
            <el-input-number v-model="zoneForm.sortOrder" :min="0" :max="999" controls-position="right" style="width: 100%" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="zoneDialogVisible = false">取消</el-button>
        <el-button :loading="zoneSaving" type="primary" @click="saveZone">保存</el-button>
      </template>
    </el-dialog>

    <MediaPicker v-model="mediaPickerVisible" title="选择展位媒体" @select="selectMedia" />
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Collection,
  Delete,
  Document,
  Edit,
  Picture,
  Plus,
  Rank,
  Refresh,
  Setting
} from '@element-plus/icons-vue'
import { resolveAssetUrl } from '@/shared/api/request'
import MediaPicker from '@/shared/components/MediaPicker.vue'
import {
  ITEM_STATUSES,
  SOURCE_TYPES,
  ZONE_CONTRACT,
  sourceDefinition,
  sourceImage,
  sourceSummary,
  sourceTitle,
  zoneContract
} from './galleryCuration.config'
import {
  createGalleryZoneItem,
  deleteGalleryZoneItem,
  fetchGallerySources,
  fetchGalleryZoneItems,
  fetchGalleryZones,
  reorderGalleryZoneItems,
  updateGalleryZone,
  updateGalleryZoneItem
} from './galleryCuration.api'

const zonesLoading = ref(false)
const itemsLoading = ref(false)
const itemSaving = ref(false)
const zoneSaving = ref(false)
const sourceLoading = ref(false)
const itemDrawerVisible = ref(false)
const zoneDialogVisible = ref(false)
const mediaPickerVisible = ref(false)
const activeZoneId = ref('origin')
const zones = ref([])
const items = ref([])
const sourceOptions = ref([])
const itemFormRef = ref()
const zoneFormRef = ref()
let sourceRequestId = 0
let itemsRequestId = 0

const itemForm = reactive({})
const zoneForm = reactive({})
const dragState = reactive({ itemId: null, slotId: '' })

const itemRules = {
  slotId: [{ required: true, message: '请选择固定展位', trigger: 'change' }],
  sourceType: [{ required: true, message: '请选择内容来源', trigger: 'change' }],
  sourceId: [{ required: true, message: '请选择来源记录', trigger: 'change' }],
  status: [{ required: true, message: '请选择展示状态', trigger: 'change' }]
}

const zoneRules = {
  title: [{ required: true, message: '请填写展区名称', trigger: 'blur' }]
}

const activeZone = computed(() => zones.value.find(zone => zone.zoneId === activeZoneId.value))
const activeContract = computed(() => zoneContract(activeZoneId.value) || ZONE_CONTRACT[0])
const activeSlots = computed(() => activeContract.value?.slots || [])
const selectedSource = computed(() => {
  if (!itemForm.sourceId) return null
  return sourceOptions.value.find(option => String(option.id) === String(itemForm.sourceId)) || itemForm.source || null
})
const itemMediaPreview = computed(() => {
  const media = itemForm.media || {}
  return media.fullUrl || media.url || ''
})

function normalizeZones(apiZones) {
  const lookup = new Map((apiZones || []).map(zone => [String(zone.zoneId || zone.code || ''), zone]))
  return ZONE_CONTRACT.map((contract, index) => {
    const raw = lookup.get(contract.id) || {}
    return {
      ...raw,
      zoneId: contract.id,
      number: contract.number,
      title: raw.title || contract.title,
      englishTitle: raw.englishTitle || contract.englishTitle,
      summary: raw.summary || '',
      status: raw.status === 1 || raw.status === '1'
        ? 'published'
        : (raw.status === 0 || raw.status === '0' ? 'archived' : (raw.status || 'draft')),
      sortOrder: Number(raw.sortOrder ?? index + 1),
      contractOrder: index
    }
  }).sort((left, right) => left.sortOrder - right.sortOrder || left.contractOrder - right.contractOrder)
}

function normalizeItem(item) {
  const rawStatus = item.status ?? item.publishStatus
  return {
    ...item,
    id: item.id,
    zoneId: item.zoneId || item.zoneCode || activeZoneId.value,
    slotId: item.slotId || item.anchorId,
    sourceType: item.sourceType || item.source?.type,
    sourceId: item.sourceId || item.source?.id,
    status: rawStatus === 1 || rawStatus === '1' ? 'published' : (rawStatus === 0 || rawStatus === '0' ? 'archived' : (rawStatus || 'draft')),
    sortOrder: Number(item.sortOrder || 0)
  }
}

async function loadZones() {
  zonesLoading.value = true
  try {
    zones.value = normalizeZones(await fetchGalleryZones())
    if (!zones.value.some(zone => zone.zoneId === activeZoneId.value)) {
      activeZoneId.value = zones.value[0]?.zoneId || 'origin'
    }
  } catch (error) {
    ElMessage.error(error.message || '展区列表加载失败')
    zones.value = normalizeZones([])
  } finally {
    zonesLoading.value = false
  }
}

async function loadItems() {
  if (!activeZoneId.value) return
  const zoneId = activeZoneId.value
  const requestId = ++itemsRequestId
  itemsLoading.value = true
  try {
    const result = await fetchGalleryZoneItems(zoneId)
    if (requestId !== itemsRequestId || zoneId !== activeZoneId.value) return
    items.value = result.map(normalizeItem)
  } catch (error) {
    if (requestId !== itemsRequestId || zoneId !== activeZoneId.value) return
    items.value = []
    ElMessage.error(error.message || '展位内容加载失败')
  } finally {
    if (requestId === itemsRequestId) itemsLoading.value = false
  }
}

async function refreshAll() {
  await loadZones()
  await loadItems()
}

function itemsForSlot(slotId) {
  return items.value
    .filter(item => item.slotId === slotId)
    .sort((left, right) => left.sortOrder - right.sortOrder || Number(left.id) - Number(right.id))
}

function sourceLabel(sourceType) {
  return sourceDefinition(sourceType)?.label || sourceType || '未知来源'
}

function sourceOptionTitle(option) {
  return sourceTitle(option, sourceDefinition(itemForm.sourceType))
}

function statusMeta(status) {
  return ITEM_STATUSES.find(option => option.value === status) || ITEM_STATUSES[0]
}

function itemTitle(item) {
  return item.titleOverride || item.title || item.sourceTitle || item.source?.title || `${sourceLabel(item.sourceType)} #${item.sourceId}`
}

function itemSummary(item) {
  return item.summaryOverride || item.summary || item.sourceSummary || item.source?.summary || ''
}

function itemImage(item) {
  const media = item.media || item.overrideMedia || {}
  return media.fullUrl || media.url || item.imageFullUrl || item.imageUrl || ''
}

function resetItemForm() {
  sourceRequestId += 1
  sourceOptions.value = []
  Object.keys(itemForm).forEach(key => delete itemForm[key])
  Object.assign(itemForm, {
    id: null,
    zoneId: activeZoneId.value,
    slotId: activeSlots.value[0]?.id || '',
    sourceType: 'content_item',
    sourceId: null,
    source: null,
    mediaId: null,
    media: null,
    titleOverride: '',
    summaryOverride: '',
    status: 'published',
    sortOrder: 0
  })
}

function openCreate(slotId) {
  resetItemForm()
  itemForm.slotId = slotId
  itemForm.sortOrder = itemsForSlot(slotId).length
  itemDrawerVisible.value = true
  loadSourceOptions('')
}

async function openEdit(item) {
  resetItemForm()
  Object.assign(itemForm, {
    id: item.id,
    zoneId: item.zoneId,
    slotId: item.slotId,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    source: item.source || null,
    // `media` is the effective preview (source media or explicit override).
    // Only `mediaId` represents an override selected by the curator.
    mediaId: item.mediaId ?? null,
    media: item.media || null,
    titleOverride: item.titleOverride || '',
    summaryOverride: item.summaryOverride || '',
    status: item.status,
    sortOrder: item.sortOrder
  })
  if (itemForm.source) sourceOptions.value = [itemForm.source]
  itemDrawerVisible.value = true
  await loadSourceOptions(item.source?.title || item.sourceTitle || item.title || '')
}

function onSourceTypeChange() {
  itemForm.sourceId = null
  itemForm.source = null
  sourceOptions.value = []
  loadSourceOptions('')
}

function onSourceSelected(value) {
  itemForm.source = sourceOptions.value.find(option => String(option.id) === String(value)) || null
}

async function loadSourceOptions(keyword = '') {
  const definition = sourceDefinition(itemForm.sourceType)
  if (!definition) return
  const requestId = ++sourceRequestId
  sourceLoading.value = true
  try {
    const resultItems = await fetchGallerySources(definition.value, keyword, 50)
    if (requestId !== sourceRequestId) return
    const selected = itemForm.source
    sourceOptions.value = selected && !resultItems.some(option => String(option.id) === String(selected.id))
      ? [selected, ...resultItems]
      : resultItems
  } catch (error) {
    if (requestId === sourceRequestId) ElMessage.error(error.message || '来源记录加载失败')
  } finally {
    if (requestId === sourceRequestId) sourceLoading.value = false
  }
}

function itemPayload(source = itemForm, status = source.status) {
  return {
    zoneId: source.zoneId || activeZoneId.value,
    slotId: source.slotId,
    sourceType: source.sourceType,
    sourceId: source.sourceId,
    mediaId: source.mediaId ?? null,
    titleOverride: String(source.titleOverride || '').trim() || null,
    summaryOverride: String(source.summaryOverride || '').trim() || null,
    status,
    sortOrder: Number(source.sortOrder || 0)
  }
}

async function saveItem() {
  await itemFormRef.value?.validate()
  itemSaving.value = true
  try {
    const payload = itemPayload()
    if (itemForm.id) await updateGalleryZoneItem(itemForm.id, payload)
    else await createGalleryZoneItem(payload)
    ElMessage.success('展位内容已保存')
    itemDrawerVisible.value = false
    await loadItems()
  } catch (error) {
    ElMessage.error(error.message || '展位内容保存失败')
  } finally {
    itemSaving.value = false
  }
}

async function changeStatus(item, status) {
  try {
    await updateGalleryZoneItem(item.id, itemPayload(item, status))
    item.status = status
    ElMessage.success(status === 'published' ? '已发布' : '已归档')
  } catch (error) {
    ElMessage.error(error.message || '状态更新失败')
  }
}

async function removeItem(item) {
  try {
    await ElMessageBox.confirm(`确认删除「${itemTitle(item)}」的展位映射？原始内容不会被删除。`, '删除确认', {
      type: 'warning'
    })
    await deleteGalleryZoneItem(item.id)
    ElMessage.success('展位映射已移出发布内容并归档')
    await loadItems()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error.message || '删除失败')
  }
}

function selectMedia(media) {
  itemForm.mediaId = media.id
  itemForm.media = media
}

function clearMedia() {
  itemForm.mediaId = null
  itemForm.media = null
}

function startDrag(event, item) {
  dragState.itemId = item.id
  dragState.slotId = item.slotId
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', String(item.id))
}

function endDrag() {
  dragState.itemId = null
  dragState.slotId = ''
}

async function dropItem(slotId, beforeItemId) {
  if (!dragState.itemId || dragState.slotId !== slotId || dragState.itemId === beforeItemId) {
    endDrag()
    return
  }

  const slotItems = itemsForSlot(slotId)
  const previousOrders = new Map(slotItems.map(item => [item.id, item.sortOrder]))
  const sourceIndex = slotItems.findIndex(item => item.id === dragState.itemId)
  const [moved] = slotItems.splice(sourceIndex, 1)
  const targetIndex = beforeItemId == null ? slotItems.length : slotItems.findIndex(item => item.id === beforeItemId)
  slotItems.splice(targetIndex < 0 ? slotItems.length : targetIndex, 0, moved)
  slotItems.forEach((item, index) => { item.sortOrder = index })
  endDrag()

  try {
    const orderedIds = activeSlots.value.flatMap(slot => itemsForSlot(slot.id)).map(item => item.id)
    items.value = (await reorderGalleryZoneItems(activeZoneId.value, orderedIds)).map(normalizeItem)
    ElMessage.success('排序已保存')
  } catch (error) {
    slotItems.forEach(item => { item.sortOrder = previousOrders.get(item.id) })
    ElMessage.error(error.message || '排序保存失败')
  }
}

function openZoneEditor() {
  Object.keys(zoneForm).forEach(key => delete zoneForm[key])
  Object.assign(zoneForm, {
    zoneId: activeZone.value.zoneId,
    title: activeZone.value.title,
    summary: activeZone.value.summary || '',
    status: activeZone.value.status,
    sortOrder: activeZone.value.sortOrder
  })
  zoneDialogVisible.value = true
}

async function saveZone() {
  await zoneFormRef.value?.validate()
  zoneSaving.value = true
  try {
    await updateGalleryZone(zoneForm.zoneId, {
      title: zoneForm.title.trim(),
      summary: zoneForm.summary.trim(),
      status: zoneForm.status,
      sortOrder: Number(zoneForm.sortOrder || 0)
    })
    ElMessage.success('展区设置已保存')
    zoneDialogVisible.value = false
    await loadZones()
  } catch (error) {
    ElMessage.error(error.message || '展区设置保存失败')
  } finally {
    zoneSaving.value = false
  }
}

watch(activeZoneId, () => {
  endDrag()
  items.value = []
  loadItems()
})

onMounted(async () => {
  resetItemForm()
  await loadZones()
  await loadItems()
})
</script>

<style scoped>
.gallery-curation {
  min-width: 0;
}

.page-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.contract-alert {
  margin-top: 18px;
}

.zone-tabs-panel {
  min-height: 66px;
  margin-top: 18px;
  padding: 0 18px;
  border: 1px solid #e3e8f0;
  border-radius: 10px;
  background: #fff;
}

.zone-tabs :deep(.el-tabs__header) {
  margin: 0;
}

.zone-tabs :deep(.el-tabs__nav) {
  width: 100%;
}

.zone-tabs :deep(.el-tabs__item) {
  flex: 1;
  height: 64px;
  padding: 0 18px;
}

.zone-tabs :deep(.el-tabs__content) {
  display: none;
}

.zone-tab-label {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
}

.zone-tab-label b {
  color: #7a8799;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 11px;
}

.zone-tab-label i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #24a66a;
}

.zone-tab-label i.inactive {
  background: #9ca6b5;
}

.zone-summary-card {
  display: grid;
  grid-template-columns: 54px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  margin: 18px 0;
  padding: 18px;
  border: 1px solid #d9e2ef;
  border-radius: 10px;
  background: linear-gradient(135deg, #f7faff 0%, #fff 55%);
}

.zone-index {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 10px;
  background: #17233b;
  color: #fff;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 20px;
  font-weight: 700;
}

.zone-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.zone-title-row h2 {
  margin: 0;
  font-size: 18px;
}

.zone-title-row > span {
  color: #7a8799;
  font-size: 12px;
  text-transform: uppercase;
}

.zone-summary-copy p {
  margin: 7px 0 0;
  color: #596579;
  font-size: 13px;
  line-height: 1.65;
}

.slot-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  min-height: 360px;
}

.slot-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e3e8f0;
  border-radius: 10px;
  background: #fff;
}

.slot-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 16px;
  border-bottom: 1px solid #edf0f5;
  background: #fbfcfe;
}

.slot-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.slot-title-row h3 {
  margin: 0;
  color: #1c2738;
  font-size: 15px;
}

.slot-header code {
  display: block;
  margin-top: 6px;
  color: #7a8799;
  font-size: 11px;
}

.curation-list {
  min-height: 150px;
  padding: 10px;
  transition: background-color 0.15s ease;
}

.curation-list.is-drop-target {
  background: #f3f7ff;
}

.curation-item {
  display: grid;
  grid-template-columns: 26px 72px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: #fff;
  transition: border-color 0.15s ease, opacity 0.15s ease, box-shadow 0.15s ease;
}

.curation-item + .curation-item {
  margin-top: 8px;
}

.curation-item:hover {
  border-color: #d8e1ef;
  box-shadow: 0 4px 15px rgb(34 54 91 / 8%);
}

.curation-item.is-dragging {
  opacity: 0.45;
}

.drag-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 42px;
  color: #8b96a6;
  cursor: grab;
  font-size: 18px;
}

.drag-handle:active {
  cursor: grabbing;
}

.item-preview,
.source-preview-media,
.media-override-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid #e3e8f0;
  border-radius: 7px;
  background: #f5f7fb;
  color: #929cab;
}

.item-preview {
  width: 72px;
  height: 58px;
  font-size: 22px;
}

.item-preview img,
.source-preview-media img,
.media-override-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item-copy {
  min-width: 0;
}

.item-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.item-title-line strong {
  overflow: hidden;
  color: #263246;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-copy p {
  display: -webkit-box;
  overflow: hidden;
  margin: 4px 0;
  color: #697586;
  font-size: 12px;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.item-copy > span {
  color: #8b96a6;
  font-size: 11px;
}

.item-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.item-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.slot-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 130px;
  color: #99a3b2;
  font-size: 13px;
}

.slot-empty .el-icon {
  margin-bottom: 8px;
  font-size: 28px;
}

.source-preview {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 14px;
  margin: 12px 0 20px;
  padding: 12px;
  border: 1px solid #dbe4f1;
  border-radius: 9px;
  background: #f7faff;
}

.source-preview-media {
  width: 112px;
  height: 86px;
  font-size: 28px;
}

.source-preview span {
  display: block;
  margin-bottom: 4px;
  color: #315aaf;
  font-size: 11px;
  font-weight: 700;
}

.source-preview strong {
  color: #263246;
  font-size: 14px;
}

.source-preview p {
  display: -webkit-box;
  overflow: hidden;
  margin: 6px 0 0;
  color: #697586;
  font-size: 12px;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.media-override {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 14px;
  width: 100%;
}

.media-override-preview {
  width: 112px;
  height: 86px;
  font-size: 30px;
}

.media-override strong {
  display: block;
  color: #263246;
  font-size: 13px;
}

.media-override p {
  margin: 5px 0 9px;
  color: #697586;
  font-size: 12px;
}

@media (max-width: 1280px) {
  .slot-grid {
    grid-template-columns: 1fr;
  }

  .zone-tabs :deep(.el-tabs__item) {
    padding: 0 10px;
  }

  .zone-tab-label span {
    font-size: 12px;
  }
}

@media (max-width: 820px) {
  .zone-tabs-panel {
    overflow-x: auto;
  }

  .zone-tabs {
    min-width: 760px;
  }

  .zone-summary-card {
    grid-template-columns: 48px minmax(0, 1fr);
  }

  .zone-summary-card > .el-button {
    grid-column: 1 / -1;
  }

  .curation-item {
    grid-template-columns: 24px 60px minmax(0, 1fr);
  }

  .item-preview {
    width: 60px;
    height: 52px;
  }

  .item-actions {
    grid-column: 2 / -1;
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
