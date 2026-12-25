<template>
  <header class="gallery-hud">
    <div>
      <p>Cloud Shadow / Main Gallery V1</p>
      <strong>Cloud Shadow Court</strong>
    </div>
    <div class="gallery-hud__status">
      <template v-if="touchControls">
        <span>摇杆移动</span>
        <span>滑动视角</span>
        <span>点击查看</span>
      </template>
      <template v-else>
        <span>WASD MOVE</span>
        <span>DRAG LOOK</span>
        <span>E INSPECT</span>
        <span>ESC CLOSE</span>
      </template>
      <span :class="videoStatusClass">{{ videoStatusLabel }}</span>
    </div>
  </header>

  <div class="gallery-reticle" :class="{ active: !!focusedExhibit }" aria-hidden="true">
    <i></i>
  </div>

  <aside
    class="gallery-focus"
    :class="{
      active: hudSubject.type === 'focused-exhibit' || hudSubject.type === 'selected-exhibit',
      'is-zone': hudSubject.type === 'zone'
    }"
  >
    <template v-if="hudSubject.value">
      <span>{{ hudSubject.value.index || (hudSubject.type === 'zone' ? 'ZONE' : 'EXHIBIT') }}</span>
      <strong>{{ hudSubject.value.title }}</strong>
      <p>{{ focusHint }}</p>
    </template>
    <template v-else>
      <span>ENTRY</span>
      <strong>Enter Cloud Court</strong>
      <p>Move through the paper-lit court and inspect content carriers as each zone wakes up.</p>
    </template>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { resolveGalleryHudSubject } from '../../features/gallery/interaction/galleryInteractionState'

const props = defineProps({
  focusedExhibit: {
    type: Object,
    default: null
  },
  selectedExhibit: {
    type: Object,
    default: null
  },
  currentZone: {
    type: Object,
    default: null
  },
  touchControls: {
    type: Boolean,
    default: false
  },
  screenVideoStatus: {
    type: Object,
    default: () => ({ status: 'loading' })
  }
})

const hudSubject = computed(() => resolveGalleryHudSubject({
  selectedExhibit: props.selectedExhibit,
  focusedExhibit: props.focusedExhibit,
  currentZone: props.currentZone
}))

const focusHint = computed(() => {
  const subject = hudSubject.value
  if (subject.type === 'zone') return subject.value?.summary || '继续探索本展区并对准展品查看详情。'
  if (subject.type === 'selected-exhibit') return subject.value?.summary || '正在查看展品详情。'
  if (props.touchControls) return '点击“查看”打开当前展品。'
  return (
    subject.value?.displayStatus?.hudClosed ||
    subject.value?.hint ||
    'Press E to inspect this exhibit.'
  )
})

const videoStatusLabel = computed(() => {
  const status = props.screenVideoStatus?.status
  if (status === 'ready') return 'MEDIA READY'
  if (status === 'error') return 'CONTENT FALLBACK'
  if (status === 'disabled') return 'V1 MODEL'
  if (status === 'disposed') return 'MEDIA RELEASED'
  return 'CONTENT SYNC'
})

const videoStatusClass = computed(() => ({
  'is-warning': props.screenVideoStatus?.status === 'error',
  'is-ready': ['ready', 'disabled'].includes(props.screenVideoStatus?.status)
}))
</script>
