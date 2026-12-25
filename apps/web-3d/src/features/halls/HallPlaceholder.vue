<template>
  <div class="hall-placeholder">
    <span>{{ hall.id }}</span>
    <p>{{ hall.status }}</p>
    <h1>{{ hall.title }}</h1>
    <small>{{ hall.description }}</small>
    <RouterLink class="hall-placeholder__back" to="/gallery">返回主展馆</RouterLink>
  </div>
</template>

<script setup>
defineProps({
  hall: {
    type: Object,
    required: true
  }
})
</script>
