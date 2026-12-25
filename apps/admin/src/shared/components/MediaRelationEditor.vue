<template>
  <div class="relation-editor">
    <div class="relation-editor-head">
      <div>
        <div class="relation-title">{{ title }}</div>
        <div class="relation-subtitle">添加媒体、设置用途、说明和排序</div>
      </div>
      <el-button :icon="Plus" type="primary" @click="pickerVisible = true">添加媒体</el-button>
    </div>

    <div v-if="rows.length" class="relation-list">
      <div v-for="(item, index) in rows" :key="relationKey(item, index)" class="relation-row">
        <img v-if="item.mediaType === 'image' || item.url" class="relation-thumb" :src="resolveAssetUrl(item.fullUrl || item.url)" alt="" />
        <el-icon v-else class="relation-file"><Document /></el-icon>

        <div class="relation-main">
          <div class="relation-media-title">{{ item.title || item.url || `媒体 ${item.mediaId}` }}</div>
          <div class="relation-media-meta">ID {{ item.mediaId }} · {{ item.mediaType || 'image' }}</div>
          <div class="relation-media-url">{{ item.url || '-' }}</div>
        </div>

        <el-select :model-value="item.usageType" style="width: 118px" @update:model-value="value => patch(index, 'usageType', value)">
          <el-option v-for="option in normalizedUsageOptions" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>

        <el-input
          :model-value="item.caption"
          placeholder="说明"
          style="width: 160px"
          @update:model-value="value => patch(index, 'caption', value)"
        />

        <el-input-number
          :model-value="Number(item.sortOrder ?? index)"
          :min="0"
          controls-position="right"
          style="width: 104px"
          @update:model-value="value => patch(index, 'sortOrder', value)"
        />

        <div class="relation-actions">
          <el-button :icon="ArrowUp" circle :disabled="index === 0" @click="move(index, -1)" />
          <el-button :icon="ArrowDown" circle :disabled="index === rows.length - 1" @click="move(index, 1)" />
          <el-button :icon="Delete" circle type="danger" @click="remove(index)" />
        </div>
      </div>
    </div>

    <el-empty v-else description="还没有关联媒体" />

    <MediaPicker v-model="pickerVisible" title="添加关联媒体" media-type="image" @select="addMedia" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ArrowDown, ArrowUp, Delete, Document, Plus } from '@element-plus/icons-vue'
import { resolveAssetUrl } from '@/shared/api/request'
import MediaPicker from '@/shared/components/MediaPicker.vue'

const props = defineProps({
  modelValue: {
    type: Array,
    default: () => []
  },
  title: {
    type: String,
    default: '媒体图库'
  },
  usageOptions: {
    type: Array,
    default: () => [
      { label: '封面', value: 'cover' },
      { label: '图库', value: 'gallery' },
      { label: '正文', value: 'inline' },
      { label: '附件', value: 'attachment' },
      { label: '视频', value: 'video' },
      { label: '音频', value: 'audio' },
      { label: '其他', value: 'other' }
    ]
  }
})

const emit = defineEmits(['update:modelValue'])
const pickerVisible = ref(false)

const rows = computed(() => props.modelValue || [])
const normalizedUsageOptions = computed(() => props.usageOptions)

const sync = next => {
  emit('update:modelValue', next.map((item, index) => ({
    ...item,
    sortOrder: item.sortOrder ?? index
  })))
}

const addMedia = media => {
  const next = [...rows.value]
  next.push({
    mediaId: media.id,
    mediaType: media.mediaType,
    title: media.title,
    url: media.url,
    fullUrl: media.fullUrl,
    usageType: next.length === 0 ? 'cover' : 'gallery',
    caption: media.title || '',
    sortOrder: next.length
  })
  sync(next)
}

const patch = (index, key, value) => {
  const next = rows.value.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item)
  sync(next)
}

const remove = index => {
  sync(rows.value.filter((_, itemIndex) => itemIndex !== index))
}

const move = (index, direction) => {
  const next = [...rows.value]
  const target = index + direction
  const item = next.splice(index, 1)[0]
  next.splice(target, 0, item)
  sync(next.map((row, rowIndex) => ({ ...row, sortOrder: rowIndex })))
}

const relationKey = (item, index) => `${item.mediaId}-${item.usageType}-${index}`
</script>

<style scoped>
.relation-editor {
  grid-column: 1 / -1;
  padding: 12px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fbfcfe;
}

.relation-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.relation-title {
  font-size: 14px;
  font-weight: 700;
}

.relation-subtitle {
  margin-top: 2px;
  color: #697586;
  font-size: 12px;
}

.relation-list {
  display: grid;
  gap: 10px;
}

.relation-row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) 118px 160px 104px auto;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fff;
}

.relation-thumb,
.relation-file {
  width: 72px;
  height: 54px;
  border-radius: 6px;
  border: 1px solid #e3e8f0;
  background: #f7f8fa;
  object-fit: cover;
}

.relation-file {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #697586;
  font-size: 24px;
}

.relation-main {
  min-width: 0;
}

.relation-media-title,
.relation-media-url {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.relation-media-title {
  font-size: 13px;
  font-weight: 600;
}

.relation-media-meta,
.relation-media-url {
  color: #697586;
  font-size: 12px;
}

.relation-actions {
  display: flex;
  gap: 6px;
}

@media (max-width: 1100px) {
  .relation-row {
    grid-template-columns: 72px minmax(0, 1fr);
  }

  .relation-row > .el-select,
  .relation-row > .el-input,
  .relation-row > .el-input-number,
  .relation-actions {
    grid-column: 2;
  }
}
</style>
