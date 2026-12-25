import * as THREE from 'three'
import { createCollisionWorld } from './collision/createCollisionWorld'
import {
  cameraSpawn,
  galleryBounds,
  galleryLayout,
  mainGalleryPlayerProfile,
  selectGalleryAssetTier
} from './config/galleryLayout'
import { createHallPlayerRig } from '../../features/halls/shared/createHallPlayerRig'
import { resizeHallViewport } from '../../features/halls/shared/resizeHallViewport'
import { listGalleryZoneExhibits } from '../../features/gallery/api/galleryContent.api'
import { groupGalleryExhibitsBySlot } from '../../features/gallery/content/compactGallerySlots'
import { resolveCurrentGalleryZone } from '../../features/gallery/interaction/galleryInteractionState'
import { createDynamicExhibitLayer } from './objects/dynamicExhibits'
import { loadGalleryAssetBundle } from './model/loadGalleryModel'
import { disposeObject } from './utils/gallerySceneUtils'

const centerPointer = new THREE.Vector2(0, 0)
const BLENDER_SPEC_LUMINOUS_EFFICACY = 683
const MAX_GALLERY_DIRECTIONAL_INTENSITY = 5
const MAX_GALLERY_SPOT_INTENSITY = 2000
const GALLERY_EXPOSURE = Object.freeze({
  desktop: 1.12,
  mobile: 1.08
})
const MUSEUM_AMBIENT_INTENSITY = Object.freeze({
  desktop: 0.72,
  mobile: 0.64
})

export function createGalleryWorld(container, {
  sections = [],
  onScreenVideoStatus,
  onFocusExhibit,
  onSelectExhibit,
  onAutoCloseExhibit,
  onZoneChange,
  onPositionChange,
  onAssetProgress,
  onShellReady,
  onEnhancementsSettled,
  onAssetError
} = {}) {
  const scene = new THREE.Scene()
  const assetTier = selectGalleryAssetTier()
  scene.background = new THREE.Color(0x0e1111)
  scene.fog = new THREE.FogExp2(0x101211, 0.00105)

  const renderer = new THREE.WebGLRenderer({
    antialias: assetTier === 'desktop',
    alpha: false,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, assetTier === 'mobile' ? 1.2 : 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = GALLERY_EXPOSURE[assetTier]
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  container.appendChild(renderer.domElement)

  const world = new THREE.Group()
  world.name = 'Cloud Shadow compact gallery V1 world'
  scene.add(world)
  const loadingGround = addLoadingGround(world)
  onScreenVideoStatus?.({ status: 'disabled', url: '', hasVideo: false })

  let collisionWorld = createCollisionWorld({ bounds: galleryBounds, boxes: [] })
  const collisionProxy = {
    resolve(position, radius) {
      return collisionWorld.resolve(position, radius)
    }
  }

  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld: collisionProxy,
    profile: mainGalleryPlayerProfile,
    spawnPose: cameraSpawn,
    interactionTargets: [],
    targetSelection: 'manual',
    onInteract: () => selectActiveExhibit(),
    onActiveChange: (section) => {
      activeExhibit = section
      onFocusExhibit?.(section)
    }
  })
  const camera = player.camera

  const raycaster = new THREE.Raycaster()
  const clock = new THREE.Clock()
  const zoneState = new Map()
  let dynamicExhibits = null
  let modelRuntime = null
  const animationMixers = []
  let frameId = 0
  let activeExhibit = null
  let selectedExhibit = null
  let currentZone = null
  let paused = false
  let tabHidden = document.visibilityState === 'hidden'
  let resizeObserver = null
  let destroyed = false
  const lightBudget = { directional: 0, spot: 0 }

  loadGalleryAssetBundle({
    renderer,
    tier: assetTier,
    onProgress: onAssetProgress,
    onOptionalError: ({ asset, error, tier }) => {
      console.warn(`[CloudShadow] Optional ${asset.id} asset failed for ${tier}.`, error)
    }
  })
    .then((runtime) => {
      if (destroyed) {
        disposeObject(runtime.model)
        runtime.enhancements.then((entries) => {
          entries.forEach((entry) => entry.model && disposeObject(entry.model))
        })
        return
      }
      modelRuntime = runtime
      configureImportedModel(runtime.model, { tier: runtime.tier, lightBudget })
      world.add(runtime.model)
      addMuseumAmbient(scene, runtime.tier)
      if (!lightBudget.directional) {
        addFallbackGalleryLights(scene, runtime.tier)
        lightBudget.directional = 1
      }
      world.remove(loadingGround)
      disposeObject(loadingGround)
      collisionWorld = createCollisionWorld({
        bounds: galleryBounds,
        boxes: runtime.collisionBoxes
      })
      const spawn = runtime.getSpawnPose()
      player.setPose({
        position: spawn.position,
        yaw: spawn.yaw,
        pitch: spawn.pitch
      })
      dynamicExhibits = createDynamicExhibitLayer({ anchors: runtime.anchors })
      world.add(dynamicExhibits.group)
      seedCuratedExhibits(dynamicExhibits)
      player.setInteractionTargets(dynamicExhibits.getInteractionTargets())
      loadNearbyZones(camera.position)
      updateCurrentZone(camera.position)
      onShellReady?.({
        tier: runtime.tier,
        contractIssues: runtime.contractIssues,
        anchors: runtime.anchors.size,
        collisionBoxes: runtime.collisionBoxes.length
      })

      runtime.enhancements.then((entries) => {
        if (destroyed) {
          entries.forEach((entry) => entry.model && disposeObject(entry.model))
          return
        }

        entries.forEach((entry) => {
          if (!entry.model) return
          configureImportedModel(entry.model, { tier: runtime.tier, lightBudget })
          world.add(entry.model)
          startAssetAnimations(entry, animationMixers)
        })
        onEnhancementsSettled?.({
          tier: runtime.tier,
          loaded: entries.filter((entry) => entry.model).map((entry) => entry.asset.id),
          failed: entries.filter((entry) => entry.error).map((entry) => entry.asset.id)
        })
      })
    })
    .catch((error) => {
      console.warn('[CloudShadow] Failed to load gallery GLB.', error)
      onScreenVideoStatus?.({ status: 'error', error, hasVideo: false })
      onAssetError?.(error)
    })

  function resize() {
    resizeHallViewport(renderer, camera, container)
  }

  function handleVisibilityChange() {
    tabHidden = document.visibilityState === 'hidden'
    if (tabHidden) {
      player.setPaused(true)
      releasePointerLock()
      return
    }
    clock.getDelta()
    player.setPaused(paused)
    resize()
  }

  function selectActiveExhibit() {
    const target = player.getActiveTarget()
    if (!target) return false
    selectedExhibit = { ...target }
    onSelectExhibit?.(selectedExhibit)
    return true
  }

  function updateActiveExhibit() {
    if (paused) return
    if (!dynamicExhibits?.pickTargets?.length) {
      player.setActiveTarget(null)
      return
    }
    raycaster.setFromCamera(centerPointer, camera)
    const hits = raycaster.intersectObjects(dynamicExhibits.pickTargets, true)
    const hit = hits.find((item) => {
      const section = item.object.userData.section
      if (!section) return false
      return camera.position.distanceTo(new THREE.Vector3(...section.position)) <= section.interactionRadius
    })

    if (!hit) {
      player.setActiveTarget(null)
      return
    }
    const section = dynamicExhibits.getState(hit.object.userData.section.id) || hit.object.userData.section
    player.setActiveTarget({
      ...section,
      interactionType: 'exhibit'
    })
  }

  function updateCurrentZone(position) {
    if (!modelRuntime?.zones) return
    const nextZone = resolveCurrentGalleryZone(position, modelRuntime.zones, currentZone?.id)
    if (nextZone?.id === currentZone?.id) return
    currentZone = nextZone
    onZoneChange?.(nextZone ? createZonePresentation(nextZone.id, sections) : null)
  }

  function loadNearbyZones(position, force = false) {
    if (!modelRuntime || !dynamicExhibits) return
    const activeZones = new Set()

    modelRuntime.zones.forEach((zone, zoneId) => {
      const distance = distanceToZone(position, zone)
      if (distance <= zone.activeRadius) activeZones.add(zoneId)
      if (!force && distance > zone.preloadRadius) return
      loadZoneContent(zoneId)
    })

    dynamicExhibits.setActiveZones(activeZones)
  }

  function loadZoneContent(zoneId) {
    const current = zoneState.get(zoneId)
    if (current?.status === 'loading' || current?.status === 'loaded') return current.promise

    const promise = listGalleryZoneExhibits(zoneId)
      .then((exhibits) => {
        if (destroyed) return []
        if (
          activeExhibit?.zoneId === zoneId ||
          selectedExhibit?.zoneId === zoneId ||
          currentZone?.id === zoneId
        ) {
          clearInteractionState()
        }
        dynamicExhibits?.setZoneExhibits(zoneId, exhibits, { replace: true })
        player.setInteractionTargets(dynamicExhibits?.getInteractionTargets() || [])
        zoneState.set(zoneId, { status: 'loaded', exhibits })
        return exhibits
      })
      .catch((error) => {
        if (destroyed) return []
        console.warn(`[CloudShadow] Failed to load zone content: ${zoneId}`, error)
        zoneState.set(zoneId, { status: 'error', error })
        return []
      })

    zoneState.set(zoneId, { status: 'loading', promise })
    return promise
  }

  function render() {
    if (destroyed) return
    if (tabHidden) {
      frameId = requestAnimationFrame(render)
      return
    }

    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.getElapsedTime()

    if (!paused) player.update(delta)
    animationMixers.forEach((mixer) => mixer.update(delta))
    loadNearbyZones(camera.position)
    updateCurrentZone(camera.position)
    updateActiveExhibit()
    onPositionChange?.(camera.position)
    dynamicExhibits?.update(elapsed, activeExhibit?.id)

    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }

  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
  }
  render()

  return {
    setPaused(value) {
      paused = Boolean(value)
      player.setPaused(paused || tabHidden)
    },
    setMoveInput(input) {
      player.setMoveInput(input)
    },
    lookBy(deltaX, deltaY) {
      player.lookBy(deltaX, deltaY)
    },
    resetInput() {
      player.resetInput()
    },
    getPosition() {
      return player.getPosition()
    },
    interact() {
      return player.interact()
    },
    clearInteractionState() {
      clearInteractionState()
    },
    setWallMaterials() {
      // The main gallery uses backend-driven dynamic exhibit content instead of baked wall texture slots.
    },
    destroy() {
      clearInteractionState()
      destroyed = true
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      resizeObserver?.disconnect()
      player.destroy()
      dynamicExhibits?.destroy()
      animationMixers.forEach((mixer) => {
        mixer.stopAllAction()
        mixer.uncacheRoot(mixer.getRoot())
      })
      animationMixers.length = 0
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }

  function clearInteractionState({ clearZone = true } = {}) {
    player.resetInput()
    player.setActiveTarget(null)
    activeExhibit = null
    if (selectedExhibit) onAutoCloseExhibit?.({ ...selectedExhibit })
    selectedExhibit = null
    if (clearZone && currentZone) {
      currentZone = null
      onZoneChange?.(null)
    }
  }
}

function createZonePresentation(zoneId, sections = []) {
  const section = sections.find((item) => item?.id === zoneId) || {}
  const fallbackIndex = galleryLayout.fallbackZones.findIndex((zone) => zone.id === zoneId) + 1
  return {
    ...section,
    id: zoneId,
    zoneId,
    index: String(section.index || fallbackIndex || '').padStart(2, '0'),
    title: section.title || section.label || zoneId,
    englishTitle: section.englishTitle || section.label || zoneId,
    summary: section.summary || ''
  }
}

function seedCuratedExhibits(dynamicExhibits) {
  galleryLayout.fallbackZones.forEach(({ id }) => {
    // Render the safe local carrier copy immediately. Network-backed
    // records replace it per zone when available, but the visitor never sees
    // an empty frame while a missing API request waits for its timeout.
    const carriers = groupGalleryExhibitsBySlot(id, []).map((carrier) => ({
      ...carrier,
      media: { ...carrier.media, url: '' }
    }))
    dynamicExhibits.setZoneExhibits(id, carriers)
  })
}

function addLoadingGround(world) {
  const grid = new THREE.GridHelper(32, 16, 0x445056, 0x1d2426)
  grid.name = 'gallery loading scale grid'
  grid.position.y = 0.015
  grid.material.transparent = true
  grid.material.opacity = 0.18
  world.add(grid)
  return grid
}

function startAssetAnimations(entry, mixers) {
  const clips = Array.isArray(entry.gltf?.animations) ? entry.gltf.animations : []
  if (!clips.length) return
  const mixer = new THREE.AnimationMixer(entry.model)
  clips.forEach((clip) => {
    mixer.clipAction(clip).setLoop(THREE.LoopRepeat, Infinity).play()
  })
  mixers.push(mixer)
}

function configureImportedModel(model, { tier = 'desktop', lightBudget = { directional: 0, spot: 0 } } = {}) {
  const lightStats = { visible: 0, hidden: 0 }

  model.traverse((child) => {
    if (child.isLight) {
      configureImportedLight(child, { tier, lightBudget, lightStats })
      return
    }
    if (!child.isMesh) return
    child.frustumCulled = true
    if (isSemanticNode(child.name)) {
      child.visible = false
      return
    }
    child.castShadow = isOpaqueMaterial(child.material)
    child.receiveShadow = true
  })
  return lightStats
}

function configureImportedLight(light, { tier, lightBudget, lightStats }) {
  // Current exports use Blender's COMPAT lighting units. Older cached Shells
  // used SPEC, which multiplied the same authored rig by 683 and blew the
  // museum surfaces out to white. Normalize only those legacy values while
  // preserving the current Blender-authored light ratios.
  if (light.isDirectionalLight && light.intensity > MAX_GALLERY_DIRECTIONAL_INTENSITY) {
    light.intensity /= BLENDER_SPEC_LUMINOUS_EFFICACY
  } else if (light.isSpotLight && light.intensity > MAX_GALLERY_SPOT_INTENSITY) {
    light.intensity /= BLENDER_SPEC_LUMINOUS_EFFICACY
  }

  if (light.isDirectionalLight) {
    lightBudget.directional += 1
    light.visible = lightBudget.directional <= 1
    light.castShadow = light.visible
    if (light.shadow) {
      const mapSize = tier === 'mobile' ? 1024 : 2048
      light.shadow.mapSize.set(mapSize, mapSize)
      light.shadow.camera.left = -18
      light.shadow.camera.right = 18
      light.shadow.camera.top = 15
      light.shadow.camera.bottom = -15
      light.shadow.camera.near = 1
      light.shadow.camera.far = 42
      light.shadow.bias = -0.00025
      light.shadow.normalBias = 0.025
      light.shadow.camera.updateProjectionMatrix()
    }
  } else if (light.isSpotLight) {
    lightBudget.spot += 1
    light.visible = lightBudget.spot <= 8
    light.castShadow = false
    const name = String(light.name || '').toLowerCase()
    const authoredRange = name.includes('entry') ? 8.5 : name.includes('center') ? 10.5 : 11.5
    if (!Number.isFinite(light.distance) || light.distance <= 0 || light.distance > authoredRange) {
      light.distance = authoredRange
    }
    light.decay = 2
  } else {
    // The compact-gallery contract deliberately excludes exported point lights.
    light.visible = false
  }

  if (light.visible) lightStats.visible += 1
  else lightStats.hidden += 1
}

function addMuseumAmbient(scene, tier) {
  if (scene.getObjectByName('compact gallery museum ambient')) return
  // A bright museum reads through broad reflected light, not spotlights alone.
  // Keep both hemispheres warm-neutral so upward-facing exhibits and the
  // downward-facing ceiling soffits receive a quiet fill while authored spots
  // continue to provide hierarchy and contrast.
  const ambient = new THREE.HemisphereLight(
    0xfffaf2,
    0xaea092,
    MUSEUM_AMBIENT_INTENSITY[tier]
  )
  ambient.name = 'compact gallery museum ambient'
  scene.add(ambient)
}

function addFallbackGalleryLights(scene, tier) {
  if (scene.getObjectByName('compact gallery fallback light rig')) return
  const group = new THREE.Group()
  group.name = 'compact gallery fallback light rig'

  const key = new THREE.DirectionalLight(0xffe2bd, 1.55)
  key.name = 'RUNTIME_FALLBACK_main_directional'
  key.position.set(-8, 15, 10)
  key.target.position.set(0, 1.8, 0)
  key.castShadow = true
  const mapSize = tier === 'mobile' ? 1024 : 2048
  key.shadow.mapSize.set(mapSize, mapSize)
  key.shadow.camera.left = -18
  key.shadow.camera.right = 18
  key.shadow.camera.top = 15
  key.shadow.camera.bottom = -15
  key.shadow.camera.near = 1
  key.shadow.camera.far = 42
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.025

  group.add(key, key.target)
  scene.add(group)
}

function isSemanticNode(name = '') {
  return /^(?:ANCHOR_|ZONE_|SPAWN_|NAV_|COLLISION_)/.test(name)
}

function distanceToZone(position, zone) {
  const box = zone.box
  const dx = position.x < box.min.x ? box.min.x - position.x : position.x > box.max.x ? position.x - box.max.x : 0
  const dz = position.z < box.min.z ? box.min.z - position.z : position.z > box.max.z ? position.z - box.max.z : 0
  return Math.hypot(dx, dz)
}

function releasePointerLock() {
  if (document.pointerLockElement) {
    document.exitPointerLock?.()
  }
}

function isOpaqueMaterial(material) {
  const materials = Array.isArray(material) ? material : [material]
  return materials.some((item) => !item?.transparent || item.opacity > 0.45)
}
