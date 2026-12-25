import * as THREE from 'three'
import { createWallGalleryGuidePosition, createWallGalleryTargetPosition } from '../../shared/hallCameraPresets'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const GOLD = 0xf4c76f
const CYAN = 0x93efe5
const RED = 0xd84a35
const GREEN = 0x66bb6a
const BLUE = 0x42a5f5

const craftProfileName = 'craftGallery'
const craftWallGuidePosition = (options) => createWallGalleryGuidePosition({ preset: craftProfileName, ...options })
const craftWallTargetPosition = (options) => createWallGalleryTargetPosition({ preset: craftProfileName, ...options })

const wallPanelLayouts = [
  { stepId: 'select', side: 'left', position: [-14.55, 2.45, 8.6], targetPosition: craftWallTargetPosition({ wallX: -14.55, z: 8.6 }), rotation: Math.PI / 2, color: GOLD },
  { stepId: 'prep', side: 'left', position: [-14.55, 2.45, 3.9], targetPosition: craftWallTargetPosition({ wallX: -14.55, z: 3.9 }), rotation: Math.PI / 2, color: CYAN },
  { stepId: 'draft', side: 'left', position: [-14.55, 2.45, -0.8], targetPosition: craftWallTargetPosition({ wallX: -14.55, z: -0.8 }), rotation: Math.PI / 2, color: GOLD },
  { stepId: 'transfer', side: 'left', position: [-14.55, 2.45, -5.5], targetPosition: craftWallTargetPosition({ wallX: -14.55, z: -5.5 }), rotation: Math.PI / 2, color: CYAN },
  { stepId: 'carve', side: 'right', position: [14.55, 2.45, -5.5], targetPosition: craftWallTargetPosition({ wallX: 14.55, z: -5.5 }), rotation: -Math.PI / 2, color: GOLD },
  { stepId: 'paint', side: 'right', position: [14.55, 2.45, -0.8], targetPosition: craftWallTargetPosition({ wallX: 14.55, z: -0.8 }), rotation: -Math.PI / 2, color: RED },
  { stepId: 'finish', side: 'right', position: [14.55, 2.45, 3.9], targetPosition: craftWallTargetPosition({ wallX: 14.55, z: 3.9 }), rotation: -Math.PI / 2, color: CYAN },
  { stepId: 'assemble', side: 'right', position: [14.55, 2.45, 8.6], targetPosition: craftWallTargetPosition({ wallX: 14.55, z: 8.6 }), rotation: -Math.PI / 2, color: GOLD }
]

const wallPanelLayoutByStep = Object.fromEntries(wallPanelLayouts.map((layout) => [layout.stepId, layout]))

const routePoints = [
  [0, 11.6],
  [craftWallGuidePosition({ wallX: -14.55, z: 8.6 })[0], 8.6],
  [craftWallGuidePosition({ wallX: -14.55, z: 3.9 })[0], 3.9],
  [craftWallGuidePosition({ wallX: -14.55, z: -0.8 })[0], -0.8],
  [craftWallGuidePosition({ wallX: -14.55, z: -5.5 })[0], -5.5],
  [0, -8.8],
  [craftWallGuidePosition({ wallX: 14.55, z: -5.5 })[0], -5.5],
  [craftWallGuidePosition({ wallX: 14.55, z: -0.8 })[0], -0.8],
  [craftWallGuidePosition({ wallX: 14.55, z: 3.9 })[0], 3.9],
  [craftWallGuidePosition({ wallX: 14.55, z: 8.6 })[0], 8.6],
  [0, 0]
]

const loader = new THREE.TextureLoader()
loader.setCrossOrigin('anonymous')

export function createCraftHallWorld(container, {
  steps = [],
  materialsByStep = {},
  onActiveChange,
  onInteract
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050403)
  scene.fog = new THREE.FogExp2(0x090604, 0.026)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  container.appendChild(renderer.domElement)

  const world = new THREE.Group()
  const dynamic = new THREE.Group()
  scene.add(world)

  const shell = createWorkshopShell()
  const craftTable = createCraftTable()
  const craftRoute = createCraftRoute()
  world.add(shell, craftRoute, craftTable, dynamic)

  const ambient = new THREE.HemisphereLight(0xf8ead2, 0x120806, 0.86)
  const key = new THREE.PointLight(0xf4c76f, 30, 34, 1.35)
  key.position.set(0, 5.2, 6.6)
  const tableLight = new THREE.PointLight(0x93efe5, 18, 22, 1.6)
  tableLight.position.set(0, 1.9, 0)
  const backLight = new THREE.SpotLight(0xf4c76f, 22, 34, Math.PI * 0.2, 0.7, 1.2)
  backLight.position.set(0, 4.5, 11.4)
  backLight.target.position.set(0, 0.8, -9.2)
  scene.add(ambient, key, tableLight, backLight, backLight.target)

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -14.8,
      maxX: 14.8,
      minZ: -13.8,
      maxZ: 14.8
    },
    obstacles: [
      { x: 0, z: 0, radius: 2.35 }
    ]
  })

  let targets = []
  let activeTarget = null
  let paused = false
  let tabHidden = document.visibilityState === 'hidden'
  let frameId = 0
  let stationGroup = null
  let currentSteps = Array.isArray(steps) ? steps : []
  let currentMaterialsByStep = materialsByStep || {}

  const playerProfile = getHallPlayerProfile(craftProfileName)
  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld,
    profile: playerProfile,
    spawnPose: playerProfile.spawn,
    interactionTargets: [],
    onActiveChange: handleActiveTargetChange,
    onInteract: (target) => {
      if (target) onInteract?.(target)
    }
  })
  const camera = player.camera

  function registerTarget(target) {
    targets.push(target)
  }

  function handleActiveTargetChange(target) {
    activeTarget = target
    onActiveChange?.(target)
  }

  function rebuildStations() {
    targets = [{
      id: 'craft-core',
      interactionType: 'craft-core',
      title: '工艺光桌',
      prompt: '查看工艺总览',
      position: [0, 0],
      interactionRadius: 3.0
    }]
    if (stationGroup) {
      dynamic.remove(stationGroup)
      disposeObject(stationGroup)
    }
    activeTarget = null
    onActiveChange?.(null)
    stationGroup = createCraftGalleryWall(currentSteps, currentMaterialsByStep, registerTarget)
    dynamic.add(stationGroup)
    player.setInteractionTargets(targets)
  }

  function resize() {
    resizeHallViewport(renderer, camera, container)
  }

  function releasePointerLock() {
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock?.()
    }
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

  const clock = new THREE.Clock()
  function render() {
    if (tabHidden) {
      frameId = requestAnimationFrame(render)
      return
    }
    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.getElapsedTime()
    if (!paused) player.update(delta)
    shell.userData.update?.(elapsed)
    craftRoute.userData.update?.(elapsed, activeTarget)
    craftTable.userData.update?.(elapsed, camera, activeTarget)
    dynamic.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }

  rebuildStations()
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  render()

  return {
    updateSteps(nextSteps = []) {
      currentSteps = Array.isArray(nextSteps) && nextSteps.length ? nextSteps : currentSteps
      rebuildStations()
    },
    updateMaterials(nextMaterialsByStep = {}) {
      currentMaterialsByStep = nextMaterialsByStep || {}
      rebuildStations()
    },
    focusGuideStop(stop = {}) {
      if (Array.isArray(stop.position)) {
        player.focusPose({
          position: stop.position,
          yaw: Number.isFinite(stop.yaw) ? stop.yaw : playerProfile.spawn.yaw,
          pitch: Number.isFinite(stop.pitch) ? stop.pitch : playerProfile.spawn.pitch
        })
      }
    },
    setPaused(value) {
      paused = Boolean(value)
      player.setPaused(paused || tabHidden)
      if (paused) releasePointerLock()
    },
    destroy() {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      player.destroy()
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

function createWorkshopShell() {
  const group = new THREE.Group()
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('wall'),
    color: 0xb49d78,
    roughness: 0.88,
    metalness: 0.03
  })
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('floor'),
    color: 0x4d2a17,
    roughness: 0.74,
    metalness: 0.08
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 31), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.34
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.8), wallMaterial)
  backWall.position.set(0, 2.15, -14.2)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.8), wallMaterial.clone())
  leftWall.position.set(-15.2, 2.15, 0)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.8), wallMaterial.clone())
  rightWall.position.set(15.2, 2.15, 0)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshStandardMaterial({ color: 0x25170f, roughness: 0.82, metalness: 0.02 })
  )
  ceiling.position.set(0, 6.1, 0)
  ceiling.rotation.x = Math.PI / 2
  group.add(ceiling)

  const beamMaterial = new THREE.MeshStandardMaterial({ color: 0x1f120a, roughness: 0.7, metalness: 0.04 })
  for (let i = 0; i < 9; i += 1) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(30, 0.15, 0.18), beamMaterial)
    beam.position.set(0, 5.76, -12.2 + i * 3.05)
    group.add(beam)
  }

  const dust = createDustField()
  group.add(dust)
  group.userData.update = (elapsed) => dust.userData.update?.(elapsed)
  return group
}

function createCraftRoute() {
  const group = new THREE.Group()
  const segments = []
  for (let i = 0; i < routePoints.length - 1; i += 1) {
    const color = i % 2 ? CYAN : GOLD
    const segment = createRouteSegment(routePoints[i], routePoints[i + 1], color)
    group.add(segment)
    segments.push(segment)
  }
  const hub = new THREE.Mesh(
    new THREE.RingGeometry(3.9, 3.96, 160),
    new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  hub.rotation.x = -Math.PI / 2
  hub.position.y = -1.245
  group.add(hub)

  const stationDots = wallPanelLayouts.map((layout, index) => {
    const dot = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.47, 48),
      new THREE.MeshBasicMaterial({
        color: layout.color,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    dot.rotation.x = -Math.PI / 2
    dot.position.set(layout.targetPosition[0], -1.235, layout.targetPosition[1])
    dot.userData.index = index
    group.add(dot)
    return dot
  })

  group.userData.update = (elapsed, activeTarget) => {
    hub.rotation.z = elapsed * 0.08
    hub.material.opacity = 0.1 + Math.sin(elapsed * 0.8) * 0.025
    segments.forEach((segment, index) => {
      const wave = 0.5 + Math.sin(elapsed * 1.4 - index * 0.45) * 0.5
      segment.material.opacity = 0.06 + wave * 0.045
      segment.scale.z = 0.78 + wave * 0.22
    })
    stationDots.forEach((dot) => {
      const active = activeTarget?.position && Math.hypot(activeTarget.position[0] - dot.position.x, activeTarget.position[1] - dot.position.z) < 0.1
      dot.rotation.z = elapsed * (active ? 0.7 : 0.24)
      dot.material.opacity = active ? 0.4 + Math.sin(elapsed * 2.4) * 0.08 : 0.18 + Math.sin(elapsed + dot.userData.index) * 0.04
      dot.scale.setScalar(active ? 1.22 : 1)
    })
    if (activeTarget?.interactionType === 'craft-step') {
      segments.forEach((segment) => {
        segment.material.opacity += 0.03
      })
    }
  }
  return group
}

function createRouteSegment(start, end, color) {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.hypot(dx, dz)
  const segment = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.012, 0.08),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  segment.position.set((start[0] + end[0]) / 2, -1.255, (start[1] + end[1]) / 2)
  segment.rotation.y = -Math.atan2(dz, dx)
  return segment
}

function createCraftTable() {
  const group = new THREE.Group()
  const tableMaterial = new THREE.MeshStandardMaterial({
    color: 0x15100b,
    roughness: 0.52,
    metalness: 0.28,
    emissive: GOLD,
    emissiveIntensity: 0.06
  })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 0.42, 96), tableMaterial)
  base.position.y = -1.08
  group.add(base)

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(2.34, 2.34, 0.04, 128),
    new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  glass.position.y = -0.8
  group.add(glass)

  const leather = createPlaneTextureMesh(createLeatherBoardTexture(), 3.35, 2.25, {
    opacity: 0.82
  })
  leather.rotation.x = -Math.PI / 2
  leather.position.y = -0.755
  group.add(leather)

  const outline = createPlaneTextureMesh(createPuppetOutlineTexture(), 2.26, 3.05, {
    opacity: 0.82,
    blending: THREE.AdditiveBlending
  })
  outline.position.set(0, 0.48, 0.05)
  group.add(outline)

  const carvingPaths = createCarvingPathField()
  carvingPaths.position.y = -0.72
  group.add(carvingPaths)

  const perforations = createPerforationField()
  perforations.position.y = -0.705
  group.add(perforations)

  const colorLayers = createColorLayerStack()
  colorLayers.position.set(0, 0.48, 0.04)
  group.add(colorLayers)

  const processBeacons = createProcessBeacons()
  group.add(processBeacons)

  const rings = [1.82, 2.46, 3.08, 3.86].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.022, 160),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.16 - index * 0.03,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -1.25 + index * 0.012
    group.add(ring)
    return ring
  })

  const label = createPlaneTextureMesh(
    createPanelTexture('工艺光桌', 'CRAFT TABLE', '线稿、刀路、镂空孔点与色层在这里依次生成。', GOLD),
    2.65,
    0.62
  )
  label.position.set(0, 2.25, 1.55)
  group.add(label)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.interactionType === 'craft-core'
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.12 : 0.1)
      ring.material.opacity = (0.07 + Math.sin(elapsed * 1.1 + index) * 0.025 + (active ? 0.06 : 0)) * (1 - index * 0.1)
    })
    glass.material.opacity = THREE.MathUtils.lerp(glass.material.opacity, active ? 0.24 : 0.13, 0.08)
    outline.material.opacity = 0.62 + Math.sin(elapsed * 1.1) * 0.08 + (active ? 0.12 : 0)
    outline.rotation.y = Math.sin(elapsed * 0.45) * 0.08
    outline.position.y = 0.52 + Math.sin(elapsed * 0.7) * 0.04
    carvingPaths.userData.update?.(elapsed, active)
    perforations.userData.update?.(elapsed, active)
    colorLayers.userData.update?.(elapsed, active)
    processBeacons.userData.update?.(elapsed, active)
    label.lookAt(camera.position.x, label.position.y, camera.position.z)
    label.material.opacity = active ? 0.96 : 0.68
  }

  return group
}

function createCraftGalleryWall(steps, materialsByStep, registerTarget) {
  const group = new THREE.Group()
  const safeSteps = Array.isArray(steps) ? steps : []
  safeSteps.forEach((step, index) => {
    const layout = getWallPanelLayout(step, index)
    const materials = materialsByStep?.[step.id] || []
    const panel = createCraftWallPanel(step, layout, materials)
    group.add(panel)

    registerTarget({
      id: `craft-step-${step.id}`,
      interactionType: 'craft-step',
      title: step.title,
      prompt: `查看${step.title}展签`,
      position: layout.targetPosition,
      interactionRadius: 2.0,
      step,
      material: materials[0] || null
    })

    group.add(createWallPanelFloorMarker(step, layout))
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    group.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
  }
  return group
}

function getWallPanelLayout(step, index) {
  return wallPanelLayoutByStep[step?.id] || wallPanelLayouts[index % wallPanelLayouts.length]
}

function createCraftWallPanel(step, layout) {
  const group = new THREE.Group()
  const color = layout.color
  const activeId = `craft-step-${step.id}`
  group.position.set(layout.position[0], layout.position[1], layout.position[2])
  group.rotation.y = layout.rotation

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(3.65, 3.72, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x11100e,
      roughness: 0.7,
      metalness: 0.12,
      emissive: color,
      emissiveIntensity: 0.025
    })
  )
  back.position.z = -0.06
  group.add(back)

  const imageFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.98, 1.76, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x24160d,
      roughness: 0.58,
      metalness: 0.16,
      emissive: color,
      emissiveIntensity: 0.035
    })
  )
  imageFrame.position.set(0, 0.56, 0.02)
  group.add(imageFrame)

  const image = createWallImagePlane(step, color)
  image.position.set(0, 0.56, 0.07)
  group.add(image)

  const caption = createPlaneTextureMesh(
    createWallCaptionTexture(step, color),
    3.08,
    0.9,
    { opacity: 0.94 }
  )
  caption.position.set(0, -1.18, 0.08)
  group.add(caption)

  const number = createPlaneTextureMesh(
    createStepNumberTexture(step, color),
    0.66,
    0.66,
    { opacity: 0.96, blending: THREE.AdditiveBlending }
  )
  number.position.set(-1.38, 1.46, 0.1)
  group.add(number)

  const frame = createPlaneTextureMesh(
    createWallFocusFrameTexture(color),
    3.78,
    3.86,
    { opacity: 0.13, blending: THREE.AdditiveBlending }
  )
  frame.position.z = 0.11
  group.add(frame)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === activeId
    frame.material.opacity = active ? 0.36 + Math.sin(elapsed * 2.2) * 0.05 : 0.11
    number.material.opacity = active ? 1 : 0.82 + Math.sin(elapsed * 0.8) * 0.04
    back.material.emissiveIntensity = active ? 0.08 : 0.025
    imageFrame.material.emissiveIntensity = active ? 0.1 : 0.035
  }

  return group
}

function createWallPanelFloorMarker(step, layout) {
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.48, 56),
    new THREE.MeshBasicMaterial({
      color: layout.color,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  marker.rotation.x = -Math.PI / 2
  marker.position.set(layout.targetPosition[0], -1.22, layout.targetPosition[1])
  marker.userData.targetId = `craft-step-${step.id}`
  marker.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === marker.userData.targetId
    marker.rotation.z = elapsed * (active ? 0.55 : 0.18)
    marker.material.opacity = active ? 0.42 + Math.sin(elapsed * 2.4) * 0.08 : 0.14
    marker.scale.setScalar(active ? 1.22 : 1)
  }
  return marker
}

function createWallImagePlane(step, color) {
  const maxWidth = 2.62
  const maxHeight = 1.46
  const group = new THREE.Group()
  const backing = new THREE.Mesh(
    new THREE.PlaneGeometry(maxWidth, maxHeight),
    new THREE.MeshBasicMaterial({
      color: 0xf2dfb8,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
      side: THREE.DoubleSide
    })
  )
  backing.position.z = -0.012
  backing.renderOrder = 1
  group.add(backing)

  const material = new THREE.MeshBasicMaterial({
    map: createWallImagePlaceholderTexture(step, color),
    transparent: true,
    opacity: 0.96,
    alphaTest: 0.015,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  mesh.scale.set(maxWidth, maxHeight, 1)
  mesh.position.z = 0.012
  mesh.renderOrder = 2
  group.add(mesh)

  const url = String(step?.imageUrl || '').trim()
  if (!url) return group

  loader.load(
    url,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      texture.minFilter = THREE.LinearMipmapLinearFilter
      texture.magFilter = THREE.LinearFilter
      if (material.userData.disposed) {
        texture.dispose()
        return
      }
      const ratio = Math.max((texture.image?.width || 1) / (texture.image?.height || 1), 0.01)
      const frameRatio = maxWidth / maxHeight
      let width = maxWidth
      let height = maxHeight
      if (ratio > frameRatio) {
        height = maxWidth / ratio
      } else {
        width = maxHeight * ratio
      }
      material.map?.dispose()
      material.map = texture
      material.needsUpdate = true
      mesh.scale.set(width, height, 1)
    },
    undefined,
    () => {
      if (!material.userData.disposed) {
        material.map?.dispose()
        material.map = createWallImagePlaceholderTexture(step, color, '后端步骤图暂不可用')
        material.needsUpdate = true
        mesh.scale.set(maxWidth, maxHeight, 1)
      }
    }
  )

  return group
}

function createCraftStations(steps, materialsByStep, registerTarget) {
  const group = new THREE.Group()
  steps.forEach((step, index) => {
    const layout = getWallPanelLayout(step, index)
    if (!layout) return
    const station = createCraftStation(step, materialsByStep?.[step.id] || [], layout)
    station.position.set(layout.targetPosition[0], -0.92, layout.targetPosition[1])
    station.rotation.y = layout.rotation
    group.add(station)
    registerTarget({
      id: `craft-step-${step.id}`,
      interactionType: 'craft-step',
      title: step.title,
      prompt: `查看${step.title}`,
      position: layout.position,
      interactionRadius: 2.35,
      step
    })
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    group.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
  }
  return group
}

function stationOffset(layout, localX, localZ) {
  const cos = Math.cos(layout.rotation)
  const sin = Math.sin(layout.rotation)
  return [
    layout.position[0] + localX * cos + localZ * sin,
    layout.position[1] - localX * sin + localZ * cos
  ]
}

function createCraftStation(step, materials = [], layout) {
  const group = new THREE.Group()
  const color = layout.color
  const activeId = `craft-step-${step.id}`
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.92, 0.18, 64),
    new THREE.MeshStandardMaterial({
      color: 0x100d0a,
      roughness: 0.52,
      metalness: 0.24,
      emissive: color,
      emissiveIntensity: 0.06
    })
  )
  group.add(base)

  const device = createStepDevice(step, color)
  device.position.y = 0.24
  group.add(device)

  const label = createPlaneTextureMesh(
    createStepLabelTexture(step, materials.length, color),
    1.74,
    0.54
  )
  label.position.set(0, 1.58, 0.12)
  group.add(label)

  const frames = createMaterialFrames(step, materials, color)
  frames.position.set(0, 0.9, -0.12)
  group.add(frames)

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.05, 72),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  halo.rotation.x = -Math.PI / 2
  halo.position.y = 0.11
  group.add(halo)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === activeId
    halo.rotation.z = elapsed * (active ? 0.45 : 0.22)
    halo.material.opacity = active ? 0.34 + Math.sin(elapsed * 2.2) * 0.08 : 0.13 + Math.sin(elapsed * 1.2) * 0.035
    group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, active ? 1.08 : 1, 0.08))
    label.lookAt(camera.position.x - group.position.x, label.position.y + group.position.y, camera.position.z - group.position.z)
    label.material.opacity = active ? 0.96 : 0.72
    device.userData.update?.(elapsed, active)
    frames.userData.update?.(elapsed, active)
  }

  return group
}

function createStepDevice(step, color) {
  if (step.id === 'select') return createSelectDevice(color)
  if (step.id === 'prep') return createPrepDevice(color)
  if (step.id === 'draft') return createDraftDevice(color)
  if (step.id === 'transfer') return createTransferDevice(color)
  if (step.id === 'carve') return createCarveDevice(color)
  if (step.id === 'paint') return createPaintDevice(color)
  if (step.id === 'finish') return createFinishDevice(color)
  if (step.id === 'assemble') return createAssembleDevice(color)
  if (step.id === 'perform') return createPerformDevice(color)
  return createGenericDevice(color)
}

function createSelectDevice(color) {
  const group = new THREE.Group()
  const samples = [-0.42, 0, 0.42].map((x, index) => {
    const sample = createPlaneTextureMesh(createLeatherBoardTexture(index ? 'table' : 'hanging'), 0.36, 0.86 - index * 0.08, {
      opacity: 0.64,
      blending: THREE.AdditiveBlending
    })
    sample.position.set(x, 0.74, 0.04 + index * 0.02)
    sample.rotation.z = -0.12 + index * 0.12
    group.add(sample)
    return sample
  })
  const light = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.64, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  )
  light.position.set(0, 0.78, 0.1)
  group.add(light)
  group.userData.update = (elapsed, active) => {
    samples.forEach((sample, index) => {
      sample.material.opacity = active ? 0.82 : 0.52
      sample.position.y = 0.72 + Math.sin(elapsed * 0.6 + index) * 0.035
    })
    light.rotation.z = elapsed * (active ? 0.42 : 0.18)
    light.material.opacity = active ? 0.42 : 0.22
  }
  return group
}

function createPrepDevice(color) {
  const group = new THREE.Group()
  const rackMaterial = new THREE.MeshStandardMaterial({ color: 0x2a190d, roughness: 0.62, metalness: 0.12 })
  ;[-0.36, 0.36].forEach((x) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 16), rackMaterial)
    pole.position.set(x, 0.62, 0)
    group.add(pole)
  })
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.9, 16), rackMaterial)
  rail.rotation.z = Math.PI / 2
  rail.position.y = 1.3
  group.add(rail)
  const leather = createPlaneTextureMesh(createLeatherBoardTexture('hanging'), 0.72, 1.0, { opacity: 0.78 })
  leather.position.set(0, 0.72, 0.04)
  group.add(leather)
  const roll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.86, 32),
    new THREE.MeshStandardMaterial({ color: 0x9b5a2f, roughness: 0.68, metalness: 0.04, emissive: color, emissiveIntensity: 0.04 })
  )
  roll.rotation.z = Math.PI / 2
  roll.position.set(0, 0.18, 0.1)
  group.add(roll)
  const strips = [-0.28, 0, 0.28].map((x) => {
    const strip = createPlaneTextureMesh(createLeatherBoardTexture('hanging'), 0.18, 0.78, { opacity: 0.5 })
    strip.position.set(x, 0.68, -0.08)
    strip.rotation.z = Math.sin(x * 4) * 0.08
    group.add(strip)
    return strip
  })
  group.userData.update = (elapsed, active) => {
    leather.rotation.z = Math.sin(elapsed * 0.8) * 0.035
    leather.material.opacity = active ? 0.92 : 0.72
    roll.rotation.x = elapsed * (active ? 0.24 : 0.1)
    strips.forEach((strip, index) => {
      strip.rotation.z = Math.sin(elapsed * 0.7 + index) * 0.05
      strip.material.opacity = active ? 0.66 : 0.42
    })
  }
  return group
}

function createDraftDevice(color) {
  const group = new THREE.Group()
  const table = createPlaneTextureMesh(createDraftGridTexture(color), 1.58, 0.92, { opacity: 0.42, blending: THREE.AdditiveBlending })
  table.rotation.x = -Math.PI / 2
  table.position.set(0, 0.24, 0.16)
  group.add(table)
  const board = createPlaneTextureMesh(createDraftGridTexture(color), 1.32, 1.08, { opacity: 0.82 })
  board.position.set(0, 0.74, 0.03)
  group.add(board)
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.025),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })
  )
  line.position.set(0, 0.28, 0.06)
  group.add(line)
  const tracers = [-0.42, -0.14, 0.14, 0.42].map((x, index) => {
    const tracer = new THREE.Mesh(
      new THREE.PlaneGeometry(0.02, 0.82),
      new THREE.MeshBasicMaterial({ color: index % 2 ? CYAN : color, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false })
    )
    tracer.position.set(x, 0.74, 0.08)
    group.add(tracer)
    return tracer
  })
  group.userData.update = (elapsed, active) => {
    table.material.opacity = active ? 0.58 : 0.32
    board.material.opacity = active ? 0.94 : 0.72
    line.rotation.z = Math.sin(elapsed * 0.8) * 0.42
    line.material.opacity = active ? 0.54 : 0.28
    tracers.forEach((tracer, index) => {
      tracer.position.y = 0.66 + (0.5 + Math.sin(elapsed * 1.1 + index) * 0.5) * 0.22
      tracer.material.opacity = active ? 0.36 : 0.18
    })
  }
  return group
}

function createTransferDevice(color) {
  const group = new THREE.Group()
  const skin = createPlaneTextureMesh(createLeatherBoardTexture('table'), 1.25, 0.92, {
    opacity: 0.62
  })
  skin.rotation.x = -Math.PI / 2
  skin.position.set(0, 0.32, 0.08)
  group.add(skin)
  const pattern = createPlaneTextureMesh(createDraftGridTexture(color), 1.18, 0.86, {
    opacity: 0.56,
    blending: THREE.AdditiveBlending
  })
  pattern.rotation.x = -Math.PI / 2
  pattern.position.set(0, 0.36, 0.08)
  group.add(pattern)
  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 1.0, 12),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.72 })
  )
  needle.rotation.z = -0.62
  needle.position.set(0.36, 0.86, 0.12)
  group.add(needle)
  const scan = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.035),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
  )
  scan.rotation.x = -Math.PI / 2
  scan.position.set(0, 0.39, -0.22)
  group.add(scan)
  group.userData.update = (elapsed, active) => {
    pattern.material.opacity = active ? 0.72 : 0.44
    skin.material.opacity = active ? 0.72 : 0.5
    needle.position.y = 0.86 + Math.sin(elapsed * 1.2) * 0.06
    needle.material.opacity = active ? 0.86 : 0.54
    scan.position.z = -0.36 + (0.5 + Math.sin(elapsed * 1.1) * 0.5) * 0.72
    scan.material.opacity = active ? 0.54 : 0.28
  }
  return group
}

function createCarveDevice(color) {
  const group = new THREE.Group()
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.38),
    new THREE.MeshBasicMaterial({ color: 0x090705, transparent: true, opacity: 0.46, side: THREE.DoubleSide })
  )
  wall.position.set(0, 0.74, -0.03)
  group.add(wall)
  const board = createPlaneTextureMesh(createCarveBoardTexture(color), 1.16, 1.3, { opacity: 0.82, blending: THREE.AdditiveBlending })
  board.position.set(0, 0.72, 0.05)
  group.add(board)
  const knives = []
  for (let i = 0; i < 6; i += 1) {
    const knife = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.78 - i * 0.035, 0.035),
      new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : GOLD, transparent: true, opacity: 0.42 })
    )
    knife.position.set(-0.58 + i * 0.23, 0.64, 0.12)
    knife.rotation.z = -0.42 + i * 0.09
    group.add(knife)
    knives.push(knife)
  }
  const holeMatrix = createPerforationField()
  holeMatrix.rotation.x = Math.PI / 2
  holeMatrix.scale.setScalar(0.42)
  holeMatrix.position.set(0.42, 0.88, 0.12)
  group.add(holeMatrix)
  group.userData.update = (elapsed, active) => {
    wall.material.opacity = active ? 0.62 : 0.38
    board.material.opacity = active ? 0.96 : 0.72
    knives.forEach((knife, index) => {
      knife.position.y = 0.68 + Math.sin(elapsed * 1.2 + index) * (active ? 0.09 : 0.035)
      knife.material.opacity = active ? 0.68 : 0.38
    })
    holeMatrix.userData.update?.(elapsed, active)
  }
  return group
}

function createPaintDevice(color) {
  const group = new THREE.Group()
  const colors = [RED, GOLD, GREEN, BLUE, CYAN]
  const testPanel = createPlaneTextureMesh(createColorTestTexture(), 1.36, 1.04, {
    opacity: 0.72,
    blending: THREE.AdditiveBlending
  })
  testPanel.position.set(0, 0.78, -0.02)
  group.add(testPanel)
  const swatches = colors.map((item, index) => {
    const swatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.78 - index * 0.045, 0.06),
      new THREE.MeshBasicMaterial({ color: item, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    )
    swatch.position.set(-0.48 + index * 0.24, 0.7, 0.1)
    group.add(swatch)
    return swatch
  })
  group.userData.update = (elapsed, active) => {
    testPanel.material.opacity = active ? 0.86 : 0.58
    testPanel.rotation.z = Math.sin(elapsed * 0.28) * 0.03
    swatches.forEach((swatch, index) => {
      swatch.scale.y = THREE.MathUtils.lerp(swatch.scale.y, active ? 1.18 + index * 0.04 : 1, 0.08)
      swatch.material.opacity = active ? 0.86 + Math.sin(elapsed * 1.5 + index) * 0.08 : 0.62
    })
  }
  return group
}

function createFinishDevice(color) {
  const group = new THREE.Group()
  const pressBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.14, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.58, metalness: 0.18, emissive: color, emissiveIntensity: 0.05 })
  )
  pressBase.position.set(0, 0.36, 0.04)
  group.add(pressBase)
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.08, 0.62),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending })
  )
  plate.position.set(0, 0.82, 0.04)
  group.add(plate)
  const heatLines = [-0.36, -0.18, 0, 0.18, 0.36].map((x) => {
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(0.035, 0.7),
      new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    )
    line.position.set(x, 0.6, 0.12)
    group.add(line)
    return line
  })
  const steam = new THREE.Group()
  for (let i = 0; i < 10; i += 1) {
    const radius = 0.035 + seededUnit(i, 13.11) * 0.035
    const puff = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 18),
      new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    )
    puff.position.set(-0.45 + seededUnit(i, 31.47) * 0.9, 0.72 + seededUnit(i, 57.23) * 0.54, 0.16)
    puff.userData.seed = seededUnit(i, 83.91) * 10
    steam.add(puff)
  }
  group.add(steam)
  group.userData.update = (elapsed, active) => {
    plate.position.y = 0.78 + Math.sin(elapsed * 0.9) * (active ? 0.08 : 0.035)
    plate.material.opacity = active ? 0.42 : 0.22
    heatLines.forEach((line, index) => {
      line.material.opacity = active ? 0.38 + Math.sin(elapsed * 1.8 + index) * 0.12 : 0.2
    })
    steam.children.forEach((puff) => {
      puff.position.y += active ? 0.004 : 0.002
      if (puff.position.y > 1.32) puff.position.y = 0.72
      puff.material.opacity = active ? 0.18 + Math.sin(elapsed + puff.userData.seed) * 0.08 : 0.1
    })
  }
  return group
}

function createAssembleDevice(color) {
  const group = new THREE.Group()
  const puppetGuide = createPlaneTextureMesh(createPuppetOutlineTexture(), 0.72, 1.12, {
    opacity: 0.28,
    blending: THREE.AdditiveBlending
  })
  puppetGuide.position.set(0, 0.8, -0.04)
  group.add(puppetGuide)
  const nodes = []
  ;[[-0.42, 0.88], [0.42, 0.88], [-0.22, 0.46], [0.22, 0.46], [0, 1.18], [0, 0.68]].forEach(([x, y], index) => {
    const node = new THREE.Mesh(
      new THREE.RingGeometry(0.09, 0.12, 40),
      new THREE.MeshBasicMaterial({ color: index % 2 ? CYAN : color, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    )
    node.position.set(x, y, 0.08)
    group.add(node)
    nodes.push(node)
  })
  const rods = []
  for (let i = 0; i < 4; i += 1) {
    const rod = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.026),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    )
    rod.position.set(i < 2 ? 0 : (i === 2 ? -0.22 : 0.22), i < 2 ? 0.74 : 0.62, 0.04)
    rod.rotation.z = i === 0 ? 0.58 : i === 1 ? -0.58 : Math.PI / 2
    group.add(rod)
    rods.push(rod)
  }
  group.userData.update = (elapsed, active) => {
    puppetGuide.material.opacity = active ? 0.42 : 0.22
    puppetGuide.position.y = 0.8 + Math.sin(elapsed * 0.7) * 0.025
    nodes.forEach((node, index) => {
      node.rotation.z = elapsed * (active ? 0.8 : 0.36)
      node.material.opacity = active ? 0.72 + Math.sin(elapsed * 2 + index) * 0.08 : 0.44
    })
    rods.forEach((rod) => {
      rod.material.opacity = active ? 0.48 : 0.24
    })
  }
  return group
}

function createPerformDevice(color) {
  const group = new THREE.Group()
  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x22120a, roughness: 0.58, metalness: 0.14, emissive: color, emissiveIntensity: 0.06 })
  ;[-0.78, 0.78].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.08), frameMaterial)
    post.position.set(x, 0.72, 0)
    group.add(post)
  })
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.08), frameMaterial)
  top.position.set(0, 1.34, 0)
  group.add(top)
  const screen = createPlaneTextureMesh(createStageScreenTexture(color), 1.34, 0.86, { opacity: 0.82 })
  screen.position.set(0, 0.82, 0.02)
  group.add(screen)
  const shadow = createPlaneTextureMesh(createPuppetOutlineTexture(), 0.36, 0.62, {
    opacity: 0.42,
    blending: THREE.AdditiveBlending
  })
  shadow.position.set(0, 0.84, 0.08)
  group.add(shadow)
  const rods = []
  ;[-0.36, 0, 0.36].forEach((x, index) => {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 1.2, 10),
      new THREE.MeshBasicMaterial({ color: index % 2 ? CYAN : GOLD, transparent: true, opacity: 0.5 })
    )
    rod.position.set(x, 0.54, 0.1)
    rod.rotation.z = (index - 1) * 0.2
    group.add(rod)
    rods.push(rod)
  })
  group.userData.update = (elapsed, active) => {
    screen.material.opacity = active ? 0.96 : 0.74
    shadow.position.x = Math.sin(elapsed * 1.1) * (active ? 0.16 : 0.08)
    shadow.rotation.z = Math.sin(elapsed * 1.3) * (active ? 0.14 : 0.06)
    shadow.material.opacity = active ? 0.58 : 0.34
    rods.forEach((rod, index) => {
      rod.rotation.z = (index - 1) * 0.2 + Math.sin(elapsed * 1.5 + index) * (active ? 0.18 : 0.06)
      rod.material.opacity = active ? 0.68 : 0.42
    })
  }
  return group
}

function createGenericDevice(color) {
  const group = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.56, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  )
  ring.position.y = 0.72
  group.add(ring)
  group.userData.update = (elapsed) => {
    ring.rotation.z = elapsed * 0.4
  }
  return group
}

function createMaterialFrames(step, materials, color) {
  const group = new THREE.Group()
  const stepImageItem = step?.imageUrl ? [{
    id: `${step.id}-process-image`,
    title: step.imageTitle || step.title,
    description: step.subtitle || step.summary || '',
    imageUrl: step.imageUrl,
    sourceType: 'craft-process'
  }] : []
  const displayItems = stepImageItem.length
    ? [
        { item: stepImageItem[0], x: 0, y: 0.1, z: -0.03, backWidth: 0.9, backHeight: 0.68, artWidth: 0.78, artHeight: 0.56, primary: true },
        ...materials.slice(0, 2).map((item, index) => ({
          item,
          x: index ? 0.52 : -0.52,
          y: -0.26,
          z: -0.08,
          backWidth: 0.38,
          backHeight: 0.28,
          artWidth: 0.31,
          artHeight: 0.22,
          primary: false
        }))
      ]
    : (materials.length ? materials.slice(0, 3) : createFallbackSampleItems(step)).map((item, index, items) => ({
        item,
        x: (index - (items.length - 1) / 2) * 0.52,
        y: 0,
        z: -0.08,
        backWidth: 0.46,
        backHeight: 0.36,
        artWidth: 0.38,
        artHeight: 0.28,
        primary: false
      }))
  displayItems.forEach((config, index) => {
    const { item } = config
    const frame = new THREE.Group()
    frame.position.set(config.x, config.y, config.z)
    frame.userData.baseY = config.y
    frame.userData.primary = config.primary
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(config.backWidth, config.backHeight),
      new THREE.MeshBasicMaterial({ color: 0x0b0907, transparent: true, opacity: item.isFallbackSample ? 0.58 : 0.74, side: THREE.DoubleSide })
    )
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(config.artWidth, config.artHeight),
      createImageMaterial(item, step, color)
    )
    art.position.z = 0.02
    frame.add(back, art)
    group.add(frame)
  })
  group.userData.update = (elapsed, active) => {
    group.children.forEach((frame, index) => {
      frame.position.y = frame.userData.baseY + Math.sin(elapsed * 0.8 + index) * (frame.userData.primary ? 0.045 : 0.03)
      frame.scale.setScalar(active ? (frame.userData.primary ? 1.12 : 1.08) : 1)
    })
  }
  return group
}

function createFallbackSampleItems(step) {
  const titles = {
    select: ['透光皮样', '厚薄筛选'],
    prep: ['皮料纹理', '透光试片'],
    draft: ['线稿样张', '拓印轮廓'],
    transfer: ['转印网格', '醒皮样张'],
    carve: ['镂空孔阵', '刀路纹样'],
    paint: ['色彩试片', '透光叠色'],
    finish: ['热压定型', '固色纹样'],
    assemble: ['关节示意', '连杆结构'],
    perform: ['影幕剪影', '操演轨迹']
  }
  return (titles[step?.id] || ['工艺样张', '程序化占位']).map((title, index) => ({
    id: `${step?.id || 'craft'}-fallback-${index}`,
    title,
    isFallbackSample: true,
    sampleIndex: index
  }))
}

function createPerforationField() {
  const group = new THREE.Group()
  const holes = []
  for (let i = 0; i < 42; i += 1) {
    const radius = 0.18 + (i % 6) * 0.055
    const angle = i * 0.78
    const x = Math.sin(angle) * radius * 4.2
    const z = Math.cos(angle * 0.92) * radius * 2.8
    const hole = new THREE.Mesh(
      new THREE.RingGeometry(0.018, 0.034 + (i % 3) * 0.006, 24),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    hole.rotation.x = -Math.PI / 2
    hole.position.set(x, 0, z)
    hole.userData.seed = i * 0.37
    group.add(hole)
    holes.push(hole)
  }
  group.userData.update = (elapsed, active) => {
    holes.forEach((hole) => {
      const pulse = 0.5 + Math.sin(elapsed * 1.8 + hole.userData.seed) * 0.5
      hole.material.opacity = active ? 0.22 + pulse * 0.16 : 0.1 + pulse * 0.08
      hole.scale.setScalar(active ? 1.16 + pulse * 0.12 : 1)
    })
  }
  return group
}

function createProcessBeacons() {
  const group = new THREE.Group()
  const layouts = wallPanelLayouts
  const beacons = layouts.map((layout, index) => {
    const angle = (Math.PI * 2 * index) / layouts.length + Math.PI * 0.18
    const beacon = new THREE.Group()
    beacon.position.set(Math.sin(angle) * 2.95, -0.66, Math.cos(angle) * 2.95)
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.72, 12),
      new THREE.MeshBasicMaterial({ color: layout.color, transparent: true, opacity: 0.36 })
    )
    stem.position.y = 0.36
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 18, 12),
      new THREE.MeshBasicMaterial({
        color: layout.color,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    cap.position.y = 0.76
    beacon.add(stem, cap)
    group.add(beacon)
    return { beacon, cap, stem, index }
  })
  group.userData.update = (elapsed, active) => {
    beacons.forEach(({ beacon, cap, stem, index }) => {
      const pulse = 0.5 + Math.sin(elapsed * 1.2 + index * 0.74) * 0.5
      beacon.rotation.y = elapsed * 0.16
      cap.material.opacity = active ? 0.64 + pulse * 0.22 : 0.34 + pulse * 0.14
      stem.material.opacity = active ? 0.46 : 0.26
      cap.scale.setScalar(active ? 1.08 + pulse * 0.18 : 1)
    })
  }
  return group
}

function createCarvingPathField() {
  const group = new THREE.Group()
  const paths = []
  for (let i = 0; i < 11; i += 1) {
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2 - i * 0.04, 0.018),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    path.rotation.x = -Math.PI / 2
    path.rotation.z = -0.62 + i * 0.12
    path.position.set(Math.sin(i) * 0.38, 0, Math.cos(i * 1.3) * 0.28)
    group.add(path)
    paths.push(path)
  }
  group.userData.update = (elapsed, active) => {
    paths.forEach((path, index) => {
      path.material.opacity = active ? 0.24 + Math.sin(elapsed * 2 + index) * 0.08 : 0.12 + Math.sin(elapsed + index) * 0.04
      path.scale.x = 0.72 + (0.5 + Math.sin(elapsed * 1.4 - index * 0.22) * 0.5) * (active ? 0.64 : 0.34)
    })
  }
  return group
}

function createColorLayerStack() {
  const group = new THREE.Group()
  const colors = [RED, GOLD, GREEN, BLUE]
  const layers = colors.map((color, index) => {
    const layer = createPlaneTextureMesh(createColorWashTexture(color), 1.42 - index * 0.1, 1.82 - index * 0.12, {
      opacity: 0.1,
      blending: THREE.AdditiveBlending
    })
    layer.position.set((index - 1.5) * 0.12, 0.06 + index * 0.012, 0.02 + index * 0.01)
    group.add(layer)
    return layer
  })
  group.userData.update = (elapsed, active) => {
    layers.forEach((layer, index) => {
      layer.material.opacity = active ? 0.15 + Math.sin(elapsed * 1.1 + index) * 0.035 : 0.07 + Math.sin(elapsed * 0.9 + index) * 0.025
      layer.rotation.z = Math.sin(elapsed * 0.22 + index) * 0.08
    })
  }
  return group
}

function createImageMaterial(item, step, color) {
  const material = new THREE.MeshBasicMaterial({
    map: item?.isFallbackSample ? createCraftSampleTexture(step, color, item.sampleIndex, item.title) : createMaterialPlaceholderTexture(item, step, color),
    transparent: true,
    opacity: item?.imageUrl ? 0.86 : 0.72,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const url = String(item?.imageUrl || '').trim()
  if (!url) return material
  loader.load(
    url,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      if (material.userData.disposed) {
        texture.dispose()
        return
      }
      material.map?.dispose()
      material.map = texture
      material.needsUpdate = true
    },
    undefined,
    () => {
      if (!material.userData.disposed) {
        material.map?.dispose()
        material.map = createMaterialPlaceholderTexture({ title: '素材加载失败' }, step, color)
        material.needsUpdate = true
      }
    }
  )
  return material
}

function createPlaneTextureMesh(texture, width, height, materialOptions = {}) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...materialOptions
    })
  )
}

function createSurfaceTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = type === 'floor' ? '#4a2817' : '#aa9674'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < 900; i += 1) {
    const grain = seededUnit(i, type === 'floor' ? 7.43 : 8.71)
    const x = seededUnit(i, type === 'floor' ? 22.19 : 26.33) * 512
    const y = seededUnit(i, type === 'floor' ? 40.91 : 44.27) * 512
    const width = seededUnit(i, 62.83) * 5 + 1
    const height = seededUnit(i, 78.37) * 3 + 1
    ctx.fillStyle = grain > 0.5 ? 'rgba(255,244,210,0.055)' : 'rgba(0,0,0,0.055)'
    ctx.fillRect(x, y, width, height)
  }
  ctx.strokeStyle = type === 'floor' ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)'
  for (let i = 0; i < 32; i += 1) {
    const y = i * 17 + seededUnit(i, type === 'floor' ? 101.23 : 108.19) * 10
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(150, y + 16, 330, y - 18, 512, y + 8)
    ctx.stroke()
  }
  if (type === 'floor') {
    drawWorkshopFloorMarks(ctx)
  } else {
    drawWorkshopWallMarks(ctx)
  }
  const texture = toTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'floor' ? 3 : 2, type === 'floor' ? 3 : 1.3)
  return texture
}

function drawWorkshopFloorMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(23,10,4,0.28)'
  ctx.lineWidth = 2
  for (let y = 42; y < 512; y += 64) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.bezierCurveTo(110, y - 6, 260, y + 9, 512, y + 0.5)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(244,199,111,0.14)'
  ctx.lineWidth = 1
  for (let i = 0; i < 24; i += 1) {
    const x = 44 + ((i * 73) % 430)
    const y = 34 + ((i * 41) % 420)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 32 + (i % 3) * 18, y + 8 - (i % 2) * 16)
    ctx.stroke()
  }

  ;[
    ['rgba(216,74,53,0.16)', 88, 118, 58, 20],
    ['rgba(147,239,229,0.11)', 290, 316, 82, 18],
    ['rgba(244,199,111,0.12)', 360, 94, 66, 16]
  ].forEach(([color, x, y, w, h]) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, -0.18, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.restore()
}

function drawWorkshopWallMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(76,42,19,0.18)'
  ctx.lineWidth = 3
  for (let x = 48; x < 512; x += 86) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 36)
    ctx.bezierCurveTo(x - 8, 152, x + 10, 316, x + 0.5, 486)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(23,10,4,0.09)'
  ;[
    [52, 86, 128, 48],
    [318, 140, 112, 42],
    [168, 330, 176, 52]
  ].forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h)
  })

  ctx.strokeStyle = 'rgba(147,239,229,0.09)'
  ctx.lineWidth = 1
  for (let y = 68; y < 512; y += 86) {
    ctx.beginPath()
    ctx.moveTo(22, y + 0.5)
    ctx.lineTo(164, y + 0.5)
    ctx.moveTo(334, y + 26.5)
    ctx.lineTo(488, y + 26.5)
    ctx.stroke()
  }
  ctx.restore()
}

function createLeatherBoardTexture(mode = 'table') {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#5a2e19')
  gradient.addColorStop(0.45, '#c98a4e')
  gradient.addColorStop(1, '#6f3b20')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = 'rgba(255,240,207,0.18)'
  for (let i = 0; i < 42; i += 1) {
    ctx.beginPath()
    ctx.moveTo(seededUnit(i, 11.17) * canvas.width, seededUnit(i, 19.73) * canvas.height)
    ctx.bezierCurveTo(
      seededUnit(i, 29.41) * canvas.width,
      seededUnit(i, 37.89) * canvas.height,
      seededUnit(i, 47.23) * canvas.width,
      seededUnit(i, 53.67) * canvas.height,
      seededUnit(i, 61.31) * canvas.width,
      seededUnit(i, 71.57) * canvas.height
    )
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = mode === 'hanging' ? 'rgba(244,199,111,0.52)' : 'rgba(147,239,229,0.38)'
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  return toTexture(canvas)
}

function createPuppetOutlineTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = 'rgba(244,199,111,0.88)'
  ctx.fillStyle = 'rgba(4,3,2,0.72)'
  ctx.lineWidth = 8
  ctx.save()
  ctx.translate(256, 72)
  ctx.beginPath()
  ctx.ellipse(0, 74, 56, 72, 0.05, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-50, 150)
  ctx.bezierCurveTo(-88, 262, -62, 390, -118, 588)
  ctx.lineTo(118, 588)
  ctx.bezierCurveTo(62, 390, 88, 262, 50, 150)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(147,239,229,0.62)'
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath()
    ctx.ellipse(-54 + i * 18, 306 + Math.sin(i) * 36, 9, 20, 0.4, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  return toTexture(canvas)
}

function createPanelTexture(title, subtitle, body, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(7,6,5,0.76)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = 0.44
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 22px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(subtitle, 44, 58)
  ctx.fillStyle = colorCss
  ctx.font = '800 46px sans-serif'
  ctx.fillText(title, 44, 112)
  ctx.fillStyle = 'rgba(246,238,224,0.74)'
  ctx.font = '26px sans-serif'
  wrapText(ctx, body, 44, 166, 676, 36, 3)
  return toTexture(canvas)
}

function createWallCaptionTexture(step, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(7,6,5,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = 0.38
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1

  ctx.fillStyle = 'rgba(151,239,229,0.82)'
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`${step.index || '--'} / ${step.kicker || 'CRAFT STEP'}`, 46, 58)

  ctx.fillStyle = colorCss
  ctx.font = '800 44px sans-serif'
  ctx.fillText(step.title || '工艺步骤', 46, 112)

  ctx.fillStyle = 'rgba(246,238,224,0.72)'
  ctx.font = '25px sans-serif'
  wrapText(ctx, step.subtitle || step.summary || '工艺步骤说明同步中', 46, 158, 920, 34, 1)

  ctx.fillStyle = 'rgba(246,238,224,0.62)'
  ctx.font = '23px sans-serif'
  wrapText(ctx, step.summary || step.detailsContent || '后端工艺说明暂未补全。', 46, 214, 920, 32, 2)

  return toTexture(canvas)
}

function createStepNumberTexture(step, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(7,6,5,0.78)'
  ctx.beginPath()
  ctx.arc(128, 128, 108, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = colorCss
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.strokeStyle = 'rgba(151,239,229,0.45)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(128, 128, 84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = colorCss
  ctx.font = '900 78px "Cascadia Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(step.index || '--').padStart(2, '0'), 128, 128)
  return toTexture(canvas)
}

function createWallFocusFrameTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.lineWidth = 8
  ctx.globalAlpha = 0.7
  const inset = 26
  ctx.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2)
  ctx.globalAlpha = 1
  ctx.strokeStyle = 'rgba(151,239,229,0.72)'
  ctx.lineWidth = 5
  const corner = 96
  ;[
    [inset, inset, 1, 1],
    [canvas.width - inset, inset, -1, 1],
    [inset, canvas.height - inset, 1, -1],
    [canvas.width - inset, canvas.height - inset, -1, -1]
  ].forEach(([x, y, sx, sy]) => {
    ctx.beginPath()
    ctx.moveTo(x, y + sy * corner)
    ctx.lineTo(x, y)
    ctx.lineTo(x + sx * corner, y)
    ctx.stroke()
  })
  return toTexture(canvas)
}

function createWallImagePlaceholderTexture(step, color, message = '步骤图加载中') {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 432
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(9,7,5,0.94)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 5
  ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44)
  ctx.globalAlpha = 0.16
  ctx.fillStyle = colorCss
  ctx.beginPath()
  ctx.ellipse(384, 190, 180, 92, -0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 0.5
  ctx.strokeStyle = 'rgba(151,239,229,0.72)'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(266, 154)
  ctx.bezierCurveTo(324, 94, 470, 94, 526, 154)
  ctx.moveTo(246, 232)
  ctx.bezierCurveTo(326, 284, 464, 284, 544, 232)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(246,238,224,0.86)'
  ctx.font = '800 42px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(step.title || '工艺步骤', canvas.width / 2, 320)
  ctx.fillStyle = 'rgba(246,238,224,0.62)'
  ctx.font = '26px sans-serif'
  ctx.fillText(message, canvas.width / 2, 366)
  return toTexture(canvas)
}

function createStepLabelTexture(step, materialCount, color) {
  const body = step?.imageUrl
    ? `后端步骤图已挂载${materialCount ? ` / ${materialCount} 组素材` : ''}`
    : (materialCount ? `${materialCount} 组后端素材已挂载` : '程序化工艺样张已生成')
  return createPanelTexture(step.title, `${step.index} / ${step.kicker}`, body, color)
}

function createDraftGridTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(7,6,5,0.72)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = 'rgba(151,239,229,0.16)'
  for (let i = 0; i < 512; i += 32) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }
  ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.ellipse(256, 190, 80, 105, -0.08, 0, Math.PI * 2)
  ctx.moveTo(188, 312)
  ctx.bezierCurveTo(130, 380, 138, 470, 116, 512)
  ctx.moveTo(324, 312)
  ctx.bezierCurveTo(382, 380, 374, 470, 396, 512)
  ctx.stroke()
  return toTexture(canvas)
}

function createCarveBoardTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(8,7,5,0.7)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`
  ctx.lineWidth = 4
  for (let i = 0; i < 22; i += 1) {
    ctx.beginPath()
    ctx.moveTo(110 + Math.sin(i) * 40, 80 + i * 24)
    ctx.bezierCurveTo(190, 60 + i * 22, 320, 120 + i * 18, 410 + Math.cos(i) * 30, 80 + i * 24)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(151,239,229,0.42)'
  for (let i = 0; i < 80; i += 1) {
    ctx.beginPath()
    ctx.arc(
      80 + seededUnit(i, 17.31) * 350,
      80 + seededUnit(i, 43.27) * 500,
      3 + seededUnit(i, 79.13) * 5,
      0,
      Math.PI * 2
    )
    ctx.fill()
  }
  return toTexture(canvas)
}

function createColorWashTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`
  ctx.globalAlpha = 0.35
  ctx.beginPath()
  ctx.ellipse(192, 250, 120, 180, 0.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 0.14
  ctx.fillRect(60, 72, 264, 372)
  ctx.globalAlpha = 1
  return toTexture(canvas)
}

function createStageScreenTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(4,3,2,0.86)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.fillStyle = 'rgba(246,238,224,0.82)'
  ctx.beginPath()
  ctx.ellipse(258, 144, 56, 72, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(224, 202, 68, 78)
  ctx.fillStyle = 'rgba(244,199,111,0.28)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return toTexture(canvas)
}

function createColorTestTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 384
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(7,6,5,0.82)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const colors = ['#d84a35', '#f4c76f', '#66bb6a', '#42a5f5', '#93efe5']
  colors.forEach((color, index) => {
    ctx.fillStyle = color
    ctx.globalAlpha = 0.32
    ctx.beginPath()
    ctx.ellipse(128 + index * 58, 184 + Math.sin(index) * 28, 74, 118, index * 0.18, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 0.92
    ctx.fillRect(72 + index * 74, 294, 48, 34)
  })
  ctx.globalAlpha = 1
  ctx.strokeStyle = 'rgba(244,199,111,0.42)'
  ctx.lineWidth = 4
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.fillStyle = 'rgba(246,238,224,0.78)'
  ctx.font = '700 26px sans-serif'
  ctx.fillText('透光试色', 42, 70)
  return toTexture(canvas)
}

function createCraftSampleTexture(step, color, variant = 0, title = '') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(8,7,5,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1

  if (step?.id === 'select' || step?.id === 'prep') {
    const texture = createLeatherBoardTexture(variant ? 'hanging' : 'table')
    const source = texture.image
    ctx.globalAlpha = 0.82
    ctx.drawImage(source, 66, 78, 380, 190)
    texture.dispose()
    ctx.globalAlpha = 1
    if (step?.id === 'select') {
      ctx.strokeStyle = 'rgba(151,239,229,0.76)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(256, 174, 82, 0, Math.PI * 2)
      ctx.stroke()
    }
  } else if (step?.id === 'draft' || step?.id === 'transfer') {
    ctx.strokeStyle = 'rgba(151,239,229,0.18)'
    for (let i = 0; i < 512; i += 32) {
      ctx.beginPath()
      ctx.moveTo(i, 74)
      ctx.lineTo(i, 274)
      ctx.moveTo(64, 74 + i * 0.45)
      ctx.lineTo(448, 74 + i * 0.45)
      ctx.stroke()
    }
    ctx.strokeStyle = colorCss
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.ellipse(256, 144, 64, 82, -0.1, 0, Math.PI * 2)
    ctx.moveTo(208, 220)
    ctx.bezierCurveTo(160, 260, 168, 304, 140, 326)
    ctx.moveTo(304, 220)
    ctx.bezierCurveTo(352, 260, 344, 304, 372, 326)
    ctx.stroke()
    if (step?.id === 'transfer') {
      ctx.strokeStyle = 'rgba(244,199,111,0.72)'
      ctx.beginPath()
      ctx.moveTo(120, 82)
      ctx.lineTo(392, 284)
      ctx.stroke()
    }
  } else if (step?.id === 'carve') {
    ctx.strokeStyle = colorCss
    ctx.lineWidth = 4
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath()
      ctx.moveTo(92 + Math.sin(i) * 28, 76 + i * 12)
      ctx.bezierCurveTo(170, 52 + i * 14, 314, 98 + i * 10, 426, 70 + i * 12)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(151,239,229,0.48)'
    for (let i = 0; i < 72; i += 1) {
      ctx.beginPath()
      ctx.arc(
        82 + seededUnit(i, 23.49) * 348,
        82 + seededUnit(i, 55.21) * 196,
        2 + seededUnit(i, 91.37) * 4,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
  } else if (step?.id === 'paint') {
    const colors = ['#d84a35', '#f4c76f', '#66bb6a', '#42a5f5', '#93efe5']
    colors.forEach((item, index) => {
      ctx.fillStyle = item
      ctx.globalAlpha = 0.28
      ctx.beginPath()
      ctx.ellipse(120 + index * 58, 150 + Math.sin(index + variant) * 26, 64, 96, 0.18, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 0.9
      ctx.fillRect(92 + index * 66, 250, 42, 32)
    })
    ctx.globalAlpha = 1
  } else if (step?.id === 'finish') {
    ctx.fillStyle = 'rgba(244,199,111,0.18)'
    ctx.fillRect(92, 118, 328, 96)
    ctx.strokeStyle = colorCss
    ctx.lineWidth = 5
    ctx.strokeRect(92, 118, 328, 96)
    ctx.strokeStyle = 'rgba(216,74,53,0.78)'
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath()
      ctx.moveTo(126 + i * 46, 238)
      ctx.bezierCurveTo(112 + i * 46, 206, 146 + i * 46, 182, 126 + i * 46, 144)
      ctx.stroke()
    }
  } else if (step?.id === 'assemble') {
    ctx.strokeStyle = colorCss
    ctx.lineWidth = 5
    const nodes = [[180, 130], [332, 130], [214, 222], [298, 222], [256, 90], [256, 176]]
    ;[[0, 2], [1, 3], [2, 5], [3, 5], [4, 5]].forEach(([a, b]) => {
      ctx.beginPath()
      ctx.moveTo(nodes[a][0], nodes[a][1])
      ctx.lineTo(nodes[b][0], nodes[b][1])
      ctx.stroke()
    })
    nodes.forEach(([x, y], index) => {
      ctx.beginPath()
      ctx.arc(x, y, index === 5 ? 19 : 14, 0, Math.PI * 2)
      ctx.stroke()
    })
  } else {
    ctx.fillStyle = 'rgba(246,238,224,0.82)'
    ctx.fillRect(86, 86, 340, 172)
    ctx.fillStyle = 'rgba(8,7,5,0.86)'
    ctx.beginPath()
    ctx.ellipse(258, 144, 36, 48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(236, 190, 48, 66)
    ctx.strokeStyle = colorCss
    ctx.lineWidth = 5
    ctx.strokeRect(76, 76, 360, 192)
  }

  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(246,238,224,0.84)'
  ctx.font = '700 28px sans-serif'
  ctx.textAlign = 'center'
  wrapText(ctx, title || '程序化工艺样张', 76, 318, 360, 30, 1, 'center')
  return toTexture(canvas)
}

function createMaterialPlaceholderTexture(item, step, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(10,8,6,0.92)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = 0.46
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 0.16
  ctx.fillStyle = colorCss
  ctx.beginPath()
  ctx.ellipse(256, 144, 110, 62, -0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 0.38
  ctx.strokeStyle = 'rgba(151,239,229,0.76)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(166, 126)
  ctx.bezierCurveTo(210, 86, 312, 86, 356, 126)
  ctx.moveTo(156, 178)
  ctx.bezierCurveTo(214, 224, 308, 224, 368, 178)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(246,238,224,0.82)'
  ctx.font = '700 28px sans-serif'
  ctx.textAlign = 'center'
  wrapText(ctx, item?.title || `${step?.title || '工艺'}素材夹片同步中`, 56, 248, 400, 34, 2, 'center')
  return toTexture(canvas)
}

function createDustField() {
  const group = new THREE.Group()
  const count = 900
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (seededUnit(i, 19.41) - 0.5) * 29
    positions[i * 3 + 1] = seededUnit(i, 51.23) * 5.8 - 1
    positions[i * 3 + 2] = seededUnit(i, 86.79) * 28 - 13.2
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: GOLD,
      size: 0.018,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  group.add(points)
  group.userData.update = (elapsed) => {
    points.rotation.y = elapsed * 0.008
    points.position.y = Math.sin(elapsed * 0.42) * 0.035
  }
  return group
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

function toTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 8, align = 'left') {
  const chars = String(text || '').replace(/\s+/g, ' ').split('')
  let line = ''
  let lineCount = 0
  ctx.textAlign = align
  const drawX = align === 'center' ? x + maxWidth / 2 : x
  for (let i = 0; i < chars.length; i += 1) {
    const testLine = line + chars[i]
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, drawX, y)
      line = chars[i]
      y += lineHeight
      lineCount += 1
      if (lineCount >= maxLines) return
    } else {
      line = testLine
    }
  }
  if (line && lineCount < maxLines) ctx.fillText(line, drawX, y)
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose()
    if (!child.material) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    materials.forEach((material) => {
      material.userData.disposed = true
      Object.values(material).forEach((value) => {
        if (value && typeof value.dispose === 'function') value.dispose()
      })
      material.dispose()
    })
  })
}
