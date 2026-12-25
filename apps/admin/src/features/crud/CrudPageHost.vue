<template>
  <section>
    <h1 class="page-title">{{ config.title }}</h1>
    <p class="page-subtitle">{{ config.endpoint }}</p>

    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="query.keyword"
          :prefix-icon="Search"
          clearable
          placeholder="关键词"
          style="width: 240px"
          @keyup.enter="load"
        />
        <template v-for="filter in config.filters || []" :key="filter.key">
          <el-select
            v-if="filter.type === 'select'"
            v-model="query[filter.key]"
            clearable
            :placeholder="filter.label"
            style="width: 150px"
          >
            <el-option v-for="option in filter.options" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-input
            v-else
            v-model="query[filter.key]"
            clearable
            :placeholder="filter.label"
            style="width: 150px"
            @keyup.enter="load"
          />
        </template>
        <el-button :icon="Search" type="primary" @click="load">查询</el-button>
        <el-button :icon="Refresh" @click="reset">重置</el-button>
      </div>
      <div class="toolbar-right">
        <el-button :icon="Plus" type="primary" @click="openCreate">新增</el-button>
      </div>
    </div>

    <div class="data-panel">
      <el-table v-loading="loading" :data="items" stripe>
        <el-table-column
          v-for="column in config.columns"
          :key="column.prop"
          :prop="column.prop"
          :label="column.label"
          :width="column.width"
          :min-width="column.minWidth"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <img v-if="column.type === 'image' && row[column.prop]" class="table-thumb" :src="resolveAssetUrl(row[column.prop])" alt="" />
            <el-tag v-else-if="column.type === 'status'" :type="Number(row[column.prop]) === 1 ? 'success' : 'info'" effect="plain">
              {{ Number(row[column.prop]) === 1 ? '启用' : '禁用' }}
            </el-tag>
            <el-tag v-else-if="column.type === 'enumStatus'" :type="statusTagType(row[column.prop])" effect="plain">
              {{ statusLabel(row[column.prop]) }}
            </el-tag>
            <span v-else>{{ row[column.prop] ?? '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" width="156">
          <template #default="{ row }">
            <el-button :icon="Edit" text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button :icon="Delete" text type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-row">
        <el-pagination
          v-model:current-page="query.page"
          v-model:page-size="query.pageSize"
          background
          layout="total, sizes, prev, pager, next, jumper"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          @change="load"
        />
      </div>
    </div>

    <el-drawer v-model="drawerVisible" :title="form.id ? '编辑' : '新增'" size="820px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <div class="form-grid">
          <el-form-item
            v-for="field in config.fields"
            :key="field.key"
            :class="{ 'span-2': field.span === 2 }"
            :label="field.label"
            :prop="field.key"
          >
            <el-input-number
              v-if="field.type === 'number'"
              v-model="form[field.key]"
              :min="field.min ?? 0"
              :controls-position="'right'"
              style="width: 100%"
            />
            <el-select v-else-if="field.type === 'select'" v-model="form[field.key]" clearable style="width: 100%">
              <el-option v-for="option in field.options" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
            <el-select
              v-else-if="field.type === 'reference'"
              v-model="form[field.key]"
              clearable
              filterable
              remote
              reserve-keyword
              :loading="referenceLoading[field.key]"
              :remote-method="keyword => loadReferenceOptions(field, keyword)"
              style="width: 100%"
              @visible-change="visible => visible && loadReferenceOptions(field)"
            >
              <el-option
                v-for="option in referenceOptions[field.key] || []"
                :key="option[field.valueField || 'id']"
                :label="referenceLabel(option, field)"
                :value="option[field.valueField || 'id']"
              />
            </el-select>
            <div v-else-if="field.type === 'media'" class="media-form-field">
              <div v-if="mediaPreviewUrl(field)" class="media-form-preview">
                <img :src="resolveAssetUrl(mediaPreviewUrl(field))" alt="" />
              </div>
              <div v-else class="media-form-empty">
                <el-icon><Picture /></el-icon>
              </div>
              <div class="media-form-main">
                <div class="media-form-title">{{ mediaPreviewTitle(field) }}</div>
                <div class="media-form-meta">当前 ID：{{ form[field.key] || '-' }}</div>
                <div class="media-form-actions">
                  <el-button :icon="Picture" @click="openMediaPicker(field)">选择媒体</el-button>
                  <el-button v-if="form[field.key]" @click="clearMedia(field)">清空</el-button>
                </div>
              </div>
            </div>
            <el-input
              v-else-if="field.type === 'textarea'"
              v-model="form[field.key]"
              type="textarea"
              :rows="4"
            />
            <el-input v-else v-model="form[field.key]" />
          </el-form-item>

          <MediaRelationEditor
            v-if="config.mediaRelation"
            v-model="relationItems"
            :title="config.relationTitle || '媒体图库'"
          />
        </div>
      </el-form>

      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save">保存</el-button>
      </template>
    </el-drawer>

    <MediaPicker
      v-model="mediaPickerVisible"
      :media-type="activeMediaField?.mediaType || ''"
      :title="activeMediaField ? `选择${activeMediaField.label}` : '选择媒体'"
      @select="selectMedia"
    />
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Edit, Picture, Plus, Refresh, Search } from '@element-plus/icons-vue'
import { moduleConfigs } from '@/app/config/modules'
import request, { resolveAssetUrl } from '@/shared/api/request'
import MediaPicker from '@/shared/components/MediaPicker.vue'
import MediaRelationEditor from '@/shared/components/MediaRelationEditor.vue'

const props = defineProps({
  configKey: {
    type: String,
    required: true
  }
})

const config = computed(() => moduleConfigs[props.configKey])
const loading = ref(false)
const saving = ref(false)
const drawerVisible = ref(false)
const mediaPickerVisible = ref(false)
const activeMediaField = ref(null)
const relationItems = ref([])
const items = ref([])
const total = ref(0)
const formRef = ref()
const form = reactive({})
const query = reactive({ page: 1, pageSize: 20, keyword: '' })
const referenceOptions = reactive({})
const referenceLoading = reactive({})

const rules = computed(() => {
  const result = {}
  for (const field of config.value.fields) {
    if (field.required) {
      result[field.key] = [{
        required: true,
        message: `请填写${field.label}`,
        trigger: ['select', 'reference', 'media'].includes(field.type) ? 'change' : 'blur'
      }]
    }
  }
  return result
})

const statusLabel = value => ({
  draft: '草稿',
  published: '已发布',
  archived: '已归档'
})[value] || value || '-'

const statusTagType = value => ({
  draft: 'info',
  published: 'success',
  archived: 'warning'
})[value] || 'info'

const resetQuery = () => {
  Object.keys(query).forEach(key => {
    if (!['page', 'pageSize'].includes(key)) {
      query[key] = ''
    }
  })
  for (const filter of config.value.filters || []) {
    query[filter.key] = ''
  }
  query.page = 1
}

const buildDefaults = () => {
  Object.keys(form).forEach(key => delete form[key])
  Object.assign(form, JSON.parse(JSON.stringify(config.value.defaults || {})))
  relationItems.value = []
}

const load = async () => {
  loading.value = true
  try {
    const result = await request.get(config.value.endpoint, query)
    items.value = result.items || []
    total.value = result.total || 0
  } catch (error) {
    ElMessage.error(error.message || '列表加载失败')
  } finally {
    loading.value = false
  }
}

const reset = () => {
  resetQuery()
  load()
}

const referenceFields = () => config.value.fields.filter(field => field.type === 'reference')

const loadAllReferenceOptions = () => {
  referenceFields().forEach(field => loadReferenceOptions(field))
}

const loadReferenceOptions = async (field, keyword = '') => {
  referenceLoading[field.key] = true
  try {
    const result = await request.get(field.endpoint, {
      page: 1,
      pageSize: 100,
      keyword
    })
    referenceOptions[field.key] = result.items || []
  } catch (error) {
    ElMessage.error(error.message || `${field.label}选项加载失败`)
  } finally {
    referenceLoading[field.key] = false
  }
}

const referenceLabel = (option, field) => {
  const main = option[field.labelField || 'name'] || option.name || option.title || option.id
  const secondary = field.secondaryField ? option[field.secondaryField] : ''
  return secondary ? `${main}（${secondary}）` : String(main)
}

const openCreate = () => {
  buildDefaults()
  drawerVisible.value = true
  loadAllReferenceOptions()
}

const normalizeRelationItem = (item, index) => ({
  mediaId: item.mediaId,
  mediaType: item.mediaType,
  title: item.title,
  url: item.url,
  fullUrl: item.fullUrl,
  usageType: item.usageType || 'gallery',
  caption: item.caption || '',
  sortOrder: Number(item.sortOrder ?? index)
})

const openEdit = async row => {
  buildDefaults()
  drawerVisible.value = true
  saving.value = true
  loadAllReferenceOptions()
  try {
    const detail = await request.get(`${config.value.endpoint}/${row.id}`)
    Object.assign(form, detail)
    relationItems.value = config.value.mediaRelation
      ? (detail.media || []).map(normalizeRelationItem)
      : []
  } catch (error) {
    ElMessage.error(error.message || '详情加载失败')
  } finally {
    saving.value = false
  }
}

const cleanPayload = payload => {
  const result = { ...payload }
  Object.keys(result).forEach(key => {
    if (key.startsWith('__')) {
      delete result[key]
    }
  })
  delete result.media
  return result
}

const relationPayload = () => relationItems.value
  .filter(item => item.mediaId)
  .map((item, index) => ({
    mediaId: item.mediaId,
    usageType: item.usageType || 'gallery',
    caption: item.caption || '',
    sortOrder: Number(item.sortOrder ?? index)
  }))

const saveRelations = async ownerId => {
  if (!config.value.mediaRelation || !ownerId) return
  await request.put(`${config.value.endpoint}/${ownerId}/media`, {
    items: relationPayload()
  })
}

const save = async () => {
  await formRef.value?.validate()
  saving.value = true
  try {
    const payload = cleanPayload(form)
    let saved
    let ownerId = payload.id

    if (payload.id) {
      saved = await request.put(`${config.value.endpoint}/${payload.id}`, payload)
    } else {
      saved = await request.post(config.value.endpoint, payload)
      ownerId = saved?.id
    }

    if (config.value.mediaRelation && !ownerId && relationItems.value.length) {
      throw new Error('内容已保存，但后端未返回新 ID，无法保存媒体关系')
    }
    await saveRelations(ownerId)

    ElMessage.success('保存成功')
    drawerVisible.value = false
    load()
  } catch (error) {
    ElMessage.error(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}

const remove = async row => {
  await ElMessageBox.confirm(`确认删除「${row.title || row.name || row.questionText || row.id}」？`, '删除确认', {
    type: 'warning'
  })
  try {
    await request.delete(`${config.value.endpoint}/${row.id}`)
    ElMessage.success('已删除')
    load()
  } catch (error) {
    ElMessage.error(error.message || '删除失败')
  }
}

const mediaPreviewKey = field => `__${field.key}Media`

const mediaPreviewUrl = field => {
  const selected = form[mediaPreviewKey(field)]
  return selected?.fullUrl || selected?.url || form[field.previewUrlKey] || form[field.urlKey] || ''
}

const mediaPreviewTitle = field => {
  const selected = form[mediaPreviewKey(field)]
  if (selected?.title) return selected.title
  if (form[field.key]) return `已选择媒体 ${form[field.key]}`
  return '未选择媒体'
}

const openMediaPicker = field => {
  activeMediaField.value = field
  mediaPickerVisible.value = true
}

const selectMedia = media => {
  const field = activeMediaField.value
  if (!field) return
  form[field.key] = media.id
  form[mediaPreviewKey(field)] = media
  if (field.urlKey) {
    form[field.urlKey] = media.url
  }
  if (field.previewUrlKey) {
    form[field.previewUrlKey] = media.fullUrl || media.url
  }
}

const clearMedia = field => {
  form[field.key] = null
  delete form[mediaPreviewKey(field)]
  if (field.previewUrlKey) {
    form[field.previewUrlKey] = ''
  }
}

watch(() => props.configKey, () => {
  resetQuery()
  buildDefaults()
  load()
})

onMounted(() => {
  resetQuery()
  buildDefaults()
  load()
})
</script>

<style scoped>
.pagination-row {
  display: flex;
  justify-content: flex-end;
  padding: 16px;
}

.media-form-field {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr);
  gap: 12px;
  width: 100%;
  min-height: 78px;
}

.media-form-preview img,
.media-form-empty {
  width: 86px;
  height: 72px;
  border-radius: 8px;
  border: 1px solid #e3e8f0;
  background: #f7f8fa;
}

.media-form-preview img {
  object-fit: cover;
}

.media-form-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #697586;
  font-size: 26px;
}

.media-form-main {
  min-width: 0;
}

.media-form-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
}

.media-form-meta {
  margin: 4px 0 8px;
  color: #697586;
  font-size: 12px;
}

.media-form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
