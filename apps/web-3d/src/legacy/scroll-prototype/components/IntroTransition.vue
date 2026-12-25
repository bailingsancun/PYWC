<template>
  <div v-if="visible" class="intro-transition" :class="{ active }" aria-hidden="true">
    <div class="intro-transition__rings">
      <span v-for="index in 7" :key="index"></span>
    </div>
  </div>
</template>

<script setup>
defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  active: {
    type: Boolean,
    default: false
  }
})
</script>
