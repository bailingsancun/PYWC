import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {
  cameraSpawn,
  galleryAssetManifest,
  galleryLayout,
  selectGalleryAssetTier
} from '../config/galleryLayout'

const MODEL_NAMES = {
  shell: 'Cloud Shadow compact gallery shell',
  details: 'Cloud Shadow compact gallery details',
  hero: 'Cloud Shadow compact gallery hero assets'
}

/**
 * Loads the mandatory shell first and starts the optional details/hero loads
 * only after the gallery contract is available. Optional failures are exposed
 * to the caller and never make the walkable shell unusable.
 */
export async function loadGalleryAssetBundle({
  renderer,
  manifest = galleryAssetManifest,
  tier: requestedTier,
  onProgress,
  onOptionalError
} = {}) {
  const tier = selectGalleryAssetTier({ preferredTier: requestedTier })
  const assets = manifest.tiers[tier] || manifest.tiers.desktop
  const loaderRuntime = createConfiguredLoader({ renderer, manifest })

  try {
    const shellGltf = await loadAsset(loaderRuntime.loader, assets.shell, onProgress)
    const shell = createGalleryRuntime(shellGltf, assets.shell)
    const optionalAssets = [assets.details, assets.hero].filter(Boolean)
    const enhancements = Promise.all(optionalAssets.map(async (asset) => {
      try {
        const gltf = await loadAsset(loaderRuntime.loader, asset, onProgress)
        const model = gltf.scene
        model.name = MODEL_NAMES[asset.id] || `Cloud Shadow compact gallery ${asset.id}`
        model.userData.galleryAssetId = asset.id
        model.userData.galleryAssetTier = tier
        model.updateMatrixWorld(true)
        return { asset, gltf, model, error: null }
      } catch (error) {
        onOptionalError?.({ asset, error, tier })
        return { asset, gltf: null, model: null, error }
      }
    })).finally(() => loaderRuntime.dispose())

    return {
      ...shell,
      tier,
      manifest,
      enhancements
    }
  } catch (error) {
    loaderRuntime.dispose()
    throw error
  }
}

/**
 * Compatibility loader for QA tools that still pass one GLB URL. New runtime
 * code should use loadGalleryAssetBundle so the shell can reveal first.
 */
export async function loadGalleryModel(input = galleryLayout.modelUrl, options = {}) {
  const descriptor = typeof input === 'string'
    ? { id: 'shell', label: 'Gallery model', url: input, required: true }
    : input
  const loaderRuntime = createConfiguredLoader({
    renderer: options.renderer,
    manifest: options.manifest || galleryAssetManifest
  })

  try {
    const gltf = await loadAsset(loaderRuntime.loader, descriptor, options.onProgress)
    return createGalleryRuntime(gltf, descriptor)
  } finally {
    loaderRuntime.dispose()
  }
}

function createConfiguredLoader({ renderer, manifest }) {
  const manager = new THREE.LoadingManager()
  const loader = new GLTFLoader(manager)
  loader.setMeshoptDecoder(MeshoptDecoder)

  let ktx2Loader = null
  if (renderer) {
    ktx2Loader = new KTX2Loader(manager)
      .setTranscoderPath(manifest.ktx2TranscoderPath)
      .detectSupport(renderer)
    loader.setKTX2Loader(ktx2Loader)
  }

  let disposed = false
  return {
    loader,
    dispose() {
      if (disposed) return
      disposed = true
      ktx2Loader?.dispose()
    }
  }
}

async function loadAsset(loader, asset, onProgress) {
  if (!asset?.url) throw new Error('Gallery asset URL is required.')
  onProgress?.(createProgressRecord(asset, 0, 0, 0, 'loading'))

  try {
    const gltf = await loader.loadAsync(asset.url, (event) => {
      const loaded = Number(event.loaded) || 0
      const reportedTotal = Number(event.total) || 0
      const estimatedTotal = reportedTotal || Number(asset.maxBytes) || 0
      const ratio = estimatedTotal > 0 ? Math.min(loaded / estimatedTotal, 0.98) : 0
      onProgress?.(createProgressRecord(asset, loaded, estimatedTotal, ratio, 'loading'))
    })
    onProgress?.(createProgressRecord(asset, Number(asset.maxBytes) || 0, Number(asset.maxBytes) || 0, 1, 'loaded'))
    return gltf
  } catch (error) {
    onProgress?.({ ...createProgressRecord(asset, 0, Number(asset.maxBytes) || 0, 0, 'error'), error })
    throw error
  }
}

function createProgressRecord(asset, loaded, total, ratio, status) {
  return {
    assetId: asset.id,
    label: asset.label || asset.id,
    required: Boolean(asset.required),
    loaded,
    total,
    ratio,
    status
  }
}

function createGalleryRuntime(gltf, asset) {
  const model = gltf.scene
  model.name = MODEL_NAMES.shell
  model.userData.galleryAssetId = asset.id || 'shell'
  model.updateMatrixWorld(true)

  const anchors = new Map()
  const zones = new Map()
  const navPoints = new Map()
  const collisionBoxes = []
  const duplicateNames = []
  const fallbackZoneIds = []

  model.traverse((object) => {
    const name = object.name || ''

    if (name.startsWith('ANCHOR_')) {
      if (anchors.has(name)) duplicateNames.push(name)
      else anchors.set(name, createAnchorRecord(object))
      object.visible = false
      return
    }

    if (name.startsWith('ZONE_')) {
      const zone = createZoneRecord(object)
      if (!zone.box.isEmpty()) zones.set(zone.id, zone)
      object.visible = false
      return
    }

    if (name.startsWith('SPAWN_') || name.startsWith('NAV_')) {
      if (navPoints.has(name)) duplicateNames.push(name)
      else navPoints.set(name, createNavRecord(object))
      object.visible = false
      return
    }

    if (name.startsWith('COLLISION_')) {
      const box = new THREE.Box3().setFromObject(object)
      if (!box.isEmpty()) {
        collisionBoxes.push({
          id: name,
          minX: box.min.x,
          maxX: box.max.x,
          minY: box.min.y,
          maxY: box.max.y,
          minZ: box.min.z,
          maxZ: box.max.z
        })
      }
      object.visible = false
    }
  })

  galleryLayout.fallbackZones.forEach((zone) => {
    if (zones.has(zone.id)) return
    fallbackZoneIds.push(zone.id)
    zones.set(zone.id, createFallbackZoneRecord(zone))
  })

  const contractIssues = validateRuntimeContract({
    anchors,
    zones,
    navPoints,
    collisionBoxes,
    duplicateNames,
    fallbackZoneIds
  })
  if (contractIssues.length) {
    console.warn('[CloudShadow] Compact gallery contract warnings.', contractIssues)
  }

  return {
    asset,
    gltf,
    model,
    anchors,
    zones,
    navPoints,
    collisionBoxes,
    contractIssues,
    getSpawnPose() {
      return navPoints.get(galleryLayout.spawnNode) || {
        position: new THREE.Vector3(...cameraSpawn.position),
        yaw: cameraSpawn.yaw,
        pitch: cameraSpawn.pitch
      }
    }
  }
}

function createAnchorRecord(object) {
  return {
    id: object.name,
    object,
    zoneId: normalizeZoneId(object.userData.zoneId || getZoneIdFromAnchorName(object.name)),
    slotType: object.userData.slotType || getSlotTypeFromAnchorName(object.name),
    slotIndex: finiteNumber(object.userData.slotIndex, getSlotIndexFromAnchorName(object.name)),
    contentGroup: object.userData.contentGroup || object.userData.zoneId || getZoneIdFromAnchorName(object.name),
    interactionRadius: finiteNumber(object.userData.interactionRadius, mainInteractionRadius()),
    position: object.getWorldPosition(new THREE.Vector3()),
    quaternion: object.getWorldQuaternion(new THREE.Quaternion())
  }
}

function createZoneRecord(object) {
  const box = new THREE.Box3().setFromObject(object)
  if (box.isEmpty()) {
    const size = normalizeVector3(object.userData.size || object.userData.zoneSize)
    if (size) {
      const center = object.getWorldPosition(new THREE.Vector3())
      const half = size.multiplyScalar(0.5)
      box.set(center.clone().sub(half), center.clone().add(half))
    }
  }

  return {
    id: getZoneId(object),
    object,
    box,
    center: box.isEmpty()
      ? object.getWorldPosition(new THREE.Vector3())
      : box.getCenter(new THREE.Vector3()),
    preloadRadius: finiteNumber(object.userData.preloadRadius, galleryLayout.preloadDistance),
    activeRadius: finiteNumber(object.userData.activeRadius, galleryLayout.activeDistance),
    releaseRadius: finiteNumber(object.userData.releaseRadius, galleryLayout.releaseDistance)
  }
}

function createNavRecord(object) {
  return {
    id: object.name,
    object,
    position: object.getWorldPosition(new THREE.Vector3()),
    yaw: finiteNumber(object.userData.yaw, object.rotation.y),
    pitch: finiteNumber(object.userData.pitch, -0.04),
    navType: object.userData.navType || (object.name.startsWith('SPAWN_') ? 'spawn' : 'nav')
  }
}

function createFallbackZoneRecord(zone) {
  const center = new THREE.Vector3(...zone.center)
  const half = new THREE.Vector3(zone.size[0] / 2, zone.size[1] / 2, zone.size[2] / 2)
  return {
    id: zone.id,
    label: zone.label,
    center,
    box: new THREE.Box3(center.clone().sub(half), center.clone().add(half)),
    preloadRadius: galleryLayout.preloadDistance,
    activeRadius: galleryLayout.activeDistance,
    releaseRadius: galleryLayout.releaseDistance,
    fallback: true
  }
}

function validateRuntimeContract({ anchors, zones, navPoints, collisionBoxes, duplicateNames, fallbackZoneIds }) {
  const expected = galleryLayout.expectedContract
  const spawnCount = Array.from(navPoints.keys()).filter((name) => name.startsWith('SPAWN_')).length
  const navCount = Array.from(navPoints.keys()).filter((name) => name.startsWith('NAV_')).length
  const issues = []

  if (spawnCount !== expected.spawn) issues.push(`Expected ${expected.spawn} SPAWN node; found ${spawnCount}.`)
  if (navCount !== expected.nav) issues.push(`Expected ${expected.nav} NAV nodes; found ${navCount}.`)
  if (zones.size !== expected.zones) issues.push(`Expected ${expected.zones} zones; found ${zones.size}.`)
  if (anchors.size !== expected.anchors) issues.push(`Expected ${expected.anchors} anchors; found ${anchors.size}.`)
  if (collisionBoxes.length < expected.collisionMin || collisionBoxes.length > expected.collisionMax) {
    issues.push(`Expected ${expected.collisionMin}-${expected.collisionMax} collision boxes; found ${collisionBoxes.length}.`)
  }
  if (duplicateNames.length) issues.push(`Duplicate contract names: ${[...new Set(duplicateNames)].join(', ')}.`)
  if (fallbackZoneIds.length) issues.push(`Missing GLB zones replaced at runtime: ${fallbackZoneIds.join(', ')}.`)

  anchors.forEach((anchor) => {
    const missing = ['zoneId', 'slotType', 'contentGroup'].filter((key) => !anchor[key])
    if (!Number.isFinite(anchor.slotIndex)) missing.push('slotIndex')
    if (!Number.isFinite(anchor.interactionRadius)) missing.push('interactionRadius')
    if (missing.length) issues.push(`${anchor.id} is missing ${missing.join(', ')}.`)
  })

  return issues
}

function getZoneId(object) {
  return normalizeZoneId(object.userData.zoneId || object.name.replace(/^ZONE_/, ''))
}

function getZoneIdFromAnchorName(name = '') {
  const id = String(name).replace(/^ANCHOR_/, '').split('_')[0]
  return id === 'ai' ? 'ai-lab' : id
}

function getSlotTypeFromAnchorName(name = '') {
  const parts = String(name).replace(/^ANCHOR_/, '').split('_')
  return parts.slice(1, -1).join('_') || 'exhibit'
}

function getSlotIndexFromAnchorName(name = '') {
  const value = Number(String(name).split('_').at(-1))
  return Number.isFinite(value) ? value : 1
}

function normalizeZoneId(value = '') {
  return String(value).replace(/_/g, '-').toLowerCase()
}

function normalizeVector3(value) {
  if (Array.isArray(value) && value.length >= 3) {
    const vector = new THREE.Vector3(Number(value[0]), Number(value[1]), Number(value[2]))
    return Number.isFinite(vector.x + vector.y + vector.z) ? vector : null
  }
  if (value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)) {
    return new THREE.Vector3(value.x, value.y, value.z)
  }
  return null
}

function mainInteractionRadius() {
  return 3.2
}

function finiteNumber(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}
