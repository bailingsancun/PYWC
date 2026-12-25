<template>
  <main class="experience-page gallery-page">
    <section class="experience-stage gallery-stage" aria-label="光影千年数字展馆 V2">
      <div ref="worldElement" class="experience-stage__world gallery-stage__world"></div>

      <GalleryHud
        v-if="!isLoading"
        :focused-exhibit="focusedExhibit"
        :selected-exhibit="selectedExhibit"
        :current-zone="currentZone"
        :touch-controls="touchControlsEnabled"
        :screen-video-status="screenVideoStatus"
      />
      <ExhibitPanel :exhibit="selectedExhibit" @close="closeExhibit" />
      <GalleryTouchControls
        :enabled="touchControlsEnabled && !isLoading && !isLeaving"
        :can-interact="!!focusedExhibit && !selectedExhibit"
        :paused="!!selectedExhibit"
        @move="handleTouchMove"
        @look="handleTouchLook"
        @interact="handleTouchInteract"
        @reset="handleTouchReset"
      />
      <button
        v-if="!isLoading"
        type="button"
        class="gallery-audio-toggle"
        :class="{ active: audioState === 'playing' }"
        @pointerdown.stop.prevent="toggleGalleryAudio"
        @keydown.enter.stop.prevent="toggleGalleryAudio"
        @keydown.space.stop.prevent="toggleGalleryAudio"
      >
        <span>{{ audioLabel }}</span>
      </button>

      <LoadingLayer
        v-if="isLoading || isLeaving"
        :progress="loadingProgress"
        :phase="loadingPhase"
        :reveal-progress="revealProgress"
        :leaving="isLeaving"
      />
    </section>
  </main>
</template>

<script setup>
import { storeToRefs } from 'pinia'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ExhibitPanel from '../../components/gallery/ExhibitPanel.vue'
import GalleryHud from '../../components/gallery/GalleryHud.vue'
import GalleryTouchControls from '../../components/gallery/GalleryTouchControls.vue'
import LoadingLayer from '../../components/LoadingLayer.vue'
import { useBootSequence } from '../../composables/useBootSequence'
import { experienceSections } from '../../config/experienceSections'
import { createGalleryWorld } from '../../scenes/gallery/createGalleryWorld'
import { useGalleryStore } from '../../stores/gallery.store'
import { getGalleryVideoUrl } from './api/gallery.api'
import { listGalleryZones } from './api/galleryContent.api'
import { useGalleryAudio } from './composables/useGalleryAudio'
import { shouldEnableGalleryTouchControls } from './interaction/galleryInteractionState'

const worldElement = ref(null)
const gallery = ref(null)
const screenVideoStatus = ref({ status: 'loading', url: '', hasVideo: false })
const touchControlsEnabled = ref(false)
const galleryStore = useGalleryStore()
const { currentZone, focusedExhibit, selectedExhibit } = storeToRefs(galleryStore)
let coarsePointerQuery = null
let unmounted = false

const {
  loadingProgress,
  revealProgress,
  isLoading,
  isLeaving,
  loadingPhase,
  setProgress: setLoadingProgress,
  markReady: markGalleryReady,
  complete: completeGalleryLoading
} = useBootSequence({
  waitForReady: true,
  waitingProgress: 90,
  duration: 650,
  settleDelay: 50,
  morphDuration: 250,
  openingDuration: 400
})
const {
  audioLabel,
  audioEnabled,
  audioState,
  setupGalleryAudio,
  bindAudioUnlockListeners,
  cleanupGalleryAudio,
  toggleGalleryAudio
} = useGalleryAudio()

function closeExhibit() {
  gallery.value?.clearInteractionState()
  galleryStore.clearInteractionState()
  gallery.value?.setPaused(false)
}

function updateTouchControlsMode() {
  touchControlsEnabled.value = shouldEnableGalleryTouchControls({
    width: window.innerWidth,
    coarsePointer: coarsePointerQuery?.matches
  })
  if (!touchControlsEnabled.value) gallery.value?.resetInput()
}

function handleTouchMove(input) {
  gallery.value?.setMoveInput(input)
}

function handleTouchLook({ deltaX, deltaY }) {
  gallery.value?.lookBy(deltaX, deltaY)
}

function handleTouchInteract() {
  gallery.value?.interact()
}

function handleTouchReset() {
  gallery.value?.resetInput()
}

function handleKeyDown(event) {
  if (event.code === 'Escape' && selectedExhibit.value) {
    event.preventDefault()
    event.stopPropagation()
    closeExhibit()
  }
}

onMounted(() => {
  unmounted = false
  window.scrollTo(0, 0)
  galleryStore.clearInteractionState()
  coarsePointerQuery = window.matchMedia?.('(pointer: coarse)') || null
  coarsePointerQuery?.addEventListener?.('change', updateTouchControlsMode)
  window.addEventListener('resize', updateTouchControlsMode)
  updateTouchControlsMode()
  setupGalleryAudio()
  gallery.value = createGalleryWorld(worldElement.value, {
    sections: experienceSections,
    videoUrl: getGalleryVideoUrl(),
    onScreenVideoStatus: (status) => {
      screenVideoStatus.value = status
    },
    onFocusExhibit: (section) => {
      galleryStore.setFocusedExhibit(section)
    },
    onZoneChange: (zone) => {
      galleryStore.setCurrentZone(zone)
    },
    onSelectExhibit: (section) => {
      if (section?.id) {
        galleryStore.selectExhibit(section)
        gallery.value?.setPaused(true)
      }
    },
    onAutoCloseExhibit: () => {
      galleryStore.clearSelectedExhibit()
      gallery.value?.setPaused(false)
    },
    onAssetProgress: ({ required, ratio, status }) => {
      if (!required || status === 'error') return
      setLoadingProgress(6 + ratio * 84)
    },
    onShellReady: () => {
      markGalleryReady()
    },
    onAssetError: () => {
      // Reveal the fallback field so a missing required GLB never traps the UI.
      completeGalleryLoading()
    }
  })
  listGalleryZones().then((zones) => {
    if (!unmounted) galleryStore.setZones(zones)
  })
  document.addEventListener('keydown', handleKeyDown, true)
})

onBeforeUnmount(() => {
  unmounted = true
  document.removeEventListener('keydown', handleKeyDown, true)
  coarsePointerQuery?.removeEventListener?.('change', updateTouchControlsMode)
  window.removeEventListener('resize', updateTouchControlsMode)
  cleanupGalleryAudio()
  gallery.value?.destroy()
  gallery.value = null
  galleryStore.clearInteractionState()
})

watch(isLoading, (value) => {
  if (!value) {
    window.scrollTo(0, 0)
    audioState.value = audioEnabled.value ? 'ready' : 'off'
    bindAudioUnlockListeners()
  }
})
</script>
