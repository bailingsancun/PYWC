import { defineStore } from 'pinia'

export const useHallStore = defineStore('hall', {
  state: () => ({
    currentHallId: '',
    contentStatus: 'idle',
    contentError: ''
  }),
  actions: {
    setCurrentHall(hallId) {
      this.currentHallId = hallId || ''
    },
    setContentStatus(status, error = '') {
      this.contentStatus = status
      this.contentError = error?.message || String(error || '')
    }
  }
})
