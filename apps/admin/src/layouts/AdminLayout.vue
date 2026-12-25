<template>
  <el-container class="admin-shell">
    <el-aside width="248px" class="admin-aside">
      <div class="brand">
        <div class="brand-mark">CS</div>
        <div>
          <strong>Cloud Shadow</strong>
          <span>Admin</span>
        </div>
      </div>

      <el-scrollbar class="nav-scroll">
        <template v-for="group in navGroups" :key="group.title">
          <div class="nav-group">{{ group.title }}</div>
          <el-menu :default-active="$route.path" router class="nav-menu">
            <el-menu-item v-for="item in group.items" :key="item.path" :index="item.path">
              <el-icon><component :is="item.icon" /></el-icon>
              <span>{{ item.label }}</span>
            </el-menu-item>
          </el-menu>
        </template>
      </el-scrollbar>
    </el-aside>

    <el-container>
      <el-header class="admin-header">
        <div class="header-title">{{ currentTitle }}</div>
        <div class="header-actions">
          <el-tag type="success" effect="plain">admin</el-tag>
          <span class="user-name">{{ auth.user?.username || '管理员' }}</span>
          <el-button :icon="SwitchButton" text @click="logout">退出</el-button>
        </div>
      </el-header>

      <el-main class="admin-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { SwitchButton } from '@element-plus/icons-vue'
import { navGroups } from '@/app/config/modules'
import { useAuthStore } from '@/shared/stores/auth.store'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const allItems = computed(() => navGroups.flatMap(group => group.items))
const currentTitle = computed(() => allItems.value.find(item => item.path === route.path)?.label || '后台管理')

const logout = () => {
  auth.clear()
  router.replace('/auth/login')
}
</script>

<style scoped>
.admin-shell {
  min-height: 100vh;
}

.admin-aside {
  position: sticky;
  top: 0;
  height: 100vh;
  border-right: 1px solid #dce3ee;
  background: #111827;
  color: #dbe3ef;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 72px;
  padding: 0 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.brand-mark {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 8px;
  background: #f2c36b;
  color: #111827;
  font-weight: 800;
}

.brand strong,
.brand span {
  display: block;
  letter-spacing: 0;
}

.brand strong {
  color: #fff;
  font-size: 15px;
}

.brand span {
  margin-top: 2px;
  color: #aebacc;
  font-size: 12px;
}

.nav-scroll {
  height: calc(100vh - 72px);
  padding: 14px 0 24px;
}

.nav-group {
  padding: 14px 20px 6px;
  color: #8793a5;
  font-size: 12px;
}

.nav-menu {
  border-right: 0;
  background: transparent;
}

:deep(.el-menu-item) {
  height: 42px;
  margin: 2px 10px;
  border-radius: 7px;
  color: #c8d2e1;
}

:deep(.el-menu-item.is-active) {
  background: #f2c36b;
  color: #111827;
}

:deep(.el-menu-item:hover) {
  background: rgba(255, 255, 255, 0.08);
}

:deep(.el-menu-item.is-active:hover) {
  background: #f2c36b;
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 64px;
  border-bottom: 1px solid #e3e8f0;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
}

.header-title {
  font-size: 16px;
  font-weight: 700;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-name {
  color: #364152;
  font-size: 14px;
}

.admin-main {
  min-height: calc(100vh - 64px);
  padding: 24px;
  background: #f5f7fb;
}

@media (max-width: 900px) {
  .admin-aside {
    display: none;
  }
}
</style>
