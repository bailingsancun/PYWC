<template>
  <el-dialog v-model="visible" :title="title" width="920px" class="media-picker-dialog">
    <div class="media-picker-toolbar">
      <el-input
        v-model="query.keyword"
        :prefix-icon="Search"
        clearable
        placeholder="搜索标题、地址或标识"
        style="width: 260px"
        @keyup.enter="load"
      />
      <el-select v-model="query.mediaType" clearable placeholder="媒体类型" style="width: 140px">
        <el-option v-for="type in mediaTypesOptions" :key="type.value" :label="type.label" :value="type.value" />
      </el-select>
      <el-input v-model="query.pageSource" clearable placeholder="模块来源" style="width: 140px" @keyup.enter="load" />
      <el-button :icon="Search" type="primary" @click="load">查询</el-button>
      <el-button :icon="Refresh" @click="reset">重置</el-button>
    </div>

    <div v-loading="loading" class="media-picker-grid">
      <button
        v-for="item in items"
        :key="item.id"
        class="media-picker-item"
        type="button"
        @click="choose(item)"
      >
        <img v-if="item.mediaType === 'image'" :src="resolveAssetUrl(item.fullUrl || item.url)" alt="" />
        <el-icon v-else class="media-picker-file"><Document /></el-icon>
        <span class="media-picker-title">{{ item.title || item.url }}</span>
        <span class="media-picker-meta">ID {{ item.id }} · {{ item.mediaType || 'other' }}</span>
        <span class="media-picker-url">{{ item.url }}</span>
      </button>
    </div>

    <el-empty v-if="!loading && items.length === 0" description="暂无可选媒体" />

    <template #footer>
      <el-pagination
        v-model:current-page="query.page"
        v-model:page-size="query.pageSize"
        background
        layout="total, prev, pager, next"
        :page-sizes="[12, 24, 48]"
        :total="total"
        @change="load"
      />
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Document, Refresh, Search } from '@element-plus/icons-vue'
import request, { resolveAssetUrl } from '@/shared/api/request'
import { mediaTypesOptions } from '@/app/config/modules'
import { ElMessage } from 'element-plus'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    default: '选择媒体'
  },
  mediaType: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['update:modelValue', 'select'])

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

const loading = ref(false)
const items = ref([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 12,
  keyword: '',
  mediaType: props.mediaType,
  pageSource: '',
  status: 1
})

const load = async () => {
  loading.value = true
  try {
    const result = await request.get('/admin/media', query)
    items.value = result.items || []
    total.value = result.total || 0
  } catch (error) {
    ElMessage.error(error.message || '媒体加载失败')
  } finally {
    loading.value = false
  }
}

const reset = () => {
  Object.assign(query, {
    page: 1,
    keyword: '',
    mediaType: props.mediaType,
    pageSource: '',
    status: 1
  })
  load()
}

const choose = item => {
  emit('select', item)
  visible.value = false
}

watch(() => props.modelValue, value => {
  if (value) {
    query.mediaType = props.mediaType || query.mediaType
    load()
  }
})

watch(() => props.mediaType, value => {
  query.mediaType = value
})
</script>

<style scoped>
.media-picker-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.media-picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  min-height: 280px;
}

.media-picker-item {
  display: grid;
  grid-template-rows: 112px auto auto auto;
  gap: 6px;
  width: 100%;
  padding: 8px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fff;
  color: #18212f;
  cursor: pointer;
  text-align: left;
}

.media-picker-item:hover {
  border-color: #315aaf;
  box-shadow: 0 6px 18px rgb(49 90 175 / 12%);
}

.media-picker-item img,
.media-picker-file {
  width: 100%;
  height: 112px;
  border-radius: 6px;
  background: #f7f8fa;
  object-fit: cover;
}

.media-picker-file {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #697586;
  font-size: 34px;
}

.media-picker-title,
.media-picker-url {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-picker-title {
  font-size: 13px;
  font-weight: 600;
}

.media-picker-meta,
.media-picker-url {
  color: #697586;
  font-size: 12px;
}
</style>
