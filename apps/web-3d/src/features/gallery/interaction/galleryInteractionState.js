export const GALLERY_ZONE_EXIT_HYSTERESIS = 0.5
export const GALLERY_JOYSTICK_DEAD_ZONE = 0.12

export function resolveCurrentGalleryZone(
  position,
  zones,
  currentZoneId = '',
  exitHysteresis = GALLERY_ZONE_EXIT_HYSTERESIS
) {
  if (!position || !zones) return null
  const entries = zones instanceof Map ? Array.from(zones.values()) : Array.from(zones)
  const current = entries.find((zone) => zone?.id === currentZoneId)

  if (current && containsHorizontalPoint(current.box, position, Math.max(0, exitHysteresis))) {
    return current
  }

  const candidates = entries.filter((zone) => containsHorizontalPoint(zone?.box, position, 0))
  if (!candidates.length) return null

  return candidates.reduce((nearest, zone) => (
    horizontalDistanceSquared(position, zoneCenter(zone)) < horizontalDistanceSquared(position, zoneCenter(nearest))
      ? zone
      : nearest
  ))
}

export function resolveGalleryHudSubject({
  selectedExhibit = null,
  focusedExhibit = null,
  currentZone = null
} = {}) {
  if (selectedExhibit) return { type: 'selected-exhibit', value: selectedExhibit }
  if (focusedExhibit) return { type: 'focused-exhibit', value: focusedExhibit }
  if (currentZone) return { type: 'zone', value: currentZone }
  return { type: 'entry', value: null }
}

export function resolveGalleryJoystickInput(
  deltaX,
  deltaY,
  radius,
  deadZone = GALLERY_JOYSTICK_DEAD_ZONE
) {
  const safeRadius = Math.max(1, finiteOr(radius, 1))
  const x = finiteOr(deltaX, 0)
  const y = finiteOr(deltaY, 0)
  const distance = Math.hypot(x, y)
  const normalizedDistance = Math.min(distance / safeRadius, 1)
  const safeDeadZone = clamp(finiteOr(deadZone, GALLERY_JOYSTICK_DEAD_ZONE), 0, 0.95)

  if (distance <= 0 || normalizedDistance <= safeDeadZone) {
    return { forward: 0, right: 0, knobX: 0, knobY: 0 }
  }

  const magnitude = clamp((normalizedDistance - safeDeadZone) / (1 - safeDeadZone), 0, 1)
  const unitX = x / distance
  const unitY = y / distance

  return {
    forward: normalizeSignedZero(-unitY * magnitude),
    right: normalizeSignedZero(unitX * magnitude),
    knobX: unitX * normalizedDistance * safeRadius,
    knobY: unitY * normalizedDistance * safeRadius
  }
}

export function shouldEnableGalleryTouchControls({ width, coarsePointer } = {}) {
  return Boolean(coarsePointer) || finiteOr(width, Number.POSITIVE_INFINITY) <= 1024
}

function containsHorizontalPoint(box, position, margin) {
  if (!box?.min || !box?.max) return false
  return (
    finiteOr(position.x, Number.NaN) >= finiteOr(box.min.x, Number.POSITIVE_INFINITY) - margin &&
    finiteOr(position.x, Number.NaN) <= finiteOr(box.max.x, Number.NEGATIVE_INFINITY) + margin &&
    finiteOr(position.z, Number.NaN) >= finiteOr(box.min.z, Number.POSITIVE_INFINITY) - margin &&
    finiteOr(position.z, Number.NaN) <= finiteOr(box.max.z, Number.NEGATIVE_INFINITY) + margin
  )
}

function zoneCenter(zone) {
  if (zone?.center) return zone.center
  const box = zone?.box
  return {
    x: (finiteOr(box?.min?.x, 0) + finiteOr(box?.max?.x, 0)) / 2,
    z: (finiteOr(box?.min?.z, 0) + finiteOr(box?.max?.z, 0)) / 2
  }
}

function horizontalDistanceSquared(position, target) {
  const dx = finiteOr(position?.x, 0) - finiteOr(target?.x, 0)
  const dz = finiteOr(position?.z, 0) - finiteOr(target?.z, 0)
  return dx * dx + dz * dz
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function normalizeSignedZero(value) {
  return Object.is(value, -0) ? 0 : value
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
