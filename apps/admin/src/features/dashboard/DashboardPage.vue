<template>
  <section>
    <h1 class="page-title">仪表盘</h1>
    <p class="page-subtitle">CloudShadow 数据概览</p>

    <div class="summary-grid" v-loading="loading">
      <article v-for="item in cards" :key="item.key" class="summary-card">
        <el-icon><component :is="item.icon" /></el-icon>
        <div>
          <span>{{ item.label }}</span>
          <strong>{{ summary[item.key] ?? 0 }}</strong>
        </div>
      </article>
    </div>

    <section class="data-panel recent-panel">
      <div class="panel-head">
        <h2>最近操作</h2>
        <el-button :icon="Refresh" text @click="load">刷新</el-button>
      </div>
      <el-table :data="summary.recentOperations || []" stripe>
        <el-table-column prop="createdAt" label="时间" width="180" />
        <el-table-column prop="adminUsername" label="管理员" width="120" />
        <el-table-column prop="action" label="动作" width="120" />
        <el-table-column prop="targetType" label="对象" width="160" />
        <el-table-column prop="targetId" label="对象 ID" width="110" />
        <el-table-column prop="ipAddress" label="IP" min-width="150" />
      </el-table>
    </section>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Collection, Files, Grid, Histogram, Location, Picture, Reading, Tickets, Refresh } from '@element-plus/icons-vue'
import request from '@/shared/api/request'

const loading = ref(false)
const summary = ref({})

const cardDefs = [
  ['mediaCount', '媒体资源', Picture],
  ['quizCount', '题库', Tickets],
  ['dailyCount', '每日一赏', Collection],
  ['interactiveCount', '互动素材', Grid],
  ['historyCount', '历史节点', Reading],
  ['craftCount', '工艺步骤', Histogram],
  ['schoolCount', '影系', Files],
  ['regionCount', '地域', Location]
]

const cards = computed(() => cardDefs.map(([key, label, icon]) => ({ key, label, icon })))

const load = async () => {
  loading.value = true
  try {
    summary.value = await request.get('/admin/dashboard/summary')
  } catch (error) {
    ElMessage.error(error.message || '仪表盘加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin: 20px 0;
}

.summary-card {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 98px;
  padding: 18px;
  border: 1px solid #e3e8f0;
  border-radius: 8px;
  background: #fff;
}

.summary-card .el-icon {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  background: #eef3ff;
  color: #315aaf;
  font-size: 22px;
}

.summary-card span,
.summary-card strong {
  display: block;
}

.summary-card span {
  color: #697586;
  font-size: 13px;
}

.summary-card strong {
  margin-top: 8px;
  font-size: 28px;
  letter-spacing: 0;
}

.recent-panel {
  margin-top: 18px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  border-bottom: 1px solid #e3e8f0;
}

.panel-head h2 {
  margin: 0;
  font-size: 16px;
}

@media (max-width: 1200px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
