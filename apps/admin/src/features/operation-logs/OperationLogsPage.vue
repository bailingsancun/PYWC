<template>
  <section>
    <h1 class="page-title">操作日志</h1>
    <p class="page-subtitle">/admin/operation-logs</p>

    <div class="toolbar">
      <div class="toolbar-left">
        <el-input v-model="query.keyword" :prefix-icon="Search" clearable placeholder="关键词" style="width: 240px" @keyup.enter="load" />
        <el-input v-model="query.targetType" clearable placeholder="对象类型" style="width: 160px" @keyup.enter="load" />
        <el-button :icon="Search" type="primary" @click="load">查询</el-button>
        <el-button :icon="Refresh" @click="reset">重置</el-button>
      </div>
    </div>

    <div class="data-panel">
      <el-table v-loading="loading" :data="items" stripe>
        <el-table-column prop="id" label="ID" width="90" />
        <el-table-column prop="createdAt" label="时间" width="180" />
        <el-table-column prop="adminUsername" label="管理员" width="130" />
        <el-table-column prop="action" label="动作" width="120" />
        <el-table-column prop="targetType" label="对象" width="160" />
        <el-table-column prop="targetId" label="对象 ID" width="110" />
        <el-table-column prop="ipAddress" label="IP" width="150" />
        <el-table-column prop="detailJson" label="详情" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">
            <el-button text type="primary" @click="openDetail(row)">查看详情</el-button>
            <span class="log-detail-inline">{{ shortDetail(row.detailJson) }}</span>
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

    <el-drawer v-model="detailVisible" title="操作详情" size="560px">
      <div v-if="activeLog" class="log-detail">
        <div class="log-meta-grid">
          <span>时间</span><strong>{{ activeLog.createdAt || '-' }}</strong>
          <span>管理员</span><strong>{{ activeLog.adminUsername || '-' }}</strong>
          <span>动作</span><strong>{{ activeLog.action || '-' }}</strong>
          <span>对象</span><strong>{{ activeLog.targetType || '-' }}</strong>
          <span>对象 ID</span><strong>{{ activeLog.targetId || '-' }}</strong>
          <span>IP</span><strong>{{ activeLog.ipAddress || '-' }}</strong>
        </div>
        <pre class="log-json">{{ prettyDetail(activeLog.detailJson) }}</pre>
      </div>
    </el-drawer>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import request from '@/shared/api/request'

const loading = ref(false)
const detailVisible = ref(false)
const activeLog = ref(null)
const items = ref([])
const total = ref(0)
const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  targetType: ''
})

const load = async () => {
  loading.value = true
  try {
    const result = await request.get('/admin/operation-logs', query)
    items.value = result.items || []
    total.value = result.total || 0
  } catch (error) {
    ElMessage.error(error.message || '日志加载失败')
  } finally {
    loading.value = false
  }
}

const reset = () => {
  Object.assign(query, { page: 1, keyword: '', targetType: '' })
  load()
}

const prettyDetail = value => {
  if (!value) return '无详情'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

const shortDetail = value => {
  const text = prettyDetail(value).replace(/\s+/g, ' ')
  return text.length > 80 ? `${text.slice(0, 80)}...` : text
}

const openDetail = row => {
  activeLog.value = row
  detailVisible.value = true
}

onMounted(load)
</script>

<style scoped>
.pagination-row {
  display: flex;
  justify-content: flex-end;
  padding: 16px;
}

.log-detail-inline {
  margin-left: 8px;
  color: #697586;
  font-size: 12px;
}

.log-detail {
  display: grid;
  gap: 16px;
}

.log-meta-grid {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 10px 12px;
  padding: 14px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fbfcfe;
}

.log-meta-grid span {
  color: #697586;
}

.log-json {
  overflow: auto;
  max-height: 56vh;
  margin: 0;
  padding: 14px;
  border-radius: 8px;
  background: #111827;
  color: #e5e7eb;
  font-size: 12px;
  line-height: 1.6;
}
</style>
