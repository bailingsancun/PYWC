<template>
  <div ref="mobiusElement" class="loading-mobius" aria-hidden="true"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createLoadingMobius } from '../scenes/createLoadingMobius'

const props = defineProps({
  progress: {
    type: Number,
    required: true
  },
  revealProgress: {
    type: Number,
    default: 0
  }
})

const mobiusElement = ref(null)
let mobius = null

onMounted(() => {
  mobius = createLoadingMobius(mobiusElement.value)
  mobius.setProgress(props.progress)
  mobius.setRevealProgress(props.revealProgress)
})

watch(
  () => props.progress,
  (value) => mobius?.setProgress(value)
)

watch(
  () => props.revealProgress,
  (value) => mobius?.setRevealProgress(value)
)

onBeforeUnmount(() => {
  mobius?.destroy()
})
</script>
