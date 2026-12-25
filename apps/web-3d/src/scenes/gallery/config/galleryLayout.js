const ASSET_ROOT = '/assets/models/gallery/compact-v1'
// Bump whenever a runtime GLB is replaced. Revision 6 Scroll 1 keeps the quiet
// continuous ceiling and rebuilt zone furniture, but replaces the life-size
// central figures with a low, double-sided shadow-scroll conservation case.
const ASSET_VERSION = '20260716-compact-v1-r6-scroll1'

function modelAsset(name) {
  return `${ASSET_ROOT}/${name}?v=${ASSET_VERSION}`
}

const sharedShell = Object.freeze({
  id: 'shell',
  label: 'Architecture shell',
  url: modelAsset('cloud-shadow-compact-shell-v1.glb'),
  required: true,
  maxBytes: 10 * 1024 * 1024
})

export const galleryAssetManifest = Object.freeze({
  id: 'cloud-shadow-compact-gallery-v1',
  version: ASSET_VERSION,
  ktx2TranscoderPath: '/assets/decoders/basis/',
  tiers: Object.freeze({
    desktop: Object.freeze({
      shell: sharedShell,
      details: Object.freeze({
        id: 'details',
        label: 'Architecture and exhibit details',
        url: modelAsset('cloud-shadow-compact-details-v1.glb'),
        required: false,
        maxBytes: 12 * 1024 * 1024
      }),
      hero: Object.freeze({
        id: 'hero',
        label: 'Hero shadow-puppet assets',
        url: modelAsset('cloud-shadow-compact-hero-v1.glb'),
        required: false,
        maxBytes: 6 * 1024 * 1024
      })
    }),
    mobile: Object.freeze({
      shell: sharedShell,
      details: Object.freeze({
        id: 'details',
        label: 'Simplified architecture and exhibit details',
        url: modelAsset('cloud-shadow-compact-details-mobile-v1.glb'),
        required: false,
        maxBytes: 4 * 1024 * 1024
      }),
      hero: Object.freeze({
        id: 'hero',
        label: 'Simplified hero shadow-puppet assets',
        url: modelAsset('cloud-shadow-compact-hero-mobile-v1.glb'),
        required: false,
        maxBytes: 2 * 1024 * 1024
      })
    })
  })
})

export const galleryBounds = Object.freeze({
  minX: -15.5,
  maxX: 15.5,
  minZ: -12.5,
  maxZ: 12.5
})

export const cameraSpawn = Object.freeze({
  position: Object.freeze([0, 1.65, 10.5]),
  yaw: 0,
  pitch: -0.035
})

export const mainGalleryPlayerProfile = Object.freeze({
  baseProfile: 'mainGallery',
  far: 75,
  walkSpeed: 2.4,
  acceleration: 12,
  damping: 14,
  bodyRadius: 0.45,
  interactionRadius: 3.2,
  guideDistance: 4.5,
  spawn: cameraSpawn
})

export const galleryLayout = Object.freeze({
  assetManifest: galleryAssetManifest,
  // Kept as a compatibility alias for tools that only understand one GLB.
  modelUrl: galleryAssetManifest.tiers.desktop.shell.url,
  preloadDistance: 7.5,
  activeDistance: 5.5,
  releaseDistance: 11.5,
  spawnNode: 'SPAWN_main_entry',
  forumNode: 'NAV_court',
  expectedContract: Object.freeze({
    spawn: 1,
    nav: 7,
    zones: 6,
    anchors: 24,
    collisionMin: 20,
    collisionMax: 28
  }),
  fallbackZones: Object.freeze([
    Object.freeze({ id: 'origin', label: 'Origin', center: [-10, 2.6, 6], size: [8, 5.2, 7] }),
    Object.freeze({ id: 'regions', label: 'Regions', center: [-11, 2.6, 0], size: [7, 5.2, 7] }),
    Object.freeze({ id: 'craft', label: 'Craft', center: [-10, 2.6, -6], size: [8, 5.2, 7] }),
    Object.freeze({ id: 'characters', label: 'Characters', center: [10, 2.6, -6], size: [8, 5.2, 7] }),
    Object.freeze({ id: 'heritage', label: 'Heritage', center: [11, 2.6, 0], size: [7, 5.2, 7] }),
    Object.freeze({ id: 'ai-lab', label: 'AI Lab', center: [10, 2.6, 6], size: [8, 5.2, 7] })
  ])
})

/**
 * Selects the runtime asset tier. Desktop remains the default; constrained
 * devices opt into the explicitly simplified detail and hero assets.
 */
export function selectGalleryAssetTier(hints = {}) {
  if (hints.preferredTier && galleryAssetManifest.tiers[hints.preferredTier]) {
    return hints.preferredTier
  }

  const browser = typeof window !== 'undefined'
  const width = finiteOr(hints.width, browser ? window.innerWidth : 1440)
  const deviceMemory = finiteOr(
    hints.deviceMemory,
    typeof navigator !== 'undefined' ? navigator.deviceMemory : 8
  )
  const saveData = hints.saveData ?? Boolean(
    typeof navigator !== 'undefined' && navigator.connection?.saveData
  )
  const coarsePointer = hints.coarsePointer ?? Boolean(
    browser && window.matchMedia?.('(pointer: coarse)').matches
  )

  return saveData || deviceMemory <= 4 || width <= 760 || (coarsePointer && width <= 1024)
    ? 'mobile'
    : 'desktop'
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
