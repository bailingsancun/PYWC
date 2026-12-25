<template>
  <aside class="entry-menu" aria-label="入口菜单">
    <p>Entry Menu</p>
    <button
      v-for="section in sections"
      :key="section.id"
      type="button"
      :class="{ active: section.id === activeId }"
      @click="$emit('select', section.id)"
    >
      <span>{{ section.index }}</span>
      <strong>{{ section.shortTitle }}</strong>
      <small>{{ section.englishTitle }}</small>
    </button>
  </aside>
</template>

<script setup>
defineProps({
  sections: {
    type: Array,
    required: true
  },
  activeId: {
    type: String,
    required: true
  }
})

defineEmits(['select'])
</script>
