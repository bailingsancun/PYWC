import assert from 'node:assert/strict'
import test from 'node:test'
import {
  resolveCurrentGalleryZone,
  resolveGalleryHudSubject,
  resolveGalleryJoystickInput,
  shouldEnableGalleryTouchControls
} from '../src/features/gallery/interaction/galleryInteractionState.js'
import { groupGalleryExhibitsBySlot } from '../src/features/gallery/content/compactGallerySlots.js'
import { createHallPlayerRig } from '../src/features/halls/shared/createHallPlayerRig.js'

const zones = new Map([
  ['origin', {
    id: 'origin',
    center: { x: 0, z: 0 },
    box: { min: { x: -4, z: -3 }, max: { x: 4, z: 3 } }
  }],
  ['regions', {
    id: 'regions',
    center: { x: 8, z: 0 },
    box: { min: { x: 5, z: -3 }, max: { x: 11, z: 3 } }
  }]
])

test('zone resolution keeps the current zone through the 0.5 metre exit hysteresis', () => {
  assert.equal(resolveCurrentGalleryZone({ x: 4.4, z: 0 }, zones, 'origin')?.id, 'origin')
  assert.equal(resolveCurrentGalleryZone({ x: 4.6, z: 0 }, zones, 'origin'), null)
  assert.equal(resolveCurrentGalleryZone({ x: 5.1, z: 0 }, zones, 'origin')?.id, 'regions')
})

test('HUD state prioritises selected exhibit, focus, current zone, then entry', () => {
  const selected = { id: 'selected' }
  const focused = { id: 'focused' }
  const zone = { id: 'origin' }
  assert.deepEqual(resolveGalleryHudSubject({ selectedExhibit: selected, focusedExhibit: focused, currentZone: zone }), {
    type: 'selected-exhibit', value: selected
  })
  assert.equal(resolveGalleryHudSubject({ focusedExhibit: focused, currentZone: zone }).type, 'focused-exhibit')
  assert.equal(resolveGalleryHudSubject({ currentZone: zone }).type, 'zone')
  assert.equal(resolveGalleryHudSubject().type, 'entry')
})

test('joystick applies a 12 percent dead zone and preserves analogue magnitude', () => {
  assert.deepEqual(resolveGalleryJoystickInput(5, 0, 100), {
    forward: 0, right: 0, knobX: 0, knobY: 0
  })
  const halfRight = resolveGalleryJoystickInput(56, 0, 100)
  assert.ok(Math.abs(halfRight.right - 0.5) < 0.0001)
  assert.equal(halfRight.forward, 0)
  const fullForward = resolveGalleryJoystickInput(0, -160, 100)
  assert.equal(fullForward.forward, 1)
  assert.equal(fullForward.right, 0)
})

test('touch controls enable for coarse pointers or viewports at most 1024px wide', () => {
  assert.equal(shouldEnableGalleryTouchControls({ width: 1440, coarsePointer: false }), false)
  assert.equal(shouldEnableGalleryTouchControls({ width: 1024, coarsePointer: false }), true)
  assert.equal(shouldEnableGalleryTouchControls({ width: 1440, coarsePointer: true }), true)
})

test('physical carrier labels preserve the curated backend title and keep slot names as categories', () => {
  const carriers = groupGalleryExhibitsBySlot('regions', [{
    id: 'regional-beijing',
    slotId: 'ANCHOR_regions_map_001',
    title: '北京皮影流派',
    summary: '后端策展记录',
    media: { kind: 'image', url: '/beijing.png' }
  }])
  const mapCarrier = carriers.find((carrier) => carrier.slotId === 'ANCHOR_regions_map_001')
  assert.equal(mapCarrier.title, '北京皮影流派')
  assert.equal(mapCarrier.collectionTitle, 'Regional Map')
  assert.equal(mapCarrier.items[0].title, '北京皮影流派')
})

test('manual player targets and external movement reset without affecting desktop defaults', () => {
  const previousWindow = globalThis.window
  const previousDocument = globalThis.document
  const windowTarget = createEventTarget()
  const documentTarget = Object.assign(createEventTarget(), {
    visibilityState: 'visible',
    pointerLockElement: null,
    exitPointerLock() {}
  })
  const domElement = Object.assign(createEventTarget(), {
    setPointerCapture() {},
    releasePointerCapture() {},
    requestPointerLock() {}
  })
  globalThis.window = windowTarget
  globalThis.document = documentTarget

  let interactions = 0
  const target = {
    id: 'origin-overview',
    interactionType: 'exhibit',
    position: [0, 1.62, 0],
    interactionRadius: 3
  }
  const rig = createHallPlayerRig({
    domElement,
    collisionWorld: { resolve: (position) => position },
    profile: {
      baseProfile: 'mainGallery',
      spawn: { position: [0, 1.62, 2], yaw: 0, pitch: 0 }
    },
    interactionTargets: [target],
    targetSelection: 'manual',
    onInteract: () => { interactions += 1 }
  })

  try {
    rig.update(0.05)
    assert.equal(rig.getActiveTarget(), null)
    rig.setActiveTarget(target)
    assert.equal(rig.interact(), true)
    assert.equal(interactions, 1)

    const beforeMove = rig.getPosition()
    rig.setMoveInput({ forward: 1, right: 0 })
    rig.update(0.05)
    const afterMove = rig.getPosition()
    assert.ok(afterMove.distanceTo(beforeMove) > 0)

    rig.resetInput()
    rig.update(0.05)
    assert.ok(rig.getPosition().distanceTo(afterMove) < 0.000001)
  } finally {
    rig.destroy()
    globalThis.window = previousWindow
    globalThis.document = previousDocument
  }
})

function createEventTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(listener)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    dispatchEvent(event) {
      listeners.get(event.type)?.forEach((listener) => listener(event))
    }
  }
}
