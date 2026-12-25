<template>
  <section class="region-profile-panel">
    <div class="region-profile-panel__copy">
      <button type="button" class="region-profile-panel__back" @click="$emit('back')">
        返回地图
      </button>

      <p class="region-profile-panel__eyebrow">{{ region?.schoolName || '地域流派' }}</p>
      <h1>{{ region?.provinceName || '地域档案' }}</h1>
      <p class="region-profile-panel__summary">{{ region?.summary || region?.detailContent || '暂无地域档案。' }}</p>

      <dl>
        <div>
          <dt>流行地区</dt>
          <dd>{{ region?.region || '暂无信息' }}</dd>
        </div>
        <div>
          <dt>造型</dt>
          <dd>{{ region?.shapeFeatures || '暂无信息' }}</dd>
        </div>
        <div>
          <dt>色彩</dt>
          <dd>{{ region?.colorFeatures || '暂无信息' }}</dd>
        </div>
        <div>
          <dt>唱腔</dt>
          <dd>{{ region?.singingFeatures || '暂无信息' }}</dd>
        </div>
        <div>
          <dt>代表剧目</dt>
          <dd>{{ region?.representativePlays || '暂无信息' }}</dd>
        </div>
      </dl>
    </div>

    <div class="region-profile-panel__gallery">
      <figure v-for="image in images" :key="image.id || image.fullUrl">
        <img :src="image.fullUrl" :alt="image.title || region?.provinceName || '地域皮影素材'" />
        <figcaption>{{ image.title || image.caption || region?.schoolName }}</figcaption>
      </figure>
      <div v-if="!images.length" class="region-profile-panel__empty">暂无图片素材</div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  region: {
    type: Object,
    default: null
  }
})

defineEmits(['back'])

const images = computed(() => (Array.isArray(props.region?.images) ? props.region.images : []).slice(0, 6))
</script>

<style scoped>
.region-profile-panel {
  width: min(1180px, 92vw);
  min-height: min(760px, 78vh);
  padding: clamp(22px, 4vw, 46px);
  display: grid;
  grid-template-columns: minmax(280px, 0.9fr) minmax(0, 1.1fr);
  gap: clamp(22px, 4vw, 48px);
  border: 1px solid rgba(244, 199, 111, 0.24);
  background:
    linear-gradient(135deg, rgba(12, 11, 9, 0.82), rgba(43, 24, 11, 0.76)),
    radial-gradient(circle at 70% 30%, rgba(244, 199, 111, 0.16), transparent 38%);
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.44), inset 0 0 80px rgba(246, 238, 224, 0.05);
  backdrop-filter: blur(18px);
  color: rgba(246, 238, 224, 0.88);
}

.region-profile-panel__back {
  width: fit-content;
  min-height: 38px;
  padding: 0 16px;
  color: rgba(244, 199, 111, 0.9);
  border: 1px solid rgba(244, 199, 111, 0.28);
  background: rgba(0, 0, 0, 0.22);
  cursor: pointer;
}

.region-profile-panel__eyebrow {
  margin-top: 36px;
  color: rgba(244, 199, 111, 0.82);
  font: 700 13px/1.2 "Cascadia Mono", Consolas, monospace;
}

.region-profile-panel h1 {
  margin: 12px 0 18px;
  color: #fff7e8;
  font-size: clamp(34px, 5vw, 68px);
  line-height: 1.04;
  letter-spacing: 0;
}

.region-profile-panel__summary {
  max-width: 540px;
  color: rgba(246, 238, 224, 0.72);
  font-size: 16px;
  line-height: 1.9;
}

.region-profile-panel dl {
  margin-top: 30px;
  display: grid;
  gap: 14px;
}

.region-profile-panel dl div {
  padding-bottom: 14px;
  border-bottom: 1px solid rgba(246, 238, 224, 0.09);
}

.region-profile-panel dt {
  margin-bottom: 6px;
  color: rgba(244, 199, 111, 0.82);
  font-weight: 800;
}

.region-profile-panel dd {
  margin: 0;
  color: rgba(246, 238, 224, 0.76);
  line-height: 1.7;
}

.region-profile-panel__gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  align-content: center;
}

.region-profile-panel figure {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  border: 1px solid rgba(244, 199, 111, 0.16);
  background: rgba(0, 0, 0, 0.28);
}

.region-profile-panel img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
}

.region-profile-panel figcaption {
  min-height: 38px;
  padding: 10px 12px;
  color: rgba(246, 238, 224, 0.72);
  font-size: 13px;
}

.region-profile-panel__empty {
  min-height: 320px;
  grid-column: 1 / -1;
  display: grid;
  place-items: center;
  color: rgba(246, 238, 224, 0.5);
  border: 1px dashed rgba(246, 238, 224, 0.16);
}

@media (max-width: 900px) {
  .region-profile-panel {
    grid-template-columns: 1fr;
  }
}
</style>

