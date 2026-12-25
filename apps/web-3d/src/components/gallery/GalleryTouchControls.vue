<template>
  <div
    v-if="enabled"
    class="gallery-touch-controls"
    :class="{ 'is-paused': paused }"
    aria-label="移动端展馆控制"
  >
    <div
      ref="joystickElement"
      class="gallery-touch-controls__joystick"
      role="application"
      aria-label="虚拟移动摇杆"
      @pointerdown.stop.prevent="startJoystick"
      @pointermove.stop.prevent="moveJoystick"
      @pointerup.stop.prevent="stopJoystick"
      @pointercancel.stop.prevent="stopJoystick"
      @lostpointercapture="stopJoystick"
    >
      <span
        class="gallery-touch-controls__joystick-knob"
        :style="{ transform: `translate3d(${joystickKnob.x}px, ${joystickKnob.y}px, 0)` }"
      ></span>
      <small>移动</small>
    </div>

    <div
      ref="lookElement"
      class="gallery-touch-controls__look"
      role="application"
      aria-label="滑动调整视角"
      @pointerdown.stop.prevent="startLook"
      @pointermove.stop.prevent="moveLook"
      @pointerup.stop.prevent="stopLook"
      @pointercancel.stop.prevent="stopLook"
      @lostpointercapture="stopLook"
    >
      <span>滑动视角</span>
    </div>

    <button
      type="button"
      class="gallery-touch-controls__interact"
      :class="{ active: canInteract }"
      :disabled="!canInteract || paused"
      aria-label="查看当前展品"
      @pointerdown.stop.prevent="$emit('interact')"
    >
      查看
    </button>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { resolveGalleryJoystickInput } from '../../features/gallery/interaction/galleryInteractionState'

const props = defineProps({
  enabled: {
    type: Boolean,
    default: false
  },
  canInteract: {
    type: Boolean,
    default: false
  },
  paused: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['move', 'look', 'interact', 'reset'])
const joystickElement = ref(null)
const lookElement = ref(null)
const joystickKnob = reactive({ x: 0, y: 0 })
const joystickPointerId = ref(null)
const lookPointerId = ref(null)
const lookPosition = reactive({ x: 0, y: 0 })

function startJoystick(event) {
  if (props.paused || joystickPointerId.value !== null) return
  joystickPointerId.value = event.pointerId
  capturePointer(joystickElement.value, event.pointerId)
  updateJoystick(event)
}

function moveJoystick(event) {
  if (event.pointerId !== joystickPointerId.value) return
  updateJoystick(event)
}

function stopJoystick(event) {
  if (joystickPointerId.value === null) return
  if (event?.pointerId !== undefined && event.pointerId !== joystickPointerId.value) return
  releasePointer(joystickElement.value, joystickPointerId.value)
  joystickPointerId.value = null
  joystickKnob.x = 0
  joystickKnob.y = 0
  emit('move', { forward: 0, right: 0 })
}

function updateJoystick(event) {
  const bounds = joystickElement.value?.getBoundingClientRect()
  if (!bounds) return
  const radius = Math.max(1, Math.min(bounds.width, bounds.height) * 0.3)
  const input = resolveGalleryJoystickInput(
    event.clientX - (bounds.left + bounds.width * 0.5),
    event.clientY - (bounds.top + bounds.height * 0.5),
    radius
  )
  joystickKnob.x = input.knobX
  joystickKnob.y = input.knobY
  emit('move', { forward: input.forward, right: input.right })
}

function startLook(event) {
  if (props.paused || lookPointerId.value !== null) return
  lookPointerId.value = event.pointerId
  lookPosition.x = event.clientX
  lookPosition.y = event.clientY
  capturePointer(lookElement.value, event.pointerId)
}

function moveLook(event) {
  if (event.pointerId !== lookPointerId.value) return
  const deltaX = event.clientX - lookPosition.x
  const deltaY = event.clientY - lookPosition.y
  lookPosition.x = event.clientX
  lookPosition.y = event.clientY
  if (deltaX || deltaY) emit('look', { deltaX, deltaY })
}

function stopLook(event) {
  if (lookPointerId.value === null) return
  if (event?.pointerId !== undefined && event.pointerId !== lookPointerId.value) return
  releasePointer(lookElement.value, lookPointerId.value)
  lookPointerId.value = null
}

function resetControls() {
  stopJoystick()
  stopLook()
  emit('reset')
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') resetControls()
}

function capturePointer(element, pointerId) {
  try {
    element?.setPointerCapture?.(pointerId)
  } catch {
    // Pointer capture is optional in embedded browser shells.
  }
}

function releasePointer(element, pointerId) {
  try {
    if (element?.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId)
  } catch {
    // The browser may already have released capture during cancellation.
  }
}

watch(() => [props.enabled, props.paused], ([enabled, paused]) => {
  if (!enabled || paused) resetControls()
})

onMounted(() => {
  window.addEventListener('blur', resetControls)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('blur', resetControls)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  resetControls()
})
</script>
