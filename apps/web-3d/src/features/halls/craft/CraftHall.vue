<template>
  <CraftImmersiveHall
    :hall="hall"
    :steps="steps"
    :materials="materials"
    :loading="loading"
    :error="error"
    @back="backToGallery"
  />
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CraftImmersiveHall from './components/CraftImmersiveHall.vue'
import { craftSteps, listCraftHallMaterials, listCraftProcessSteps } from './api/craftHall.api'

defineProps({
  hall: {
    type: Object,
    required: true
  }
})

const router = useRouter()
const steps = ref(craftSteps)
const materials = ref({
  all: [],
  byStep: Object.fromEntries(craftSteps.map((step) => [step.id, []])),
  hasBackendMaterials: false,
  matchedCount: 0
})
const loading = ref(false)
const error = ref('')

function backToGallery() {
  router.push('/gallery')
}

async function loadMaterials() {
  loading.value = true
  error.value = ''
  try {
    const nextSteps = await listCraftProcessSteps()
    steps.value = nextSteps?.length ? nextSteps : craftSteps
    materials.value = await listCraftHallMaterials({ steps: steps.value })
  } catch (err) {
    console.warn('[CloudShadow] Craft hall material load failed.', err)
    error.value = '工艺数据暂不可用，当前使用程序化工坊占位。'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
  loadMaterials()
})
</script>
