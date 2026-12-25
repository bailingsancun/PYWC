<template>
  <main class="hall-page">
    <section class="hall-stage" :aria-label="hall?.title || 'Cloud Shadow Hall'">
      <component v-if="hall" :is="hall.component" :hall="hall" />
    </section>
  </main>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHallStore } from '../../stores/hall.store'
import { getHallById } from './hallRegistry'

const route = useRoute()
const router = useRouter()
const hallStore = useHallStore()
const hall = computed(() => getHallById(route.params.hallId))

watch(
  hall,
  (value) => {
    if (!value) {
      router.replace('/gallery')
      return
    }
    hallStore.setCurrentHall(value.id)
    hallStore.setContentStatus('idle')
  },
  { immediate: true }
)
</script>
