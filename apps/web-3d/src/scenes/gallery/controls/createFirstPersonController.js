import * as THREE from 'three'

const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp'])
const BACKWARD_KEYS = new Set(['KeyS', 'ArrowDown'])
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft'])
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight'])
const MOVEMENT_KEYS = new Set([...FORWARD_KEYS, ...BACKWARD_KEYS, ...LEFT_KEYS, ...RIGHT_KEYS])
const MAX_DRAG_DELTA = 90
const DEFAULT_WALK_SPEED = 2.25
const DEFAULT_KEY_NUDGE_DISTANCE = 0.1
const DEFAULT_LOOK_SENSITIVITY = 0.0022
const DEFAULT_DRAG_LOOK_SENSITIVITY = 0.003

export function createFirstPersonController({
  camera,
  domElement,
  spawn,
  collisionWorld,
  movement = {},
  onInteract,
  onActiveChange
}) {
  const walkSpeed = getFiniteNumber(movement.walkSpeed, DEFAULT_WALK_SPEED)
  const keyNudgeDistance = getFiniteNumber(movement.keyNudgeDistance, DEFAULT_KEY_NUDGE_DISTANCE)
  const lookSensitivity = getFiniteNumber(movement.lookSensitivity, DEFAULT_LOOK_SENSITIVITY)
  const dragLookSensitivity = getFiniteNumber(movement.dragLookSensitivity, DEFAULT_DRAG_LOOK_SENSITIVITY)
  const pressed = new Set()
  const state = {
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    enabled: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pointerId: null,
    activeTarget: null
  }
  const move = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const right = new THREE.Vector3()

  camera.position.fromArray(spawn.position)
  applyRotation()

  function applyRotation() {
    camera.rotation.order = 'YXZ'
    camera.rotation.y = state.yaw
    camera.rotation.x = state.pitch
  }

  function update(delta) {
    if (!state.enabled) return

    move.set(0, 0, 0)
    const forwardAmount = Number(hasAny(FORWARD_KEYS)) - Number(hasAny(BACKWARD_KEYS))
    const rightAmount = Number(hasAny(RIGHT_KEYS)) - Number(hasAny(LEFT_KEYS))

    if (forwardAmount || rightAmount) {
      forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw))
      right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw))
      move.addScaledVector(forward, forwardAmount)
      move.addScaledVector(right, rightAmount)
      move.normalize().multiplyScalar(delta * walkSpeed)

      const nextPosition = camera.position.clone().add(move)
      const resolved = collisionWorld.resolve(nextPosition)
      camera.position.x = resolved.x
      camera.position.z = resolved.z
    }
  }

  function nudgeFromKey(code) {
    const direction = new THREE.Vector3()
    forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw))
    right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw))

    if (FORWARD_KEYS.has(code)) direction.add(forward)
    if (BACKWARD_KEYS.has(code)) direction.addScaledVector(forward, -1)
    if (RIGHT_KEYS.has(code)) direction.add(right)
    if (LEFT_KEYS.has(code)) direction.addScaledVector(right, -1)
    if (!direction.lengthSq()) return

    direction.normalize().multiplyScalar(keyNudgeDistance)
    const resolved = collisionWorld.resolve(camera.position.clone().add(direction))
    camera.position.x = resolved.x
    camera.position.z = resolved.z
  }

  function setActiveTarget(target) {
    if (
      state.activeTarget?.id === target?.id &&
      state.activeTarget?.interactionType === target?.interactionType &&
      state.activeTarget?.doorOpen === target?.doorOpen
    ) return
    state.activeTarget = target
    onActiveChange?.(target)
  }

  function setPaused(paused) {
    state.enabled = !paused
    if (paused) {
      pressed.clear()
      state.dragging = false
    }
  }

  function setPose({ position, yaw, pitch } = {}) {
    pressed.clear()
    state.dragging = false
    if (Array.isArray(position) && position.length >= 3) {
      camera.position.set(Number(position[0]) || 0, Number(position[1]) || camera.position.y, Number(position[2]) || 0)
    }
    if (Number.isFinite(yaw)) state.yaw = yaw
    if (Number.isFinite(pitch)) state.pitch = THREE.MathUtils.clamp(pitch, -0.62, 0.42)
    applyRotation()
  }

  function hasAny(keys) {
    for (const key of keys) {
      if (pressed.has(key)) return true
    }
    return false
  }

  function rotateBy(deltaX, deltaY, multiplier = lookSensitivity) {
    if (!state.enabled) return
    const safeDeltaX = THREE.MathUtils.clamp(deltaX, -MAX_DRAG_DELTA, MAX_DRAG_DELTA)
    const safeDeltaY = THREE.MathUtils.clamp(deltaY, -MAX_DRAG_DELTA, MAX_DRAG_DELTA)
    state.yaw -= safeDeltaX * multiplier
    state.pitch -= safeDeltaY * multiplier
    state.pitch = THREE.MathUtils.clamp(state.pitch, -0.62, 0.42)
    applyRotation()
  }

  function handleKeyDown(event) {
    if (event.code === 'KeyE') {
      if (event.repeat) return
      onInteract?.()
      return
    }
    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault()
      if (event.repeat || pressed.has(event.code)) return
      nudgeFromKey(event.code)
    }
    pressed.add(event.code)
  }

  function handleKeyUp(event) {
    pressed.delete(event.code)
  }

  function handlePointerDown(event) {
    if (event.button !== 0) return
    state.dragging = true
    state.pointerId = event.pointerId
    state.lastX = event.clientX
    state.lastY = event.clientY
    try {
      domElement.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture can be unavailable in some embedded browser shells.
    }
  }

  function handlePointerMove(event) {
    if (document.pointerLockElement === domElement) {
      rotateBy(event.movementX, event.movementY)
      return
    }

    if (!state.dragging) return
    if (state.pointerId !== null && event.pointerId !== state.pointerId) return
    rotateBy(event.clientX - state.lastX, event.clientY - state.lastY, dragLookSensitivity)
    state.lastX = event.clientX
    state.lastY = event.clientY
  }

  function handlePointerUp(event) {
    if (state.pointerId !== null && event.pointerId !== state.pointerId) return
    try {
      domElement.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore release failures when capture was not granted.
    }
    state.dragging = false
    state.pointerId = null
  }

  function handleCanvasDoubleClick() {
    try {
      domElement.requestPointerLock?.()
    } catch {
      // Drag look remains available when pointer lock is blocked by the browser shell.
    }
  }

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  domElement.addEventListener('pointerdown', handlePointerDown)
  domElement.addEventListener('dblclick', handleCanvasDoubleClick)

  return {
    update,
    setActiveTarget,
    setPaused,
    setPose,
    getActiveTarget() {
      return state.activeTarget
    },
    getPosition() {
      return camera.position.clone()
    },
    destroy() {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      domElement.removeEventListener('pointerdown', handlePointerDown)
      domElement.removeEventListener('dblclick', handleCanvasDoubleClick)
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock?.()
      }
    }
  }
}

function getFiniteNumber(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
