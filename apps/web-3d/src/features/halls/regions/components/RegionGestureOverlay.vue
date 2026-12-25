<template>
  <div class="region-gesture-overlay" :class="{ 'region-gesture-overlay--active': state.enabled }">
    <canvas ref="canvasElement" class="region-gesture-overlay__canvas"></canvas>

    <div class="region-gesture-overlay__panel">
      <span>GESTURE INPUT</span>
      <button type="button" :disabled="state.loading" @click="$emit('toggle')">
        {{ buttonText }}
      </button>
      <p :class="{ 'is-error': state.error }">{{ statusText }}</p>
      <small v-if="state.pendingRegion">
        {{ state.pendingRegion.provinceName }} 等待确认
      </small>
      <small v-else-if="state.hoverRegion">
        磁吸 {{ state.hoverRegion.provinceName }} · {{ regionPercent }}%
      </small>
    </div>

    <div v-if="state.hoverRegion && !state.pendingRegion" class="region-gesture-overlay__dwell">
      <b>{{ state.hoverRegion.provinceName }}</b>
      <span>保持指向</span>
      <i :style="{ '--progress': state.regionProgress }"></i>
    </div>

    <div v-if="state.pendingRegion" class="region-gesture-overlay__dialog">
      <div class="region-gesture-overlay__dialog-head">
        <span>REGION SELECTED</span>
        <b>{{ state.pendingRegion.provinceName }}</b>
      </div>
      <div class="region-gesture-overlay__actions">
        <button
          type="button"
          data-gesture-action="enter"
          class="region-gesture-overlay__action region-gesture-overlay__action--enter"
          :class="{ 'is-active': state.activeAction === 'enter' }"
        >
          <strong>进入地域展厅</strong>
          <span>停留 1 秒确认</span>
          <i :style="{ '--progress': state.activeAction === 'enter' ? state.actionProgress : 0 }"></i>
        </button>
        <button
          type="button"
          data-gesture-action="cancel"
          class="region-gesture-overlay__action"
          :class="{ 'is-active': state.activeAction === 'cancel' }"
        >
          <strong>取消选择</strong>
          <span>停留 1 秒关闭</span>
          <i :style="{ '--progress': state.activeAction === 'cancel' ? state.actionProgress : 0 }"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  state: {
    type: Object,
    required: true
  },
  connections: {
    type: Array,
    required: true
  }
})

defineEmits(['toggle'])

const canvasElement = ref(null)
let ctx = null

const buttonText = computed(() => {
  if (props.state.loading) return '启动中'
  return props.state.running ? '关闭手势' : '开启手势'
})

const statusText = computed(() => {
  if (props.state.error) return props.state.error
  return props.state.message
})

const regionPercent = computed(() => Math.round((props.state.regionProgress || 0) * 100))

function resizeCanvas() {
  const canvas = canvasElement.value
  if (!canvas) return

  const dpr = window.devicePixelRatio || 1
  const width = window.innerWidth
  const height = window.innerHeight
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  draw()
}

function drawLine(a, b) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

function drawPoint(point, radius, fillStyle) {
  ctx.beginPath()
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
  ctx.fillStyle = fillStyle
  ctx.fill()
}

function drawPointer(pointer) {
  const color = props.state.pendingRegion ? 'rgba(244, 199, 111, 0.95)' : 'rgba(151, 239, 229, 0.95)'
  ctx.save()
  ctx.shadowBlur = 22
  ctx.shadowColor = color
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(pointer.x, pointer.y, 19, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(pointer.x, pointer.y, 5, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(pointer.x - 28, pointer.y)
  ctx.lineTo(pointer.x - 12, pointer.y)
  ctx.moveTo(pointer.x + 12, pointer.y)
  ctx.lineTo(pointer.x + 28, pointer.y)
  ctx.moveTo(pointer.x, pointer.y - 28)
  ctx.lineTo(pointer.x, pointer.y - 12)
  ctx.moveTo(pointer.x, pointer.y + 12)
  ctx.lineTo(pointer.x, pointer.y + 28)
  ctx.stroke()
  ctx.restore()
}

function draw() {
  const canvas = canvasElement.value
  if (!canvas || !ctx) return

  const width = window.innerWidth
  const height = window.innerHeight
  ctx.clearRect(0, 0, width, height)

  if (!props.state.enabled && !props.state.running) return
  const landmarks = props.state.landmarks || []
  if (!landmarks.length) return

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowBlur = 14
  ctx.shadowColor = 'rgba(151, 239, 229, 0.54)'
  ctx.strokeStyle = 'rgba(174, 244, 232, 0.74)'
  ctx.lineWidth = 2

  props.connections.forEach(([start, end]) => {
    if (landmarks[start] && landmarks[end]) {
      drawLine(landmarks[start], landmarks[end])
    }
  })

  landmarks.forEach((point, index) => {
    const isTip = [4, 8, 12, 16, 20].includes(index)
    drawPoint(point, isTip ? 4.6 : 3.1, isTip ? 'rgba(244, 199, 111, 0.88)' : 'rgba(202, 255, 246, 0.82)')
  })

  ctx.restore()

  if (props.state.pointer) {
    drawPointer(props.state.pointer)
  }
}

onMounted(() => {
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)
})

watch(
  () => [
    props.state.frameId,
    props.state.enabled,
    props.state.running,
    props.state.pendingRegion?.code,
    props.state.activeAction,
    props.state.actionProgress,
    props.state.regionProgress
  ],
  draw
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeCanvas)
})
</script>

<style scoped>
.region-gesture-overlay {
  position: fixed;
  inset: 0;
  z-index: 8;
  pointer-events: none;
}

.region-gesture-overlay__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.region-gesture-overlay__panel {
  position: absolute;
  top: 22px;
  right: 22px;
  width: min(340px, calc(100vw - 44px));
  padding: 14px 14px 13px;
  pointer-events: auto;
  color: rgba(246, 238, 224, 0.9);
  border: 1px solid rgba(244, 199, 111, 0.2);
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(14px);
}

.region-gesture-overlay__panel span {
  display: block;
  margin-bottom: 10px;
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.8);
}

.region-gesture-overlay__panel button {
  min-height: 36px;
  padding: 0 14px;
  color: #171007;
  font-weight: 800;
  border: 0;
  background: linear-gradient(135deg, #f4c76f, #93efe5);
  cursor: pointer;
}

.region-gesture-overlay__panel button:disabled {
  cursor: wait;
  opacity: 0.72;
}

.region-gesture-overlay__panel p {
  margin: 10px 0 0;
  color: rgba(246, 238, 224, 0.72);
  font-size: 13px;
  line-height: 1.6;
}

.region-gesture-overlay__panel p.is-error {
  color: #ffd8c4;
}

.region-gesture-overlay__panel small {
  display: block;
  margin-top: 8px;
  color: rgba(244, 199, 111, 0.86);
}

.region-gesture-overlay__dwell {
  position: absolute;
  left: 50%;
  bottom: 116px;
  transform: translateX(-50%);
  min-width: 210px;
  padding: 13px 18px 15px;
  display: grid;
  gap: 4px;
  place-items: center;
  color: rgba(246, 238, 224, 0.92);
  border: 1px solid rgba(151, 239, 229, 0.22);
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(14px);
  will-change: transform, opacity;
}

.region-gesture-overlay__dwell b {
  color: #93efe5;
}

.region-gesture-overlay__dwell span {
  color: rgba(246, 238, 224, 0.64);
  font-size: 13px;
}

.region-gesture-overlay__dwell i,
.region-gesture-overlay__action i {
  width: 100%;
  height: 3px;
  margin-top: 8px;
  display: block;
  overflow: hidden;
  background: rgba(246, 238, 224, 0.1);
}

.region-gesture-overlay__dwell i::before,
.region-gesture-overlay__action i::before {
  content: '';
  width: 100%;
  height: 100%;
  display: block;
  background: linear-gradient(90deg, #93efe5, #f4c76f);
  box-shadow: 0 0 16px rgba(147, 239, 229, 0.44);
  transform: scaleX(var(--progress, 0));
  transform-origin: left center;
  transition: transform 80ms linear;
}

.region-gesture-overlay__dialog {
  position: absolute;
  left: 50%;
  bottom: 92px;
  width: min(680px, calc(100vw - 44px));
  padding: 22px;
  transform: translateX(-50%);
  color: rgba(246, 238, 224, 0.92);
  border: 1px solid rgba(244, 199, 111, 0.28);
  background: rgba(0, 0, 0, 0.58);
  box-shadow: 0 0 54px rgba(244, 199, 111, 0.16);
  backdrop-filter: blur(18px);
  pointer-events: auto;
  will-change: transform, opacity;
}

.region-gesture-overlay__dialog-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 16px;
}

.region-gesture-overlay__dialog-head span {
  font: 700 11px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(151, 239, 229, 0.78);
}

.region-gesture-overlay__dialog-head b {
  font-size: clamp(22px, 4vw, 34px);
  color: #f4c76f;
}

.region-gesture-overlay__actions {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 14px;
}

.region-gesture-overlay__action {
  min-height: 118px;
  padding: 20px;
  display: grid;
  align-content: center;
  gap: 8px;
  text-align: left;
  color: rgba(246, 238, 224, 0.84);
  border: 1px solid rgba(246, 238, 224, 0.12);
  background: rgba(255, 255, 255, 0.045);
  transition: border-color 180ms ease, box-shadow 180ms ease, background 180ms ease, transform 180ms ease;
}

.region-gesture-overlay__action.is-active {
  border-color: rgba(151, 239, 229, 0.48);
  box-shadow: inset 0 0 34px rgba(151, 239, 229, 0.12);
  transform: translateY(-2px);
}

.region-gesture-overlay__action--enter.is-active {
  border-color: rgba(244, 199, 111, 0.52);
  box-shadow: inset 0 0 38px rgba(244, 199, 111, 0.14);
}

.region-gesture-overlay__action strong {
  font-size: 20px;
}

.region-gesture-overlay__action span {
  color: rgba(246, 238, 224, 0.6);
  font-size: 13px;
}

@media (max-width: 720px) {
  .region-gesture-overlay__panel {
    top: 68px;
    left: 14px;
    right: 14px;
    width: auto;
  }

  .region-gesture-overlay__dialog {
    bottom: 92px;
    padding: 16px;
  }

  .region-gesture-overlay__dialog-head {
    display: grid;
  }

  .region-gesture-overlay__actions {
    grid-template-columns: 1fr;
  }

  .region-gesture-overlay__action {
    min-height: 92px;
  }
}
</style>
