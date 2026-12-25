import { defineStore } from 'pinia'
import request, { TOKEN_KEY } from '@/shared/api/request'

const USER_KEY = 'cloud-shadow-admin-user'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '',
    user: JSON.parse(localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY) || 'null'),
    bootstrapped: false
  }),
  getters: {
    isLoggedIn: state => Boolean(state.token),
    isAdmin: state => state.user?.role === 'admin'
  },
  actions: {
    async login(payload) {
      const result = await request.post('/auth/login', payload)
      if (result.user?.role !== 'admin') {
        this.clear()
        throw new Error('当前账号不是管理员')
      }
      this.token = result.accessToken
      this.user = result.user
      localStorage.setItem(TOKEN_KEY, result.accessToken)
      localStorage.setItem(USER_KEY, JSON.stringify(result.user))
      return result.user
    },
    async fetchMe() {
      if (!this.token) {
        this.bootstrapped = true
        return null
      }
      try {
        const user = await request.get('/admin/me')
        this.user = user
        localStorage.setItem(USER_KEY, JSON.stringify(user))
        return user
      } catch (error) {
        this.clear()
        throw error
      } finally {
        this.bootstrapped = true
      }
    },
    clear() {
      this.token = ''
      this.user = null
      this.bootstrapped = true
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      sessionStorage.removeItem(TOKEN_KEY)
      sessionStorage.removeItem(USER_KEY)
    }
  }
})
