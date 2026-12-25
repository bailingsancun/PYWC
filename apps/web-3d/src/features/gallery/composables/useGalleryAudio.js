import { storeToRefs } from 'pinia'
import { useAudioStore } from '../../../stores/audio.store'

export function useGalleryAudio() {
  const audioStore = useAudioStore()
  const { audioEnabled, audioState, audioLabel } = storeToRefs(audioStore)
  let galleryAudio = null
  let audioUnlockBound = false

  function setupGalleryAudio() {
    const audioUrl = getGalleryAudioUrl()
    if (!audioUrl) {
      audioStore.setEnabled(false)
      audioStore.setState('off')
      return
    }

    galleryAudio = new Audio(audioUrl)
    galleryAudio.loop = true
    galleryAudio.preload = 'auto'
    galleryAudio.volume = audioStore.volume
    galleryAudio.addEventListener('playing', () => {
      audioStore.setState('playing')
    })
    galleryAudio.addEventListener('pause', () => {
      if (audioEnabled.value && audioState.value !== 'error') {
        audioStore.setState('ready')
      }
    })
    galleryAudio.addEventListener('error', () => {
      audioStore.setState('error')
    })
  }

  function bindAudioUnlockListeners() {
    if (audioUnlockBound || !galleryAudio || !audioEnabled.value) return
    audioUnlockBound = true
    window.addEventListener('pointerdown', unlockGalleryAudio, { once: true, passive: true })
    window.addEventListener('keydown', unlockGalleryAudio, { once: true })
  }

  function removeAudioUnlockListeners() {
    if (!audioUnlockBound) return
    window.removeEventListener('pointerdown', unlockGalleryAudio)
    window.removeEventListener('keydown', unlockGalleryAudio)
    audioUnlockBound = false
  }

  function unlockGalleryAudio() {
    audioUnlockBound = false
    playGalleryAudio()
  }

  function playGalleryAudio() {
    if (!galleryAudio || !audioEnabled.value) return
    const playTask = galleryAudio.play()
    if (playTask?.catch) {
      playTask
        .then(() => {
          if (audioEnabled.value) {
            audioStore.setState('playing')
          }
        })
        .catch(() => {
          if (audioEnabled.value && audioState.value !== 'error') {
            audioStore.setState('ready')
            bindAudioUnlockListeners()
          }
        })
      return
    }
    audioStore.setState('playing')
  }

  function toggleGalleryAudio() {
    if (!galleryAudio || audioState.value === 'error') return
    if (audioState.value === 'playing') {
      audioStore.setEnabled(false)
      removeAudioUnlockListeners()
      galleryAudio.pause()
      audioStore.setState('off')
      return
    }

    audioStore.setEnabled(true)
    playGalleryAudio()
  }

  function cleanupGalleryAudio() {
    removeAudioUnlockListeners()
    if (galleryAudio) {
      galleryAudio.pause()
      galleryAudio.src = ''
      galleryAudio = null
    }
  }

  return {
    audioEnabled,
    audioState,
    audioLabel,
    setupGalleryAudio,
    bindAudioUnlockListeners,
    cleanupGalleryAudio,
    toggleGalleryAudio
  }
}

function getGalleryAudioUrl() {
  const configured = import.meta.env.VITE_GALLERY_AUDIO_URL
  if (configured === 'off') return undefined
  if (configured) return configured
  return '/audio/gallery-main-ambient-v1.wav'
}
