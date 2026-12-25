import * as THREE from 'three'
import { getHallPlayerProfile } from './hallPlayerProfiles.js'

const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp'])
const BACKWARD_KEYS = new Set(['KeyS', 'ArrowDown'])
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft'])
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight'])
const MOVEMENT_KEYS = new Set([...FORWARD_KEYS, ...BACKWARD_KEYS, ...LEFT_KEYS, ...RIGHT_KEYS])
const MAX_LOOK_DELTA = 90
const TARGET_SWITCH_HYSTERESIS = 0.12
const WORLD_UP = new THREE.Vector3(0, 1, 0)

export function createHallPlayerRig({
  domElement,
  collisionWorld,
  profile: profileInput = 'wallGallery',
  spawnPose,
  interactionTargets = [],
  targetSelection = 'proximity',
  onActiveChange,
  onInteract
} = {}) {
  const profile = getHallPlayerProfile(profileInput)
  const spawn = normalizePose(spawnPose || profile.spawn, profile)
  const camera = new THREE.PerspectiveCamera(
    finiteOr(profile.fov, 54),
    1,
    finiteOr(profile.near, 0.1),
    finiteOr(profile.far, 110)
  )

  const bodyPosition = new THREE.Vector3().fromArray(spawn.position)
  const velocity = new THREE.Vector3()
  const desiredVelocity = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const right = new THREE.Vector3()
  const moveDirection = new THREE.Vector3()
  const pressed = new Set()
  const externalMoveInput = { forward: 0, right: 0 }
  const targetSelectionMode = targetSelection === 'manual' ? 'manual' : 'proximity'
  const bodyRadius = Math.max(0, finiteOr(profile.bodyRadius, 0.34))
  let targets = []
  let disposed = false

  const state = {
    yaw: finiteOr(spawn.yaw, finiteOr(profile.defaultYaw, 0)),
    pitch: clampPitch(finiteOr(spawn.pitch, finiteOr(profile.defaultPitch, -0.06))),
    enabled: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pointerId: null,
    activeTarget: null
  }

  camera.rotation.order = 'YXZ'
  applyCamera()
  setInteractionTargets(interactionTargets)

  function update(delta = 0) {
    if (disposed || !state.enabled) return

    const safeDelta = Math.min(Math.max(delta, 0), 0.08)
    desiredVelocity.set(0, 0, 0)
    moveDirection.set(0, 0, 0)

    const keyboardForward = Number(hasAny(FORWARD_KEYS)) - Number(hasAny(BACKWARD_KEYS))
    const keyboardRight = Number(hasAny(RIGHT_KEYS)) - Number(hasAny(LEFT_KEYS))
    const forwardAmount = THREE.MathUtils.clamp(keyboardForward + externalMoveInput.forward, -1, 1)
    const rightAmount = THREE.MathUtils.clamp(keyboardRight + externalMoveInput.right, -1, 1)

    if (forwardAmount || rightAmount) {
      camera.getWorldDirection(forward)
      forward.y = 0
      if (forward.lengthSq() < 0.0001) {
        forward.set(0, 0, -1)
      } else {
        forward.normalize()
      }
      right.crossVectors(forward, WORLD_UP).normalize()
      const inputMagnitude = Math.min(1, Math.hypot(forwardAmount, rightAmount))
      moveDirection
        .addScaledVector(forward, forwardAmount)
        .addScaledVector(right, rightAmount)
        .normalize()
        .multiplyScalar(inputMagnitude)
      desiredVelocity.copy(moveDirection).multiplyScalar(finiteOr(profile.walkSpeed, 2.05))
    }

    const response = desiredVelocity.lengthSq() > 0
      ? finiteOr(profile.acceleration, 10)
      : finiteOr(profile.damping, 12)
    velocity.x = damp(velocity.x, desiredVelocity.x, response, safeDelta)
    velocity.z = damp(velocity.z, desiredVelocity.z, response, safeDelta)

    if (Math.abs(velocity.x) < 0.002) velocity.x = 0
    if (Math.abs(velocity.z) < 0.002) velocity.z = 0

    if (velocity.x || velocity.z) {
      const nextPosition = bodyPosition.clone().addScaledVector(velocity, safeDelta)
      const resolved = collisionWorld?.resolve?.(nextPosition, bodyRadius) || nextPosition

      if (Math.abs(resolved.x - nextPosition.x) > 0.0001) velocity.x = 0
      if (Math.abs(resolved.z - nextPosition.z) > 0.0001) velocity.z = 0

      bodyPosition.x = resolved.x
      bodyPosition.z = resolved.z
      applyCamera()
    }

    updateActiveTarget()
  }

  function setPaused(paused) {
    state.enabled = !paused
    if (paused) resetInput()
  }

  function setPose(pose = {}) {
    resetInput()

    if (pose.position !== undefined) {
      const position = normalizePosition(pose.position, bodyPosition.y || finiteOr(profile.eyeHeight, 1.58))
      bodyPosition.copy(position)
      const resolved = collisionWorld?.resolve?.(bodyPosition, bodyRadius) || bodyPosition
      bodyPosition.x = resolved.x
      bodyPosition.z = resolved.z
    }

    if (Number.isFinite(pose.yaw)) state.yaw = pose.yaw
    if (Number.isFinite(pose.pitch)) state.pitch = clampPitch(pose.pitch)
    applyCamera()
    updateActiveTarget()
  }

  function focusPose(pose = {}) {
    setPose(pose)
  }

  function setInteractionTargets(nextTargets = []) {
    targets = (Array.isArray(nextTargets) ? nextTargets : [])
      .map(normalizeTarget)
      .filter(Boolean)
    if (targetSelectionMode === 'manual') {
      const current = targets.find((entry) => isSameTarget(entry.raw, state.activeTarget))
      if (!current) setActiveTarget(null)
      return
    }
    updateActiveTarget()
  }

  function getPosition() {
    return bodyPosition.clone()
  }

  function getActiveTarget() {
    return state.activeTarget
  }

  function setMoveInput(input = {}) {
    if (!state.enabled) return
    externalMoveInput.forward = THREE.MathUtils.clamp(finiteOr(input.forward, 0), -1, 1)
    externalMoveInput.right = THREE.MathUtils.clamp(finiteOr(input.right, 0), -1, 1)
  }

  function lookBy(deltaX = 0, deltaY = 0) {
    rotateBy(deltaX, deltaY, finiteOr(profile.touchLookSensitivity, finiteOr(profile.dragLookSensitivity, 0.0025)))
  }

  function interact() {
    if (!state.enabled || !state.activeTarget) return false
    onInteract?.(state.activeTarget)
    return true
  }

  function resetInput() {
    pressed.clear()
    externalMoveInput.forward = 0
    externalMoveInput.right = 0
    velocity.set(0, 0, 0)
    releasePointerCapture()
    state.dragging = false
    state.pointerId = null
  }

  function destroy() {
    disposed = true
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('keyup', handleKeyUp)
    window.removeEventListener('pointermove', handlePointerMove)
    window.removeEventListener('pointerup', handlePointerUp)
    window.removeEventListener('pointercancel', handlePointerUp)
    window.removeEventListener('blur', resetInput)
    window.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    domElement?.removeEventListener('pointerdown', handlePointerDown)
    domElement?.removeEventListener('lostpointercapture', handlePointerUp)
    domElement?.removeEventListener('dblclick', handleCanvasDoubleClick)
    releasePointerCapture()
    if (document.pointerLockElement === domElement) {
      document.exitPointerLock?.()
    }
    resetInput()
    targets = []
    state.activeTarget = null
  }

  function applyCamera() {
    camera.position.copy(bodyPosition)
    camera.rotation.y = state.yaw
    camera.rotation.x = state.pitch
    camera.rotation.z = 0
    camera.updateMatrixWorld()
  }

  function updateActiveTarget() {
    if (targetSelectionMode === 'manual') return
    let selected = null
    let selectedDistance = Infinity
    const currentEntry = targets.find((entry) => isSameTarget(entry.raw, state.activeTarget))

    if (currentEntry) {
      const currentDistance = targetDistance(currentEntry)
      if (currentDistance <= currentEntry.radius) {
        selected = currentEntry
        selectedDistance = currentDistance
      }
    }

    targets.forEach((entry) => {
      const distance = targetDistance(entry)
      if (distance > entry.radius) return
      if (!selected || distance < selectedDistance - TARGET_SWITCH_HYSTERESIS) {
        selected = entry
        selectedDistance = distance
      }
    })

    setActiveTarget(selected?.raw || null)
  }

  function setActiveTarget(target) {
    if (isSameTarget(state.activeTarget, target)) return
    state.activeTarget = target
    onActiveChange?.(target)
  }

  function normalizeTarget(target, index) {
    if (!target || typeof target !== 'object') return null
    const position = normalizeTargetPosition(target.position)
    if (!position) return null
    const interactionType = target.interactionType || target.type || 'target'
    return {
      id: target.id || `${interactionType}-${index}`,
      interactionType,
      raw: target,
      position,
      radius: Math.max(0.05, finiteOr(target.radius, finiteOr(target.interactionRadius, finiteOr(profile.interactionRadius, 2.35))))
    }
  }

  function normalizeTargetPosition(position) {
    if (!position) return null
    if (position.isVector3) return position.clone()
    if (Array.isArray(position) && position.length >= 3) {
      return new THREE.Vector3(finiteOr(position[0], 0), finiteOr(position[1], 0), finiteOr(position[2], 0))
    }
    if (Array.isArray(position) && position.length >= 2) {
      return new THREE.Vector3(finiteOr(position[0], 0), 0, finiteOr(position[1], 0))
    }
    if (Number.isFinite(position.x) && Number.isFinite(position.z)) {
      return new THREE.Vector3(position.x, finiteOr(position.y, 0), position.z)
    }
    return null
  }

  function targetDistance(entry) {
    return Math.hypot(bodyPosition.x - entry.position.x, bodyPosition.z - entry.position.z)
  }

  function rotateBy(deltaX, deltaY, multiplier = finiteOr(profile.lookSensitivity, 0.0019)) {
    if (!state.enabled) return
    const safeDeltaX = THREE.MathUtils.clamp(deltaX, -MAX_LOOK_DELTA, MAX_LOOK_DELTA)
    const safeDeltaY = THREE.MathUtils.clamp(deltaY, -MAX_LOOK_DELTA, MAX_LOOK_DELTA)
    state.yaw -= safeDeltaX * multiplier
    state.pitch = clampPitch(state.pitch - safeDeltaY * multiplier)
    applyCamera()
  }

  function handleKeyDown(event) {
    if (!state.enabled) return
    if (event.code === 'KeyE') {
      if (event.repeat) return
      interact()
      return
    }

    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault()
      pressed.add(event.code)
    }
  }

  function handleKeyUp(event) {
    pressed.delete(event.code)
  }

  function handlePointerDown(event) {
    if (!state.enabled || event.button !== 0) return
    state.dragging = true
    state.pointerId = event.pointerId
    state.lastX = event.clientX
    state.lastY = event.clientY
    try {
      domElement?.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture is optional in embedded browser shells.
    }
  }

  function handlePointerMove(event) {
    if (!state.dragging) return
    if (state.pointerId !== null && event.pointerId !== state.pointerId) return
    rotateBy(event.clientX - state.lastX, event.clientY - state.lastY, finiteOr(profile.dragLookSensitivity, 0.0025))
    state.lastX = event.clientX
    state.lastY = event.clientY
  }

  function handlePointerUp(event) {
    if (state.pointerId !== null && event.pointerId !== state.pointerId) return
    releasePointerCapture(event.pointerId)
    state.dragging = false
    state.pointerId = null
  }

  function handleMouseMove(event) {
    if (document.pointerLockElement !== domElement) return
    rotateBy(event.movementX, event.movementY)
  }

  function handleCanvasDoubleClick() {
    if (!state.enabled) return
    try {
      domElement?.requestPointerLock?.()
    } catch {
      // Drag look remains available when pointer lock is blocked.
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') resetInput()
  }

  function hasAny(keys) {
    for (const key of keys) {
      if (pressed.has(key)) return true
    }
    return false
  }

  function releasePointerCapture(pointerId = state.pointerId) {
    if (pointerId === null || pointerId === undefined) return
    try {
      domElement?.releasePointerCapture?.(pointerId)
    } catch {
      // Ignore release failures when capture was not granted.
    }
  }

  function clampPitch(value) {
    return THREE.MathUtils.clamp(
      finiteOr(value, finiteOr(profile.defaultPitch, -0.06)),
      finiteOr(profile.pitchMin, -0.62),
      finiteOr(profile.pitchMax, 0.42)
    )
  }

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('pointercancel', handlePointerUp)
  window.addEventListener('blur', resetInput)
  window.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  domElement?.addEventListener('pointerdown', handlePointerDown)
  domElement?.addEventListener('lostpointercapture', handlePointerUp)
  domElement?.addEventListener('dblclick', handleCanvasDoubleClick)

  return {
    camera,
    update,
    setPaused,
    setPose,
    focusPose,
    setMoveInput,
    lookBy,
    interact,
    resetInput,
    setActiveTarget,
    setInteractionTargets,
    getPosition,
    getActiveTarget,
    destroy
  }
}

function normalizePose(pose = {}, profile = {}) {
  const fallback = profile.spawn || {}
  return {
    position: normalizePosition(pose.position || fallback.position, finiteOr(profile.eyeHeight, 1.58)).toArray(),
    yaw: finiteOr(pose.yaw, finiteOr(fallback.yaw, finiteOr(profile.defaultYaw, 0))),
    pitch: finiteOr(pose.pitch, finiteOr(fallback.pitch, finiteOr(profile.defaultPitch, -0.06)))
  }
}

function normalizePosition(position, fallbackY = 1.58) {
  if (position?.isVector3) return position.clone()
  if (Array.isArray(position) && position.length >= 3) {
    return new THREE.Vector3(finiteOr(position[0], 0), finiteOr(position[1], fallbackY), finiteOr(position[2], 0))
  }
  if (Array.isArray(position) && position.length >= 2) {
    return new THREE.Vector3(finiteOr(position[0], 0), fallbackY, finiteOr(position[1], 0))
  }
  if (Number.isFinite(position?.x) && Number.isFinite(position?.z)) {
    return new THREE.Vector3(position.x, finiteOr(position.y, fallbackY), position.z)
  }
  return new THREE.Vector3(0, fallbackY, 0)
}

function isSameTarget(a, b) {
  if (!a && !b) return true
  if (!a || !b) return false
  return (
    (a.id || '') === (b.id || '') &&
    (a.interactionType || a.type || '') === (b.interactionType || b.type || '') &&
    (a.doorOpen === undefined || b.doorOpen === undefined || Boolean(a.doorOpen) === Boolean(b.doorOpen))
  )
}

function damp(current, target, lambda, delta) {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, lambda) * delta))
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
