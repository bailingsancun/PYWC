import { createRouter, createWebHistory } from 'vue-router'
import { moduleRoutes } from '@/app/config/modules'
import { useAuthStore } from '@/shared/stores/auth.store'
import AdminLayout from '@/layouts/AdminLayout.vue'
import AuthLayout from '@/layouts/AuthLayout.vue'
import LoginPage from '@/features/auth/LoginPage.vue'
import DashboardPage from '@/features/dashboard/DashboardPage.vue'
import GalleryCurationPage from '@/features/gallery-curation/GalleryCurationPage.vue'
import MediaPage from '@/features/media/MediaPage.vue'
import CrudPageHost from '@/features/crud/CrudPageHost.vue'
import OperationLogsPage from '@/features/operation-logs/OperationLogsPage.vue'

const routes = [
  {
    path: '/auth',
    component: AuthLayout,
    children: [
      { path: 'login', name: 'Login', component: LoginPage }
    ]
  },
  {
    path: '/',
    component: AdminLayout,
    meta: { requiresAdmin: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', name: 'Dashboard', component: DashboardPage },
      { path: 'media', name: 'Media', component: MediaPage },
      { path: 'gallery-curation', name: 'GalleryCuration', component: GalleryCurationPage },
      ...moduleRoutes.map(route => ({
        path: route.path.replace(/^\//, ''),
        name: route.key,
        component: CrudPageHost,
        props: { configKey: route.key }
      })),
      { path: 'operation-logs', name: 'OperationLogs', component: OperationLogsPage }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(async to => {
  const auth = useAuthStore()

  if (to.meta.requiresAdmin) {
    if (!auth.token) {
      return { name: 'Login', query: { redirect: to.fullPath } }
    }
    if (!auth.bootstrapped) {
      try {
        await auth.fetchMe()
      } catch {
        return { name: 'Login', query: { redirect: to.fullPath } }
      }
    }
    if (!auth.isAdmin) {
      auth.clear()
      return { name: 'Login' }
    }
  }

  if (to.name === 'Login' && auth.token && auth.isAdmin) {
    return { path: '/dashboard' }
  }

  return true
})

export default router
