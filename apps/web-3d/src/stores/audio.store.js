import { defineStore } from 'pinia'

const DEFAULT_GALLERY_AUDIO_VOLUME = 0.88

const readConfiguredVolume = () => {
  const configured = Number(import.meta.env.VITE_GALLERY_AUDIO_VOLUME)
  if (Number.isFinite(configured)) {
    return Math.min(Math.max(configured, 0), 1)
  }
  return DEFAULT_GALLERY_AUDIO_VOLUME
}

export const useAudioStore = defineStore('audio', {
  state: () => ({
    audioEnabled: true,
    audioState: 'idle',
    volume: readConfiguredVolume()
  }),
  getters: {
    audioLabel(state) {
      if (!state.audioEnabled) return 'SOUND OFF'
      if (state.audioState === 'playing') return 'SOUND ON'
      if (state.audioState === 'error') return 'SOUND ERROR'
      return 'SOUND READY'
    }
  },
  actions: {
    setEnabled(value) {
      this.audioEnabled = Boolean(value)
    },
    setState(value) {
      this.audioState = value
    }
  }
})
