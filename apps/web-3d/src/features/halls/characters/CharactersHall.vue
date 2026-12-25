<template>
  <CharacterImmersiveHall
    :hall="hall"
    :categories="categories"
    :materials="materials"
    :loading="loading"
    :error="error"
    @back="backToGallery"
  />
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CharacterImmersiveHall from './components/CharacterImmersiveHall.vue'
import { listCharactersHallContent } from './api/charactersHall.api'

defineProps({
  hall: {
    type: Object,
    required: true
  }
})

const router = useRouter()
const categories = ref([])
const materials = ref([])
const loading = ref(false)
const error = ref('')

function backToGallery() {
  router.push('/gallery')
}

async function loadContent() {
  loading.value = true
  error.value = ''
  try {
    const content = await listCharactersHallContent()
    categories.value = content.categories
    materials.value = content.materials

    if (content.categoryError) {
      error.value = '角色图鉴分类暂时无法加载，当前显示占位灯箱。'
    } else if (!content.categories.length) {
      error.value = '角色图鉴分类暂无数据，当前显示占位灯箱。'
    }

    if (content.materialError) {
      console.info('[CloudShadow] Character material wall fallback to empty set.', content.materialError)
    }
  } catch (err) {
    console.warn('[CloudShadow] Character hall content load failed.', err)
    categories.value = []
    materials.value = []
    error.value = '角色图鉴数据暂不可用，当前显示占位展厅。'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
  loadContent()
})
</script>
