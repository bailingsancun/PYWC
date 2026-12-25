import * as THREE from 'three'
import { getHallViewProfile, hallViewProfiles } from './hallViewProfiles'

export const hallCameraPresets = Object.fromEntries(
  Object.keys(hallViewProfiles).map((name) => [name, getHallViewProfile(name)])
)

export function getHallCameraPreset(presetName = 'wallGallery') {
  return getHallViewProfile(presetName)
}

export function createHallCamera(presetName = 'wallGallery', overrides = {}) {
  const preset = { ...getHallCameraPreset(presetName), ...overrides }
  return new THREE.PerspectiveCamera(
    finiteOr(preset.fov, 50),
    finiteOr(preset.aspect, 1),
    finiteOr(preset.near, 0.1),
    finiteOr(preset.far, 110)
  )
}

export function createHallSpawn(presetName = 'wallGallery', options = {}) {
  const preset = getHallCameraPreset(presetName)
  const position = normalizePosition(options.position, preset.eyeHeight)
  return {
    position,
    yaw: finiteOr(options.yaw, preset.defaultYaw),
    pitch: finiteOr(options.pitch, preset.defaultPitch)
  }
}

export function createGuidePose({
  preset: presetName = 'wallGallery',
  position,
  target,
  yaw,
  pitch,
  pitchOffset = 0
} = {}) {
  const preset = getHallCameraPreset(presetName)
  const pose = createHallSpawn(presetName, { position, yaw, pitch })
  const lookTarget = normalizePosition(target, preset.eyeHeight)

  if (Array.isArray(position) && Array.isArray(target)) {
    const dx = lookTarget[0] - pose.position[0]
    const dy = lookTarget[1] - pose.position[1]
    const dz = lookTarget[2] - pose.position[2]
    const horizontalDistance = Math.max(Math.hypot(dx, dz), 0.001)
    pose.yaw = Math.atan2(-dx, -dz)
    pose.pitch = THREE.MathUtils.clamp(
      Math.atan2(dy, horizontalDistance) + pitchOffset,
      preset.guidePitchMin,
      preset.guidePitchMax
    )
  }

  return pose
}

export function createWallGalleryGuidePosition({
  wallX,
  z,
  y,
  preset: presetName = 'wallGallery',
  distance
} = {}) {
  const preset = getHallCameraPreset(presetName)
  return createWallRelativePosition({
    wallX,
    z,
    y: finiteOr(y, preset.eyeHeight),
    distance: finiteOr(distance, preset.wallGuideDistance || 4.25)
  })
}

export function createWallGalleryTargetPosition({
  wallX,
  z,
  distance,
  preset: presetName = 'wallGallery'
} = {}) {
  const preset = getHallCameraPreset(presetName)
  const [x, , targetZ] = createWallRelativePosition({
    wallX,
    z,
    y: preset.eyeHeight,
    distance: finiteOr(distance, preset.wallInteractionDistance || 3.0)
  })
  return [x, targetZ]
}

function createWallRelativePosition({ wallX = 0, z = 0, y = 1.58, distance = 4.25 } = {}) {
  const safeWallX = finiteOr(wallX, 0)
  const direction = safeWallX < 0 ? 1 : -1
  return [
    safeWallX + direction * finiteOr(distance, 4.25),
    finiteOr(y, 1.58),
    finiteOr(z, 0)
  ]
}

function normalizePosition(position, fallbackY = 1.58) {
  if (Array.isArray(position) && position.length >= 3) {
    return [
      finiteOr(position[0], 0),
      finiteOr(position[1], fallbackY),
      finiteOr(position[2], 0)
    ]
  }

  if (Array.isArray(position) && position.length >= 2) {
    return [
      finiteOr(position[0], 0),
      fallbackY,
      finiteOr(position[1], 0)
    ]
  }

  return [0, fallbackY, 0]
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
