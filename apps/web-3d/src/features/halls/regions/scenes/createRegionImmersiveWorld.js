import * as THREE from 'three'
import { createHallSpawn } from '../../shared/hallCameraPresets'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const schoolPalette = {
  qinjin: 0xff8a65,
  luanzhou: 0x4db6ac,
  shandong: 0xffd54f,
  hangzhou: 0x9575cd,
  chuanedian: 0x66bb6a,
  xianggan: 0x42a5f5,
  chaozhou: 0xec407a,
  other: 0x9aa7a4
}

const cameraSpawn = createHallSpawn('immersiveTheater', {
  position: [0, 1.58, 10.35]
})

const exhibitTargets = [
  {
    id: 'school-core',
    interactionType: 'school-core',
    title: '流派投影核心',
    prompt: 'E 查看流派核心',
    position: [0, 0],
    interactionRadius: 3.05
  },
  {
    id: 'shape-gallery',
    interactionType: 'shape',
    title: '造型廊',
    prompt: 'E 查看造型廊',
    position: [-11.4, -1.8],
    interactionRadius: 2.2
  },
  {
    id: 'color-wall',
    interactionType: 'color',
    title: '色彩墙',
    prompt: 'E 查看色彩墙',
    position: [11.4, -1.8],
    interactionRadius: 2.2
  },
  {
    id: 'voice-field',
    interactionType: 'voice',
    title: '唱腔声场',
    prompt: 'E 查看唱腔声场',
    position: [-8.4, 7.2],
    interactionRadius: 2.05
  },
  {
    id: 'plays-screen',
    interactionType: 'plays',
    title: '剧目影幕',
    prompt: 'E 查看剧目影幕',
    position: [0, -9.6],
    interactionRadius: 2.35
  },
  {
    id: 'material-rack',
    interactionType: 'materials',
    title: '素材影架',
    prompt: 'E 查看素材影架',
    position: [8.4, -8.2],
    interactionRadius: 2.05
  }
]

const narrativeStations = [
  { id: 'school-core', index: '01', title: '投影核心', subtitle: 'CORE', position: [0, 0] },
  { id: 'voice-field', index: '02', title: '唱腔声场', subtitle: 'VOICE', position: [-8.4, 7.2] },
  { id: 'shape-gallery', index: '03', title: '造型廊', subtitle: 'FORM', position: [-11.4, -1.8] },
  { id: 'plays-screen', index: '04', title: '剧目影幕', subtitle: 'PLAYS', position: [0, -9.6] },
  { id: 'material-rack', index: '05', title: '素材影架', subtitle: 'ARCHIVE', position: [8.4, -8.2] },
  { id: 'color-wall', index: '06', title: '色彩墙', subtitle: 'COLOR', position: [11.4, -1.8] }
]

const narrativePathPoints = [
  [0, 10.35],
  [-4.7, 7.1],
  [-8.4, 7.2],
  [-11.4, -1.8],
  [-5.4, -6.8],
  [0, -9.6],
  [8.4, -8.2],
  [11.4, -1.8],
  [5.8, 3.8],
  [0, 0]
]

const loader = new THREE.TextureLoader()
loader.setCrossOrigin('anonymous')

const playerProfile = getHallPlayerProfile('immersiveTheater')

export function createRegionImmersiveWorld(container, {
  region,
  puppetImages = [],
  schoolRegions = [],
  activeRegionCode = '',
  onActiveChange,
  onInteract,
  onFirstFrame
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050403)
  scene.fog = new THREE.FogExp2(0x080604, 0.036)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  container.appendChild(renderer.domElement)

  const world = new THREE.Group()
  const dynamic = new THREE.Group()
  const staticShell = createRoomShell()
  const switchField = createRegionSwitchField()
  scene.add(world)
  world.add(staticShell, dynamic, switchField)

  const ambient = new THREE.HemisphereLight(0xf8ead2, 0x110807, 0.88)
  const key = new THREE.PointLight(0xf4c76f, 25, 34, 1.35)
  key.position.set(0, 4.4, 6.6)
  const coreLight = new THREE.PointLight(0x93efe5, 12.5, 20, 1.65)
  coreLight.position.set(0, 1.55, 0.25)
  const backLight = new THREE.SpotLight(0xf4c76f, 22, 28, Math.PI * 0.18, 0.7, 1.2)
  backLight.position.set(0, 4.1, 9.2)
  backLight.target.position.set(0, 1.1, -8.2)
  const leftWash = new THREE.PointLight(0x93efe5, 5.2, 18, 1.8)
  leftWash.position.set(-10.8, 2.8, 3.4)
  const rightWash = new THREE.PointLight(0xf4c76f, 4.8, 18, 1.8)
  rightWash.position.set(10.8, 2.8, -3.4)
  scene.add(ambient, key, coreLight, backLight, backLight.target, leftWash, rightWash)

  const clock = new THREE.Clock()
  let frameId = 0
  let paused = false
  let currentRegion = region || null
  let currentPuppetImages = normalizePuppetImages(puppetImages)
  let currentSchoolRegions = uniqueRegions(schoolRegions)
  let currentActiveRegionCode = normalizeRegionCode(activeRegionCode || currentRegion?.code)
  let targets = []
  let activeTarget = null
  let firstFrameEmitted = false
  let tabHidden = document.visibilityState === 'hidden'
  let projectionCore = null
  let narrativePath = null
  let exhibitStations = null
  let nodeRing = null
  let materialRack = null
  let hasBuiltDynamic = false

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -13.4,
      maxX: 13.4,
      minZ: -11.4,
      maxZ: 12.8
    },
    obstacles: [
      { x: 0, z: 0, radius: 2.05 },
      { x: 0, z: -10.2, radius: 0.92 },
      { x: -11.85, z: -1.8, radius: 0.98 },
      { x: 11.85, z: -1.8, radius: 0.98 },
      { x: -8.4, z: 7.2, radius: 1.08 },
      { x: 8.4, z: -8.2, radius: 1.08 }
    ]
  })

  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld,
    profile: playerProfile,
    spawnPose: cameraSpawn,
    interactionTargets: [],
    onInteract: (target) => {
      if (!target) return false
      onInteract?.(target)
      return true
    },
    onActiveChange: (target) => {
      activeTarget = target
      onActiveChange?.(target)
    }
  })
  const camera = player.camera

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

  function registerTarget(target) {
    targets.push(target)
  }

  function clearActiveTarget() {
    activeTarget = null
    onActiveChange?.(null)
  }

  function syncTargets() {
    player.setInteractionTargets(targets)
  }

  function rebuildDynamic({ localTransition = false, label = '' } = {}) {
    clearGroup(dynamic)
    player.setInteractionTargets([])
    targets = []
    clearActiveTarget()

    exhibitTargets.forEach(registerTarget)
    projectionCore = createProjectionCore(currentRegion, currentPuppetImages)
    narrativePath = createNarrativePath(currentRegion)
    exhibitStations = createExhibitStations(currentRegion)
    nodeRing = createRegionNodeRing(currentSchoolRegions, currentActiveRegionCode, currentRegion, registerTarget)
    materialRack = createMaterialRack(currentRegion, currentPuppetImages)
    dynamic.add(narrativePath, projectionCore, exhibitStations, nodeRing, materialRack)
    if (localTransition && hasBuiltDynamic) {
      switchField.userData.trigger?.(label || getRegionName(currentRegion) || '当前地区')
    }
    hasBuiltDynamic = true
    syncTargets()
  }

  function rebuildNodeRing(label = '') {
    targets = targets.filter((target) => target.interactionType !== 'region-node')
    if (activeTarget?.interactionType === 'region-node') {
      clearActiveTarget()
    }
    if (nodeRing) {
      dynamic.remove(nodeRing)
      disposeObject(nodeRing)
    }
    nodeRing = createRegionNodeRing(currentSchoolRegions, currentActiveRegionCode, currentRegion, registerTarget)
    dynamic.add(nodeRing)
    syncTargets()
    switchField.userData.trigger?.(label || '同流派节点同步')
  }

  function replaceDynamicPart(key, nextObject) {
    const previous = key === 'projectionCore'
      ? projectionCore
      : key === 'narrativePath'
        ? narrativePath
        : key === 'exhibitStations'
          ? exhibitStations
          : key === 'materialRack'
            ? materialRack
            : null
    if (previous) {
      dynamic.remove(previous)
      disposeObject(previous)
    }
    dynamic.add(nextObject)
    if (key === 'projectionCore') projectionCore = nextObject
    if (key === 'narrativePath') narrativePath = nextObject
    if (key === 'exhibitStations') exhibitStations = nextObject
    if (key === 'materialRack') materialRack = nextObject
  }

  function syncRegionLocally(label = '') {
    player.setInteractionTargets([])
    clearActiveTarget()
    replaceDynamicPart('projectionCore', createProjectionCore(currentRegion, currentPuppetImages))
    replaceDynamicPart('narrativePath', createNarrativePath(currentRegion))
    replaceDynamicPart('exhibitStations', createExhibitStations(currentRegion))
    replaceDynamicPart('materialRack', createMaterialRack(currentRegion, currentPuppetImages))
    rebuildNodeRing(label || `${getRegionName(currentRegion) || '当前地区'} 节点同步`)
  }

  function resize() {
    resizeHallViewport(renderer, camera, container)
  }

  function render() {
    if (tabHidden) {
      frameId = requestAnimationFrame(render)
      return
    }
    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.getElapsedTime()
    if (!paused) player.update(delta)
    staticShell.userData.update?.(elapsed)
    dynamic.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
    switchField.userData.update?.(elapsed, camera)
    renderer.render(scene, camera)
    if (!firstFrameEmitted) {
      firstFrameEmitted = true
      onFirstFrame?.()
    }
    frameId = requestAnimationFrame(render)
  }

  rebuildDynamic()
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  render()

  return {
    updateRegion(nextRegion) {
      currentRegion = nextRegion || null
      currentActiveRegionCode = normalizeRegionCode(currentRegion?.code || currentActiveRegionCode)
      if (hasBuiltDynamic) {
        syncRegionLocally(`${getRegionName(currentRegion) || '当前地区'} 节点同步`)
      } else {
        rebuildDynamic()
      }
    },
    updatePuppetImages(nextImages = []) {
      currentPuppetImages = normalizePuppetImages(nextImages)
      projectionCore?.userData.updatePuppetImages?.(currentPuppetImages)
      replaceDynamicPart('materialRack', createMaterialRack(currentRegion, currentPuppetImages))
      switchField.userData.trigger?.('皮影投影片重载')
    },
    updateSchoolRegions(nextRegions = [], nextActiveRegionCode = '') {
      currentSchoolRegions = uniqueRegions(nextRegions)
      currentActiveRegionCode = normalizeRegionCode(nextActiveRegionCode || currentRegion?.code)
      rebuildNodeRing('同流派地区节点重排')
    },
    focusGuideStop(stop = {}) {
      if (Array.isArray(stop.position)) {
        player.focusPose({
          position: stop.position,
          yaw: Number.isFinite(stop.yaw) ? stop.yaw : cameraSpawn.yaw,
          pitch: Number.isFinite(stop.pitch) ? stop.pitch : cameraSpawn.pitch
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

function createRoomShell() {
  const group = new THREE.Group()
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: createRoomTexture('wall'),
    color: 0xc7b896,
    roughness: 0.88,
    metalness: 0.02
  })
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: createRoomTexture('floor'),
    color: 0x56301c,
    roughness: 0.72,
    metalness: 0.1
  })
  const ceilingMaterial = new THREE.MeshStandardMaterial({
    map: createRoomTexture('ceiling'),
    color: 0x2d1b12,
    roughness: 0.82,
    metalness: 0.02
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 29.6), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.36
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(27.6, 7.6), wallMaterial)
  backWall.position.set(0, 2.05, -11.82)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 7.6), wallMaterial.clone())
  leftWall.position.set(-14.05, 2.05, 0.6)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 7.6), wallMaterial.clone())
  rightWall.position.set(14.05, 2.05, 0.6)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(27.6, 29.6), ceilingMaterial)
  ceiling.position.set(0, 5.78, 0.6)
  ceiling.rotation.x = Math.PI / 2
  group.add(ceiling)

  const beamMaterial = new THREE.MeshStandardMaterial({
    color: 0x21130c,
    roughness: 0.78,
    metalness: 0.04
  })
  for (let i = 0; i < 8; i += 1) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(27.8, 0.14, 0.18), beamMaterial)
    beam.position.set(0, 5.48, -10.8 + i * 3.0)
    group.add(beam)
  }

  const dust = createDustField()
  group.add(dust)
  group.userData.update = (elapsed) => dust.userData.update?.(elapsed)
  return group
}

function createNarrativePath(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  const segments = []
  const stationMarkers = []
  const stationLabels = []

  for (let i = 0; i < narrativePathPoints.length - 1; i += 1) {
    const segment = createFloorPathSegment(narrativePathPoints[i], narrativePathPoints[i + 1], i % 2 ? 0x93efe5 : accent)
    group.add(segment)
    segments.push(segment)
  }

  narrativeStations.forEach((station) => {
    const marker = createNarrativeStationMarker(station, accent)
    marker.position.set(station.position[0], -1.245, station.position[1])
    group.add(marker)
    stationMarkers.push(marker)

    const label = createPlaneTextureMesh(
      createNarrativeStationTexture(station, accent),
      1.16,
      0.34,
      { opacity: 0.74 }
    )
    label.position.set(station.position[0], -0.2, station.position[1] + 0.56)
    group.add(label)
    stationLabels.push(label)
  })

  const entryGuide = createPlaneTextureMesh(
    createSmallLabelTexture('入场动线', 'EXHIBIT ROUTE', '沿地面光轨游走，也可自由靠近任一装置', accent),
    2.8,
    0.62,
    { opacity: 0.72 }
  )
  entryGuide.position.set(0, 0.26, 7.78)
  group.add(entryGuide)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const activeId = activeTarget?.id || ''
    segments.forEach((segment, index) => {
      const wave = 0.5 + Math.sin(elapsed * 1.2 - index * 0.44) * 0.5
      segment.material.opacity = 0.055 + wave * 0.035
      segment.scale.z = 0.82 + wave * 0.18
    })

    stationMarkers.forEach((marker, index) => {
      const station = narrativeStations[index]
      const active = station?.id === activeId
      marker.userData.update?.(elapsed, active)
    })

    stationLabels.forEach((label, index) => {
      const station = narrativeStations[index]
      const active = station?.id === activeId
      label.lookAt(camera.position.x, label.position.y, camera.position.z)
      label.material.opacity = THREE.MathUtils.lerp(label.material.opacity, active ? 0.96 : 0.56, 0.08)
      label.scale.setScalar(THREE.MathUtils.lerp(label.scale.x, active ? 1.12 : 1, 0.08))
    })

    entryGuide.lookAt(camera.position.x, entryGuide.position.y, camera.position.z)
    entryGuide.material.opacity = 0.52 + Math.sin(elapsed * 0.9) * 0.06
  }

  return group
}

function createFloorPathSegment(start, end, color) {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.hypot(dx, dz)
  const segment = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.012, 0.09),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  segment.position.set((start[0] + end[0]) / 2, -1.285, (start[1] + end[1]) / 2)
  segment.rotation.y = -Math.atan2(dz, dx)
  return segment
}

function createNarrativeStationMarker(station, accent) {
  const group = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.48, 80),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  ring.rotation.x = -Math.PI / 2
  group.add(ring)

  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.08, 32),
    new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  dot.rotation.x = -Math.PI / 2
  dot.position.y = 0.012
  group.add(dot)

  group.userData.stationId = station.id
  group.userData.update = (elapsed, active) => {
    const pulse = 0.5 + Math.sin(elapsed * 2.2) * 0.5
    ring.rotation.z = elapsed * (active ? 0.64 : 0.28)
    ring.material.opacity = active ? 0.36 + pulse * 0.16 : 0.14 + pulse * 0.04
    dot.material.opacity = active ? 0.72 + pulse * 0.18 : 0.34 + pulse * 0.08
    group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, active ? 1.34 : 1, 0.08))
  }
  return group
}

function createProjectionCore(region, puppetImages = []) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(0, 0, 0)
  let introStartedAt = null

  const baseMaterial = new THREE.MeshStandardMaterial({
    color: 0x11100e,
    roughness: 0.5,
    metalness: 0.32,
    emissive: accent,
    emissiveIntensity: 0.08
  })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.54, 1.82, 0.5, 96), baseMaterial)
  pedestal.position.y = -1.09
  group.add(pedestal)

  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(2.34, 2.34, 0.035, 128),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  plate.position.y = -0.82
  group.add(plate)

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1.24, 2.96, 72, 1, true),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  beam.position.y = 0.38
  group.add(beam)

  const rings = [1.48, 2.04, 2.52].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.018, 160),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? 0x93efe5 : accent,
        transparent: true,
        opacity: 0.24 - index * 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.position.y = -0.78 + index * 0.014
    ring.rotation.x = -Math.PI / 2
    group.add(ring)
    return ring
  })
  const theaterRings = createSchoolTheaterRings(accent)
  group.add(theaterRings)

  let puppetOrbit = createPuppetOrbitProjection(region, puppetImages)
  puppetOrbit.position.y = -0.08
  group.add(puppetOrbit)
  const retiringOrbits = []

  const title = createPlaneTextureMesh(createTitleTexture(region), 3.4, 0.82)
  title.position.set(0, 2.95, -1.08)
  title.material.opacity = 0
  group.add(title)

  group.userData.update = (elapsed, camera) => {
    if (introStartedAt === null) introStartedAt = elapsed
    const intro = smoothstep(0, 1.38, elapsed - introStartedAt)
    const baseIntro = smoothstep(0, 0.42, elapsed - introStartedAt)
    const ringIntro = smoothstep(0.16, 0.86, elapsed - introStartedAt)
    const orbitIntro = smoothstep(0.38, 1.22, elapsed - introStartedAt)
    const titleIntro = smoothstep(0.76, 1.28, elapsed - introStartedAt)

    pedestal.scale.setScalar(THREE.MathUtils.lerp(0.82, 1, baseIntro))
    plate.rotation.z = elapsed * 0.14
    plate.scale.setScalar(THREE.MathUtils.lerp(0.26, 1, ringIntro))
    plate.material.opacity = (0.16 + Math.sin(elapsed * 1.15) * 0.02) * ringIntro
    beam.scale.set(THREE.MathUtils.lerp(0.3, 1, orbitIntro), THREE.MathUtils.lerp(0.58, 1, orbitIntro), THREE.MathUtils.lerp(0.3, 1, orbitIntro))
    beam.material.opacity = (0.065 + Math.sin(elapsed * 1.2) * 0.016) * orbitIntro
    puppetOrbit.userData.setIntroProgress?.(orbitIntro)
    puppetOrbit.userData.update?.(elapsed, camera)
    for (let i = retiringOrbits.length - 1; i >= 0; i -= 1) {
      const orbit = retiringOrbits[i]
      orbit.userData.update?.(elapsed, camera)
      if (orbit.userData.outroDone) {
        retiringOrbits.splice(i, 1)
        group.remove(orbit)
        disposeObject(orbit)
      }
    }
    rings.forEach((ring, index) => {
      const itemIntro = smoothstep(0.12 + index * 0.12, 0.7 + index * 0.12, elapsed - introStartedAt)
      ring.rotation.z = elapsed * (index % 2 ? -0.18 : 0.14)
      ring.scale.setScalar(THREE.MathUtils.lerp(0.34, 1, itemIntro))
      ring.material.opacity = ((0.24 - index * 0.04) + Math.sin(elapsed * 1.5 + index) * 0.018) * itemIntro
    })
    theaterRings.userData.update?.(elapsed, intro)
    title.material.opacity = titleIntro
    title.position.y = 2.8 + titleIntro * 0.15
    title.lookAt(camera.position.x, title.position.y, camera.position.z)
  }

  group.userData.updatePuppetImages = (nextImages = []) => {
    const nextOrbit = createPuppetOrbitProjection(region, nextImages)
    nextOrbit.position.copy(puppetOrbit.position)
    nextOrbit.userData.restartReveal?.()
    puppetOrbit.userData.startOutro?.()
    retiringOrbits.push(puppetOrbit)
    puppetOrbit = nextOrbit
    group.add(puppetOrbit)
  }

  return group
}

function createPuppetOrbitProjection(region, puppetImages = []) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.userData.introProgress = 0
  let localRevealStartedAt = null
  let localRevealActive = false
  let outroStartedAt = null
  let outroActive = false
  const orbitRoot = new THREE.Group()
  orbitRoot.rotation.x = THREE.MathUtils.degToRad(-18)
  group.add(orbitRoot)

  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(2.82, 0.018, 12, 160),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  rail.rotation.x = Math.PI / 2
  rail.position.y = 0.92
  orbitRoot.add(rail)

  const ghostRail = new THREE.Mesh(
    new THREE.TorusGeometry(2.32, 0.01, 8, 144),
    new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  ghostRail.rotation.x = Math.PI / 2
  ghostRail.position.y = 0.82
  orbitRoot.add(ghostRail)

  const slides = createOrbitImageSet(puppetImages, region).map((image, index, images) => {
    const angle = (index / images.length) * Math.PI * 2
    const radius = 2.82
    const slide = createPuppetOrbitSlide(image, region, accent, index)
    slide.position.set(Math.cos(angle) * radius, 0.92, Math.sin(angle) * radius)
    slide.lookAt(0, 0.92, 0)
    slide.userData.baseAngle = angle
    orbitRoot.add(slide)
    return slide
  })

  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(2.46, 3.1, 1.86, 96, 1, true),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  halo.position.y = 0.8
  group.add(halo)

  const sourceLabel = createPlaneTextureMesh(
    createSmallLabelTexture(
      '真实皮影投影',
      'PUPPET ORBIT',
      summarizePuppetImageSources(puppetImages, region),
      accent
    ),
    2.7,
    0.68
  )
  sourceLabel.position.set(0, 2.48, 1.35)
  group.add(sourceLabel)

  group.userData.setIntroProgress = (value) => {
    group.userData.introProgress = THREE.MathUtils.clamp(value, 0, 1)
  }

  group.userData.restartReveal = () => {
    localRevealStartedAt = null
    localRevealActive = true
  }

  group.userData.startOutro = () => {
    outroStartedAt = null
    outroActive = true
    group.userData.outroDone = false
  }

  group.userData.update = (elapsed, camera) => {
    if (localRevealActive && localRevealStartedAt === null) localRevealStartedAt = elapsed
    const localReveal = localRevealActive
      ? smoothstep(0, 0.84, elapsed - localRevealStartedAt)
      : 1
    if (localRevealActive && localReveal >= 1) localRevealActive = false
    if (outroActive && outroStartedAt === null) outroStartedAt = elapsed
    const outro = outroActive
      ? 1 - smoothstep(0, 0.72, elapsed - outroStartedAt)
      : 1
    if (outroActive && outro <= 0.002) {
      group.userData.outroDone = true
    }
    const intro = Math.min(group.userData.introProgress ?? 1, localReveal) * outro
    orbitRoot.rotation.y = -elapsed * 0.28 + (1 - intro) * 0.62
    rail.material.opacity = (0.28 + Math.sin(elapsed * 1.3) * 0.055) * intro
    ghostRail.material.opacity = (0.14 + Math.sin(elapsed * 1.1 + 1.2) * 0.035) * intro
    halo.material.opacity = (0.038 + Math.sin(elapsed * 1.6) * 0.012) * intro
    slides.forEach((slide, index) => {
      const slideIntro = smoothstep(0.05 + index * 0.045, 0.5 + index * 0.045, intro)
      slide.position.y = 0.92 + Math.sin(elapsed * 1.25 + index * 0.8) * 0.045 - (1 - slideIntro) * 0.34
      slide.scale.setScalar(THREE.MathUtils.lerp(0.72, 1, slideIntro))
      slide.userData.update?.(elapsed, slideIntro)
    })
    sourceLabel.material.opacity = intro
    sourceLabel.lookAt(camera.position.x, sourceLabel.position.y, camera.position.z)
  }
  return group
}

function createSchoolTheaterRings(accent) {
  const group = new THREE.Group()
  const floorRings = []
  ;[3.35, 4.15, 4.95].forEach((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.026, 192),
      new THREE.MeshBasicMaterial({
        color: index === 1 ? 0x93efe5 : accent,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -1.302 + index * 0.008
    group.add(ring)
    floorRings.push(ring)
  })

  const wings = []
  ;[-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.45, 2.9),
      new THREE.MeshBasicMaterial({
        color: side < 0 ? accent : 0x93efe5,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    wing.position.set(side * 3.95, 0.84, -1.08)
    wing.rotation.y = side * -0.58
    group.add(wing)
    wings.push(wing)
  })

  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(4.65, 3.5, 1.4, 128, 1, true, 0, Math.PI),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  canopy.position.set(0, 2.25, -0.55)
  canopy.rotation.x = Math.PI / 2
  group.add(canopy)

  group.userData.update = (elapsed, intro = 1) => {
    floorRings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.08 : 0.06)
      ring.material.opacity = (0.042 + Math.sin(elapsed * 0.9 + index) * 0.014) * intro
    })
    wings.forEach((wing, index) => {
      wing.material.opacity = (0.035 + Math.sin(elapsed * 1.1 + index) * 0.012) * intro
      wing.scale.y = 1 + Math.sin(elapsed * 0.7 + index) * 0.035
    })
    canopy.material.opacity = (0.028 + Math.sin(elapsed * 0.8) * 0.01) * intro
    canopy.rotation.z = Math.sin(elapsed * 0.3) * 0.035
  }

  return group
}

function createPuppetOrbitSlide(image, region, accent, index) {
  const group = new THREE.Group()
  const sourceWeight = getPuppetSourceWeight(image)
  const sourceColor = getPuppetSourceColor(image, accent)
  const backing = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 1.84),
    new THREE.MeshBasicMaterial({
      color: sourceColor,
      transparent: true,
      opacity: image.sourceType === 'placeholder' ? 0.22 : 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.58),
    createPuppetImageMaterial(image, region)
  )
  art.position.z = 0.018
  art.position.y = 0.1

  const label = createPlaneTextureMesh(
    createOrbitSlideLabelTexture(image.title || '皮影人物', image.sourceType, accent, image.sourceLabel, image.qualityLabel),
    1.06,
    0.24
  )
  label.position.set(0, -0.78, 0.034)

  const sourceBand = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.04),
    new THREE.MeshBasicMaterial({
      color: sourceColor,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  sourceBand.position.set(0, 0.9, 0.036)

  group.add(backing, art, sourceBand, label)
  group.userData.update = (elapsed, intro = 1) => {
    const pulse = 0.92 + Math.sin(elapsed * 1.7 + index) * 0.05
    backing.material.opacity = ((image.sourceType === 'placeholder' ? 0.16 : 0.1) + pulse * 0.05 * sourceWeight) * intro
    art.material.opacity = (0.5 + sourceWeight * 0.42 + Math.sin(elapsed * 1.4 + index) * 0.035) * intro
    sourceBand.material.opacity = (0.08 + sourceWeight * 0.22 + Math.sin(elapsed * 1.9 + index) * 0.035) * intro
    sourceBand.scale.x = 0.72 + sourceWeight * 0.3
    label.material.opacity = intro
  }
  return group
}

function createPuppetImageMaterial(image, region) {
  const material = new THREE.MeshBasicMaterial({
    map: createPuppetImagePlaceholderTexture(image, region),
    transparent: true,
    opacity: image.sourceType === 'placeholder' ? 0.78 : 0.92,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const url = String(image?.fullUrl || '').trim()
  if (!url || image.sourceType === 'placeholder') return material

  loader.load(
    url,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      if (material.userData.disposed) {
        texture.dispose()
        return
      }
      let nextMap = texture
      try {
        nextMap = createPuppetProjectionTexture(image, region, texture.image)
        texture.dispose()
      } catch (err) {
        console.warn('[CloudShadow] Failed to compose puppet projection texture.', err)
      }
      material.map?.dispose()
      material.map = nextMap
      material.needsUpdate = true
    },
    undefined,
    () => {
      if (!material.userData.disposed) {
        material.map?.dispose()
        material.map = createPuppetImagePlaceholderTexture({ title: '皮影图片加载失败' }, region)
        material.needsUpdate = true
      }
    }
  )
  return material
}

function createOrbitImageSet(images = [], region) {
  const normalized = normalizePuppetImages(images)
  const count = Math.max(6, Math.min(10, normalized.length || 6))
  return Array.from({ length: count }, (_, index) => {
    if (normalized[index]) return normalized[index]
    return {
      id: `placeholder-${index}`,
      title: `${getRegionName(region) || '当前地区'}皮影素材整理中`,
      description: '',
      fullUrl: '',
      sourceType: 'placeholder',
      region: getRegionName(region)
    }
  })
}

function summarizePuppetImageSources(images = [], region) {
  const normalized = normalizePuppetImages(images)
  if (!normalized.length) return `${getRegionName(region) || '当前地区'}皮影人物素材整理中`
  const localCount = normalized.filter((image) => image.sourceType !== 'interactive-material').length
  if (localCount) return `已接入 ${localCount} 张当前地区皮影人物图片`
  return `已接入 ${normalized.length} 张通用皮影人物素材`
}

function createOrbitSlideLabelTexture(title, sourceType, accent, sourceLabel = '', qualityLabel = '') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(5,4,3,0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.42
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16)
  ctx.globalAlpha = 1
  ctx.fillStyle = sourceType === 'interactive-material' ? 'rgba(151,239,229,0.82)' : accentCss
  ctx.font = '700 24px sans-serif'
  ctx.textAlign = 'center'
  fitText(ctx, title || '皮影人物', canvas.width / 2, 54, 420)
  ctx.fillStyle = 'rgba(246,238,224,0.62)'
  ctx.font = '18px sans-serif'
  ctx.fillText(`${sourceLabel || getPuppetSourceLabel(sourceType)} · ${qualityLabel || getPuppetQualityLabel({ sourceType })}`, canvas.width / 2, 90)
  return toTexture(canvas)
}

function createRackSourceTagTexture(label, active, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = active ? 'rgba(244,199,111,0.86)' : 'rgba(7,6,5,0.72)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = active ? 'rgba(255,243,207,0.72)' : 'rgba(151,239,229,0.34)'
  ctx.lineWidth = 3
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16)
  ctx.fillStyle = active ? '#160f09' : accentCss
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  fitText(ctx, label, canvas.width / 2, 58, 320)
  return toTexture(canvas)
}

function createPuppetProjectionTexture(image = {}, region = {}, sourceImage = null) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  const accent = getAccentCss(region)
  const title = image?.title || `${getRegionName(region) || '当前地区'}皮影素材整理中`
  ctx.fillStyle = 'rgba(12,8,5,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const gradient = ctx.createRadialGradient(256, 292, 20, 256, 292, 330)
  gradient.addColorStop(0, accent)
  gradient.addColorStop(0.34, 'rgba(244,199,111,0.18)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  if (sourceImage?.width && sourceImage?.height) {
    const frame = { x: 46, y: 56, width: 420, height: 552 }
    const scale = Math.min(frame.width / sourceImage.width, frame.height / sourceImage.height)
    const width = sourceImage.width * scale
    const height = sourceImage.height * scale
    const x = frame.x + (frame.width - width) / 2
    const y = frame.y + (frame.height - height) / 2
    ctx.save()
    ctx.shadowColor = 'rgba(244,199,111,0.32)'
    ctx.shadowBlur = 24
    ctx.globalAlpha = 0.9
    ctx.drawImage(sourceImage, x, y, width, height)
    ctx.restore()
  } else {
    ctx.globalAlpha = 0.22
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.ellipse(256, 244, 92, 116, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(206, 362, 100, 190)
    ctx.globalAlpha = 1
  }

  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.54
  ctx.lineWidth = 5
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56)
  ctx.globalAlpha = 0.22
  for (let y = 72; y < 610; y += 42) {
    ctx.beginPath()
    ctx.moveTo(42, y)
    ctx.lineTo(470, y + 10)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  ctx.fillStyle = 'rgba(5,4,3,0.78)'
  ctx.fillRect(36, 626, canvas.width - 72, 96)
  ctx.strokeStyle = 'rgba(246,238,224,0.16)'
  ctx.strokeRect(36, 626, canvas.width - 72, 96)
  ctx.fillStyle = 'rgba(246,238,224,0.84)'
  ctx.font = '700 30px sans-serif'
  ctx.textAlign = 'center'
  wrapText(ctx, title, 68, 662, 376, 36, 2, 'center')

  const badge = image.sourceLabel || getPuppetSourceLabel(image.sourceType)
  ctx.fillStyle = image.sourceType === 'interactive-material' ? 'rgba(151,239,229,0.9)' : accent
  ctx.fillRect(34, 34, 116, 34)
  ctx.fillStyle = '#160f09'
  ctx.font = '700 20px sans-serif'
  ctx.fillText(badge, 92, 58)
  return toTexture(canvas)
}

function createPuppetImagePlaceholderTexture(image, region) {
  return createPuppetProjectionTexture(
    {
      ...image,
      title: image?.title || `${getRegionName(region) || '当前地区'}皮影素材整理中`,
      sourceType: image?.sourceType || 'placeholder'
    },
    region
  )
}

function getPuppetSourceLabel(sourceType = '', sourceTier = '') {
  if (sourceTier === 'current-region-character') return '当前地区人物'
  if (sourceTier === 'current-region-shadow') return '当前地区皮影'
  if (sourceTier === 'region-profile-character') return '地域档案人物'
  if (sourceTier === 'region-profile-shadow') return '地域档案'
  if (sourceType === 'daily-region-shadow') return '当前地区'
  if (sourceType === 'region-profile-media') return '地域档案'
  if (sourceType === 'interactive-material') return '通用素材'
  return '占位投影'
}

function getPuppetSourceWeight(image = {}) {
  const sourceTier = typeof image === 'string' ? '' : image.sourceTier
  const sourceType = typeof image === 'string' ? image : image.sourceType
  if (sourceTier === 'current-region-character') return 1
  if (sourceTier === 'current-region-shadow') return 0.88
  if (sourceTier === 'region-profile-character') return 0.78
  if (sourceTier === 'region-profile-shadow') return 0.64
  if (sourceTier === 'generic-character') return 0.38
  if (sourceType === 'daily-region-shadow') return 0.92
  if (sourceType === 'region-profile-media') return 0.68
  if (sourceType === 'interactive-material') return 0.38
  if (sourceType === 'placeholder') return 0.25
  return 0.58
}

function getPuppetSourceColor(image = {}, accent = 0xf4c76f) {
  const sourceTier = typeof image === 'string' ? '' : image.sourceTier
  const sourceType = typeof image === 'string' ? image : image.sourceType
  if (sourceTier === 'current-region-character') return accent
  if (sourceTier === 'current-region-shadow') return 0xf4c76f
  if (sourceTier === 'region-profile-character') return 0xfff0cf
  if (sourceTier === 'region-profile-shadow') return 0xd7c7a7
  if (sourceTier === 'generic-character') return 0x93efe5
  if (sourceType === 'interactive-material') return 0x93efe5
  if (sourceType === 'placeholder') return 0x4b3828
  return accent
}

function getPuppetSourceTier(image = {}) {
  if (image?.sourceTier) return image.sourceTier
  if (image?.sourceType === 'daily-region-shadow') return image?.personLike ? 'current-region-character' : 'current-region-shadow'
  if (image?.sourceType === 'region-profile-media') return image?.personLike ? 'region-profile-character' : 'region-profile-shadow'
  if (image?.sourceType === 'interactive-material') return 'generic-character'
  return image?.sourceType === 'placeholder' ? 'placeholder' : 'region-profile-shadow'
}

function getPuppetQualityLabel(image = {}) {
  const sourceTier = image?.sourceTier || getPuppetSourceTier(image)
  if (sourceTier === 'current-region-character') return '人物优先'
  if (sourceTier === 'current-region-shadow') return '地域皮影'
  if (sourceTier === 'region-profile-character') return '档案人物'
  if (sourceTier === 'region-profile-shadow') return '地域档案'
  if (sourceTier === 'generic-character') return '通用降权'
  return '占位'
}

function normalizePuppetImages(images = []) {
  const seen = new Set()
  return (Array.isArray(images) ? images : [])
    .map((image, index) => ({
      id: image?.id ?? `puppet-image-${index}`,
      title: image?.title || image?.name || image?.caption || '皮影人物',
      description: image?.description || image?.caption || '',
      fullUrl: image?.fullUrl || image?.imageFullUrl || image?.resolvedImageUrl || image?.imageUrl || image?.url || '',
      sourceType: image?.sourceType || 'region-profile-media',
      sourceLabel: image?.sourceLabel || getPuppetSourceLabel(image?.sourceType || 'region-profile-media', image?.sourceTier || getPuppetSourceTier(image)),
      sourceTier: image?.sourceTier || getPuppetSourceTier(image),
      qualityLabel: image?.qualityLabel || getPuppetQualityLabel(image),
      personLike: Boolean(image?.personLike),
      regionSpecific: Boolean(image?.regionSpecific),
      score: Number(image?.score || 0),
      region: image?.region || ''
    }))
    .filter((image) => {
      const key = image.fullUrl || image.id
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

function uniquePuppetImages(images = []) {
  const seen = new Set()
  return images.filter((image) => {
    const key = image?.fullUrl || image?.url || image?.id || image?.title
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function isActiveTarget(activeTarget, interactionType) {
  return activeTarget?.interactionType === interactionType
}

function createExhibitStations(region) {
  const group = new THREE.Group()
  group.add(createRegionDataSpine(region))
  group.add(createShapeGallery(region))
  group.add(createColorWall(region))
  group.add(createVoiceField(region))
  group.add(createPlaysScreen(region))
  group.userData.update = (elapsed, camera, activeTarget) => {
    group.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
  }
  return group
}

function createRegionDataSpine(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  const regionName = getRegionName(region) || '当前地区'
  const schoolName = region?.schoolName || '地域流派'
  const entries = [
    {
      id: 'school-core',
      kicker: 'SCHOOL NODE',
      title: '流派定位',
      body: `${schoolName} / 当前地区：${regionName}`,
      position: [0, 0.18, 4.82]
    },
    {
      id: 'shape',
      kicker: 'FORM DATA',
      title: '造型差异',
      body: region?.shapeFeatures || '造型资料整理中',
      position: [-8.55, 0.22, 1.48]
    },
    {
      id: 'color',
      kicker: 'COLOR DATA',
      title: '色彩线索',
      body: region?.colorFeatures || '色彩资料整理中',
      position: [8.55, 0.22, 1.48]
    },
    {
      id: 'voice',
      kicker: 'VOICE DATA',
      title: '唱腔声场',
      body: region?.singingFeatures || '唱腔资料整理中',
      position: [-5.92, 0.2, 6.16]
    },
    {
      id: 'plays',
      kicker: 'REPERTOIRE DATA',
      title: '剧目索引',
      body: region?.representativePlays || '代表剧目整理中',
      position: [-2.92, 0.2, -8.45]
    },
    {
      id: 'materials',
      kicker: 'ARCHIVE DATA',
      title: '素材来源',
      body: summarizeRegionArchive(region),
      position: [5.92, 0.2, -7.02]
    }
  ]

  const ribbons = entries.map((entry, index) => {
    const mesh = createPlaneTextureMesh(
      createRegionDataRibbonTexture(entry, accent),
      entry.id === 'school-core' ? 2.74 : 2.2,
      0.54,
      {
        opacity: 0.52,
        blending: THREE.AdditiveBlending
      }
    )
    mesh.position.set(entry.position[0], entry.position[1], entry.position[2])
    mesh.userData.baseY = entry.position[1]
    group.add(mesh)

    const underline = new THREE.Mesh(
      new THREE.PlaneGeometry(entry.id === 'school-core' ? 2.34 : 1.76, 0.018),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? 0x93efe5 : accent,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    underline.position.set(entry.position[0], entry.position[1] - 0.35, entry.position[2])
    underline.userData.baseY = entry.position[1] - 0.35
    group.add(underline)
    return { entry, mesh, underline }
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    ribbons.forEach(({ entry, mesh, underline }, index) => {
      const active = activeTarget?.interactionType === entry.id || (entry.id === 'school-core' && activeTarget?.interactionType === 'school-core')
      const wave = 0.5 + Math.sin(elapsed * 1.1 + index * 0.7) * 0.5
      mesh.lookAt(camera.position.x, mesh.position.y, camera.position.z)
      underline.lookAt(camera.position.x, underline.position.y, camera.position.z)
      mesh.material.opacity = THREE.MathUtils.lerp(mesh.material.opacity, active ? 0.94 : 0.42 + wave * 0.12, 0.08)
      underline.material.opacity = THREE.MathUtils.lerp(underline.material.opacity, active ? 0.36 + wave * 0.12 : 0.1 + wave * 0.04, 0.08)
      mesh.position.y = mesh.userData.baseY + Math.sin(elapsed * 0.62 + index) * 0.035
      underline.position.y = underline.userData.baseY + Math.sin(elapsed * 0.62 + index) * 0.035
      mesh.scale.setScalar(THREE.MathUtils.lerp(mesh.scale.x, active ? 1.08 : 1, 0.08))
      underline.scale.x = THREE.MathUtils.lerp(underline.scale.x, active ? 1.18 : 1, 0.08)
    })
  }

  return group
}

function createShapeGallery(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(-12.65, 0.64, -1.8)
  group.rotation.y = Math.PI / 2

  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x18100a,
    roughness: 0.52,
    metalness: 0.3,
    emissive: accent,
    emissiveIntensity: 0.055
  })
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.92, 24), railMaterial)
  rail.rotation.z = Math.PI / 2
  rail.position.set(0, 2.02, 0)
  group.add(rail)

  const cutouts = []
  for (let i = 0; i < 5; i += 1) {
    const cutout = createPlaneTextureMesh(createShapeCutoutTexture(i, accent), 0.62, 1.14, {
      opacity: 0.72,
      blending: THREE.AdditiveBlending
    })
    cutout.position.set(-1.16 + i * 0.58, 1.14 + Math.sin(i) * 0.08, 0.035 + i * 0.012)
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.62 + i * 0.035, 8),
      new THREE.MeshBasicMaterial({ color: 0xf4c76f, transparent: true, opacity: 0.42 })
    )
    string.position.set(cutout.position.x, 1.74, 0.016)
    group.add(string, cutout)
    cutouts.push(cutout)
  }

  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.24, 2.24),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  backGlow.position.set(0, 1.1, -0.035)
  group.add(backGlow)

  const label = createPlaneTextureMesh(createSmallLabelTexture('造型廊', 'FORM GALLERY', '悬挂影人剪影与镂空纹样', accent), 2.42, 0.62)
  label.position.set(0, -0.18, 0.04)
  group.add(label)

  const focusPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.46),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  focusPlate.position.set(0, 1.18, -0.02)
  group.add(focusPlate)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = isActiveTarget(activeTarget, 'shape')
    const focusIndex = Math.floor(elapsed * 0.72) % cutouts.length
    backGlow.material.opacity = active
      ? 0.09 + Math.sin(elapsed * 1.8) * 0.026
      : 0.04 + Math.sin(elapsed * 1.2) * 0.014
    focusPlate.material.opacity = THREE.MathUtils.lerp(
      focusPlate.material.opacity,
      active ? 0.18 + Math.sin(elapsed * 2.1) * 0.05 : 0,
      0.08
    )
    focusPlate.position.x = THREE.MathUtils.lerp(
      focusPlate.position.x,
      active ? cutouts[focusIndex]?.position.x || 0 : 0,
      0.08
    )
    cutouts.forEach((cutout, index) => {
      const focused = active && index === focusIndex
      cutout.position.y = 1.14 + Math.sin(elapsed * 0.9 + index) * 0.055
      cutout.rotation.z = Math.sin(elapsed * 0.72 + index) * 0.035
      cutout.material.opacity = focused
        ? 0.9 + Math.sin(elapsed * 2.2) * 0.08
        : 0.56 + Math.sin(elapsed * 1.1 + index) * 0.08
      cutout.scale.setScalar(THREE.MathUtils.lerp(cutout.scale.x, focused ? 1.18 : active ? 0.92 : 1, 0.08))
    })
  }
  return group
}

function createColorWall(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(12.65, 1.1, -1.8)
  group.rotation.y = -Math.PI / 2
  const backing = new THREE.Mesh(
    new THREE.PlaneGeometry(3.35, 2.35),
    new THREE.MeshBasicMaterial({
      color: 0x0b0806,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  group.add(backing)

  const colors = createSchoolColorSet(accent)
  const swatches = []
  colors.forEach((color, index) => {
    const swatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.34 - index * 0.09, 0.055),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
      })
    )
    swatch.position.set(-1.08 + index * 0.54, -0.1 + index * 0.035, 0.065)
    group.add(swatch)
    swatches.push(swatch)
  })
  for (let i = 0; i < 8; i += 1) {
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(2.86 - i * 0.12, 0.012),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x93efe5 : accent,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    line.position.set(0, -1.0 + i * 0.28, 0.08)
    line.rotation.z = (i - 3.5) * 0.04
    group.add(line)
  }
  const label = createPlaneTextureMesh(createSmallLabelTexture('色彩墙', 'COLOR WALL', '流派色片与透光纹样', accent), 2.42, 0.62)
  label.position.set(0, -1.52, 0.08)
  group.add(label)
  const spectrumRail = new THREE.Mesh(
    new THREE.PlaneGeometry(3.04, 0.08),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  spectrumRail.position.set(0, 0.92, 0.085)
  group.add(spectrumRail)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = isActiveTarget(activeTarget, 'color')
    spectrumRail.material.opacity = THREE.MathUtils.lerp(
      spectrumRail.material.opacity,
      active ? 0.2 + Math.sin(elapsed * 2.2) * 0.04 : 0,
      0.08
    )
    swatches.forEach((swatch, index) => {
      const activeOffset = active ? Math.sin(index * 0.9 + elapsed * 0.52) * 0.2 : 0
      swatch.position.y = THREE.MathUtils.lerp(
        swatch.position.y,
        -0.1 + index * 0.035 + activeOffset,
        0.08
      )
      swatch.scale.y = THREE.MathUtils.lerp(swatch.scale.y, active ? 1.16 + index * 0.04 : 1, 0.08)
      swatch.material.opacity = active
        ? 0.86 + Math.sin(elapsed * 1.7 + index * 0.7) * 0.12
        : 0.68 + Math.sin(elapsed * 1.35 + index * 0.7) * 0.16
    })
  }
  return group
}

function createVoiceField(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(-8.4, -0.86, 7.2)

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 1.02, 0.18, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0f0d0a,
      roughness: 0.5,
      metalness: 0.24,
      emissive: accent,
      emissiveIntensity: 0.06
    })
  )
  group.add(base)

  const label = createPlaneTextureMesh(
    createSmallLabelTexture('唱腔声场', 'VOICE FIELD', '频谱光柱与地面声波', accent),
    2.24,
    1.12
  )
  label.position.set(0, 1.34, -0.1)
  group.add(label)

  const bars = []
  const waveRings = []
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.46, 0.035),
      new THREE.MeshBasicMaterial({
        color: i % 3 ? accent : 0x93efe5,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending
      })
    )
    bar.position.set(Math.cos(angle) * 0.92, 0.55, Math.sin(angle) * 0.92)
    bar.rotation.y = -angle
    group.add(bar)
    bars.push(bar)
  }
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.72 + i * 0.32, 0.74 + i * 0.32, 96),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x93efe5 : accent,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.12 + i * 0.012
    group.add(ring)
    waveRings.push(ring)
  }

  const voiceGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 0.62, 1.8, 64, 1, true),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  voiceGlow.position.y = 0.86
  group.add(voiceGlow)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = isActiveTarget(activeTarget, 'voice')
    label.lookAt(camera.position.x, label.position.y + group.position.y, camera.position.z)
    voiceGlow.material.opacity = THREE.MathUtils.lerp(
      voiceGlow.material.opacity,
      active ? 0.09 + Math.sin(elapsed * 2.4) * 0.025 : 0,
      0.08
    )
    voiceGlow.rotation.y = elapsed * 0.28
    bars.forEach((bar, index) => {
      const scale = 0.7 + Math.abs(Math.sin(elapsed * (active ? 3.4 : 2.4) + index * 0.52)) * (active ? 2.6 : 1.8)
      bar.scale.y = scale
      bar.material.opacity = active ? 0.58 + scale * 0.1 : 0.48 + scale * 0.12
    })
    waveRings.forEach((ring, index) => {
      ring.rotation.z = elapsed * ((active ? 0.26 : 0.16) + index * 0.05)
      ring.scale.setScalar((active ? 1.12 : 0.94) + Math.sin(elapsed * 1.1 + index) * (active ? 0.1 : 0.06))
      ring.material.opacity = (active ? 0.18 : 0.1) + Math.sin(elapsed * 1.4 + index) * 0.035
    })
  }
  return group
}

function createPlaysScreen(region) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(0, 1.2, -10.95)

  const frameMaterial = new THREE.MeshStandardMaterial({
    color: 0x120c07,
    roughness: 0.58,
    metalness: 0.18,
    emissive: accent,
    emissiveIntensity: 0.04
  })
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(4.75, 2.46), frameMaterial)
  backing.position.z = -0.035
  group.add(backing)
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.08, 0.18, 0.18), frameMaterial.clone())
  topBeam.position.set(0, 1.38, 0.05)
  const leftCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 2.56),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false })
  )
  leftCurtain.position.set(-2.18, 0, 0.06)
  const rightCurtain = leftCurtain.clone()
  rightCurtain.position.x = 2.18
  group.add(topBeam, leftCurtain, rightCurtain)
  const screen = createPlaneTextureMesh(
    createPlaysTexture(region?.representativePlays || '代表剧目整理中', accent),
    4.42,
    2.14
  )
  group.add(screen)

  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(4.94, 2.62),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  curtain.position.z = 0.025
  group.add(curtain)
  const stageBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 2.1),
    new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  stageBeam.position.z = 0.04
  group.add(stageBeam)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = isActiveTarget(activeTarget, 'plays')
    curtain.material.opacity = active
      ? 0.08 + Math.sin(elapsed * 2.0) * 0.024
      : 0.04 + Math.sin(elapsed * 1.6) * 0.016
    stageBeam.material.opacity = THREE.MathUtils.lerp(
      stageBeam.material.opacity,
      active ? 0.12 + Math.sin(elapsed * 1.8) * 0.028 : 0,
      0.08
    )
    leftCurtain.position.x = THREE.MathUtils.lerp(
      leftCurtain.position.x,
      active ? -2.42 : -2.18 + Math.sin(elapsed * 0.8) * 0.035,
      0.08
    )
    rightCurtain.position.x = THREE.MathUtils.lerp(
      rightCurtain.position.x,
      active ? 2.42 : 2.18 - Math.sin(elapsed * 0.8) * 0.035,
      0.08
    )
    screen.scale.setScalar(THREE.MathUtils.lerp(screen.scale.x, active ? 1.035 : 1, 0.08))
  }
  return group
}

function createMaterialRack(region, puppetImages = []) {
  const group = new THREE.Group()
  const accent = getAccent(region)
  group.position.set(8.4, 0.38, -8.2)
  group.rotation.y = -Math.PI * 0.34

  const centerImages = normalizePuppetImages(puppetImages)
    .filter((image) => image.sourceType !== 'placeholder')
    .slice(0, 6)
    .map((image) => ({ ...image, centerLinked: true }))
  const regionImages = Array.isArray(region?.images)
    ? region.images.slice(0, 6).map((image) => ({ ...image, centerLinked: false }))
    : []
  const frames = uniquePuppetImages([...centerImages, ...regionImages]).slice(0, 6)
  const displayFrames = frames.length ? frames : Array.from({ length: 6 }, (_, index) => ({
    title: `素材 ${index + 1}`,
    centerLinked: false
  }))
  const rackMaterial = new THREE.MeshStandardMaterial({
    color: 0x17100a,
    roughness: 0.55,
    metalness: 0.24,
    emissive: accent,
    emissiveIntensity: 0.05
  })
  for (let i = 0; i < 2; i += 1) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 0.12), rackMaterial)
    rail.position.set(0, 0.42 + i * 1.02, -0.04)
    group.add(rail)
  }

  const linkGlows = []
  const orbitBeams = []
  const sourceTags = []
  displayFrames.forEach((image, index) => {
    const frame = new THREE.Group()
    const col = index % 3
    const row = Math.floor(index / 3)
    frame.position.set(-1.16 + col * 1.16, 0.76 + row * 0.92, 0)

    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.68),
      new THREE.MeshStandardMaterial({
        color: 0x0b0907,
        roughness: 0.48,
        metalness: 0.18,
        emissive: accent,
        emissiveIntensity: 0.035
      })
    )
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.54),
      createImageMaterial(image, region)
    )
    art.position.z = 0.026
    const linkGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.76),
      new THREE.MeshBasicMaterial({
        color: image.centerLinked ? accent : 0x93efe5,
        transparent: true,
        opacity: image.centerLinked ? 0.16 : 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    linkGlow.position.z = -0.018
    const orbitBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.026),
      new THREE.MeshBasicMaterial({
        color: image.centerLinked ? accent : 0x93efe5,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    orbitBeam.position.set(-0.62, 0.02, -0.03)
    orbitBeam.rotation.z = index % 2 ? -0.18 : 0.18
    const sourceTag = createPlaneTextureMesh(
      createRackSourceTagTexture(image.centerLinked ? 'CENTER ORBIT' : (image.sourceLabel || 'ARCHIVE'), image.centerLinked, accent),
      0.72,
      0.16
    )
    sourceTag.position.set(0, -0.43, 0.034)
    frame.add(linkGlow, back, art, orbitBeam, sourceTag)
    group.add(frame)
    linkGlows.push(linkGlow)
    orbitBeams.push(orbitBeam)
    sourceTags.push(sourceTag)
  })

  const label = createPlaneTextureMesh(createSmallLabelTexture('素材影架', 'MATERIAL RACK', '中心投影素材与地域档案联动', accent), 2.7, 0.64)
  label.position.set(0, 2.12, 0.02)
  group.add(label)
  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = isActiveTarget(activeTarget, 'materials')
    linkGlows.forEach((glow, index) => {
      const linked = displayFrames[index]?.centerLinked
      glow.material.opacity = linked
        ? (active ? 0.22 : 0.12) + Math.sin(elapsed * 1.6 + index) * 0.05
        : (active ? 0.07 : 0.03) + Math.sin(elapsed * 0.9 + index) * 0.01
      glow.scale.setScalar(THREE.MathUtils.lerp(glow.scale.x, active && linked ? 1.1 : 1, 0.08))
    })
    orbitBeams.forEach((beam, index) => {
      const linked = displayFrames[index]?.centerLinked
      beam.material.opacity = THREE.MathUtils.lerp(
        beam.material.opacity,
        active ? (linked ? 0.24 : 0.08) + Math.sin(elapsed * 2.4 + index) * 0.025 : 0,
        0.08
      )
      beam.scale.x = THREE.MathUtils.lerp(beam.scale.x, active ? 1.25 : 0.7, 0.08)
    })
    sourceTags.forEach((tag, index) => {
      const linked = displayFrames[index]?.centerLinked
      tag.material.opacity = THREE.MathUtils.lerp(tag.material.opacity, active || linked ? 0.96 : 0.72, 0.08)
    })
    label.material.opacity = THREE.MathUtils.lerp(label.material.opacity, active ? 0.96 : 0.72, 0.08)
  }
  return group
}

function createRegionNodeRing(regions, activeCode, currentRegion, registerTarget) {
  const group = new THREE.Group()
  const nodes = uniqueRegions(regions.length ? regions : [currentRegion].filter(Boolean))
  const accent = getAccent(currentRegion)
  const radius = 5.45
  let introStartedAt = null
  let activeAngle = -Math.PI / 2

  nodes.forEach((region, index) => {
    const code = normalizeRegionCode(region?.code || region?.regionCode || region?.region_code)
    const angle = -Math.PI / 2 + (index / Math.max(nodes.length, 1)) * Math.PI * 2
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const active = code && code === activeCode
    if (active) activeAngle = angle
    const node = createRegionNode(region, active, accent)
    node.position.set(x, -0.74, z)
    node.rotation.y = -angle + Math.PI / 2
    group.add(node)

    if (code) {
      registerTarget({
        id: `region-node-${code}`,
        interactionType: 'region-node',
        title: getRegionName(region),
        prompt: active ? `${getRegionName(region)} 已选中` : `E 切换到 ${getRegionName(region)}`,
        position: [x, z],
        interactionRadius: active ? 1.78 : 2.1,
        region
      })
    }
  })

  const flowCursor = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 24, 16),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  flowCursor.position.set(Math.cos(activeAngle) * radius, -0.42, Math.sin(activeAngle) * radius)
  group.add(flowCursor)

  group.userData.update = (elapsed) => {
    if (introStartedAt === null) introStartedAt = elapsed
    const intro = smoothstep(0, 0.72, elapsed - introStartedAt)
    group.children.forEach((node, index) => {
      const nodeIntro = smoothstep(index * 0.035, 0.42 + index * 0.035, intro)
      const pulse = 0.95 + Math.sin(elapsed * 1.7 + index) * 0.035
      node.scale.setScalar((node.userData.active ? 1.08 + Math.sin(elapsed * 2) * 0.045 : pulse) * nodeIntro)
      node.userData.update?.(elapsed, nodeIntro)
    })
    const flowIntro = smoothstep(0.12, 0.96, elapsed - introStartedAt)
    const travelAngle = activeAngle - (1 - flowIntro) * Math.PI * 1.2 + Math.sin(elapsed * 1.4) * 0.025
    flowCursor.position.set(Math.cos(travelAngle) * radius, -0.42 + Math.sin(elapsed * 2.2) * 0.035, Math.sin(travelAngle) * radius)
    flowCursor.material.opacity = (0.44 + flowIntro * 0.48) * (0.9 + Math.sin(elapsed * 2.6) * 0.1)
  }
  return group
}

function createRegionNode(region, active, accent) {
  const group = new THREE.Group()
  group.userData.active = active
  const color = active ? accent : 0x93efe5
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.12, 48),
    new THREE.MeshStandardMaterial({
      color: 0x100c08,
      roughness: 0.45,
      metalness: 0.28,
      emissive: color,
      emissiveIntensity: active ? 0.18 : 0.08
    })
  )
  group.add(base)
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 64),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: active ? 0.42 : 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  glow.rotation.x = -Math.PI / 2
  glow.position.y = 0.07
  group.add(glow)

  const label = createPlaneTextureMesh(createNodeLabelTexture(getRegionName(region), active, color), 0.92, 0.28)
  label.position.set(0, 0.48, 0)
  group.add(label)

  group.userData.update = (elapsed, intro = 1) => {
    glow.rotation.z = elapsed * (active ? 0.42 : 0.24)
    glow.material.opacity = ((active ? 0.38 : 0.18) + Math.sin(elapsed * 1.8) * 0.05) * intro
    label.material.opacity = intro
  }
  return group
}

function createImageMaterial(image, region) {
  const material = new THREE.MeshBasicMaterial({
    map: createImagePlaceholderTexture(image, region),
    transparent: true
  })
  const url = String(image?.fullUrl || '').trim()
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
        material.map = createImagePlaceholderTexture({ title: '素材加载失败' }, region)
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

function createRoomTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = type === 'floor' ? '#4d2a17' : type === 'ceiling' ? '#26170f' : '#b7a684'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = seededUnit(i, 19.73) > 0.5 ? 'rgba(255,244,210,0.055)' : 'rgba(0,0,0,0.055)'
    ctx.fillRect(
      seededUnit(i, 37.91) * 512,
      seededUnit(i, 71.47) * 512,
      seededUnit(i, 23.13) * 5 + 1,
      seededUnit(i, 89.64) * 3 + 1
    )
  }
  ctx.strokeStyle = type === 'wall' ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.2)'
  for (let i = 0; i < 28; i += 1) {
    const y = i * 18 + seededUnit(i, 43.22) * 12
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(150, y + 16, 330, y - 18, 512, y + 8)
    ctx.stroke()
  }

  if (type === 'floor') {
    drawImmersiveFloorMarks(ctx)
  } else if (type === 'wall') {
    drawImmersiveWallMarks(ctx)
  } else {
    drawImmersiveCeilingMarks(ctx)
  }

  const texture = toTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'wall' ? 2 : 3, type === 'wall' ? 1.4 : 3)
  return texture
}

function drawImmersiveFloorMarks(ctx) {
  ctx.save()
  ctx.translate(256, 256)
  ctx.strokeStyle = 'rgba(244,199,111,0.18)'
  ctx.lineWidth = 4
  ctx.strokeRect(-162, -162, 324, 324)
  ctx.strokeStyle = 'rgba(147,239,229,0.13)'
  ctx.lineWidth = 2
  ctx.strokeRect(-118, -118, 236, 236)

  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * 36, Math.sin(angle) * 36)
    ctx.lineTo(Math.cos(angle) * 224, Math.sin(angle) * 224)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(255,244,210,0.09)'
  ctx.lineWidth = 1
  for (let i = -4; i <= 4; i += 1) {
    ctx.beginPath()
    ctx.moveTo(-236, i * 42)
    ctx.bezierCurveTo(-80, i * 30, 88, i * 54, 236, i * 38)
    ctx.stroke()
  }
  ctx.restore()
}

function drawImmersiveWallMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(244,199,111,0.12)'
  ctx.lineWidth = 3
  ;[
    [54, 72, 156, 222],
    [302, 78, 146, 206],
    [92, 318, 176, 118],
    [322, 340, 132, 94]
  ].forEach(([x, y, width, height]) => {
    ctx.strokeRect(x, y, width, height)
    ctx.fillStyle = 'rgba(64,38,22,0.1)'
    ctx.fillRect(x + 12, y + height - 22, width - 24, 8)
  })

  ctx.strokeStyle = 'rgba(147,239,229,0.1)'
  ctx.lineWidth = 2
  for (let i = 0; i < 8; i += 1) {
    const x = 54 + i * 58
    ctx.beginPath()
    ctx.moveTo(x, 46)
    ctx.bezierCurveTo(x - 24, 150, x + 30, 284, x - 8, 470)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  for (let i = 0; i < 14; i += 1) {
    const x = 42 + seededUnit(i, 17.2) * 430
    const y = 52 + seededUnit(i, 48.6) * 400
    ctx.beginPath()
    ctx.ellipse(x, y, 18 + seededUnit(i, 78.1) * 38, 8 + seededUnit(i, 26.4) * 18, seededUnit(i, 91.3) * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawImmersiveCeilingMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(244,199,111,0.1)'
  ctx.lineWidth = 8
  for (let y = 54; y < 512; y += 88) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(512, y + Math.sin(y) * 6)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(147,239,229,0.07)'
  ctx.lineWidth = 2
  for (let x = 70; x < 512; x += 92) {
    ctx.beginPath()
    ctx.moveTo(x, 24)
    ctx.lineTo(x + Math.sin(x) * 8, 488)
    ctx.stroke()
  }
  ctx.restore()
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

function createTitleTexture(region) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const accent = getAccentCss(region)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.45
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
  ctx.globalAlpha = 1
  ctx.fillStyle = accent
  ctx.font = '700 74px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(region?.schoolName || '地域流派', canvas.width / 2, 108)
  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '34px sans-serif'
  ctx.fillText(`当前地区：${region?.provinceName || '待选择'}`, canvas.width / 2, 170)
  return toTexture(canvas)
}

function createPanelTexture(title, subtitle, body, accent, icon) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(8,7,6,0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 3
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 24px monospace'
  ctx.fillText(subtitle, 58, 68)
  ctx.fillStyle = accentCss
  ctx.font = '700 54px sans-serif'
  ctx.fillText(title, 58, 132)
  drawPanelIcon(ctx, icon, accentCss)
  ctx.fillStyle = 'rgba(246,238,224,0.78)'
  ctx.font = '28px sans-serif'
  wrapText(ctx, body || '资料整理中', 58, 232, 648, 43, 8)
  return toTexture(canvas)
}

function createSmallLabelTexture(title, subtitle, body, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 384
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(7,6,5,0.76)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.42
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 22px monospace'
  ctx.fillText(subtitle, 48, 58)
  ctx.fillStyle = accentCss
  ctx.font = '700 46px sans-serif'
  ctx.fillText(title, 48, 116)
  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '26px sans-serif'
  wrapText(ctx, body || '资料整理中', 48, 174, 668, 38, 4)
  return toTexture(canvas)
}

function createRegionDataRibbonTexture(entry, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0)
  gradient.addColorStop(0, 'rgba(0,0,0,0.1)')
  gradient.addColorStop(0.16, 'rgba(6,5,4,0.72)')
  gradient.addColorStop(0.84, 'rgba(6,5,4,0.72)')
  gradient.addColorStop(1, 'rgba(0,0,0,0.1)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.34
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 22px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(entry.kicker, 42, 54)
  ctx.fillStyle = accentCss
  ctx.font = '800 34px "Microsoft YaHei", sans-serif'
  ctx.fillText(entry.title, 42, 100)
  ctx.fillStyle = 'rgba(246,238,224,0.72)'
  ctx.font = '24px "Microsoft YaHei", sans-serif'
  wrapText(ctx, compactText(entry.body), 42, 140, 684, 30, 2)
  return toTexture(canvas)
}

function createNarrativeStationTexture(station, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(7,6,5,0.62)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.42
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 22px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`${station.index} / ${station.subtitle}`, 30, 48)
  ctx.fillStyle = accentCss
  ctx.font = '800 42px sans-serif'
  ctx.fillText(station.title, 30, 106)
  ctx.fillStyle = 'rgba(246,238,224,0.54)'
  ctx.font = '18px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('PRESS E WHEN NEAR', 30, 136)
  return toTexture(canvas)
}

function createPlaysTexture(text, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.fillStyle = 'rgba(9,6,4,0.86)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accentCss
  ctx.globalAlpha = 0.44
  ctx.lineWidth = 4
  ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 26px monospace'
  ctx.fillText('REPERTOIRE SCREEN', 58, 76)
  ctx.fillStyle = accentCss
  ctx.font = '700 58px sans-serif'
  ctx.fillText('剧目影幕', 58, 146)
  const plays = splitPlays(text)
  ctx.font = '700 34px sans-serif'
  plays.slice(0, 6).forEach((play, index) => {
    const x = 76 + (index % 2) * 430
    const y = 226 + Math.floor(index / 2) * 74
    ctx.fillStyle = 'rgba(246,238,224,0.84)'
    ctx.fillText(play, x, y)
    ctx.fillStyle = accentCss
    ctx.fillRect(x - 22, y - 24, 6, 30)
  })
  if (!plays.length) {
    ctx.fillStyle = 'rgba(246,238,224,0.76)'
    ctx.font = '32px sans-serif'
    wrapText(ctx, text || '代表剧目整理中', 76, 232, 860, 44, 5)
  }
  return toTexture(canvas)
}

function createNodeLabelTexture(label, active, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  const colorCss = `#${color.toString(16).padStart(6, '0')}`
  ctx.fillStyle = active ? 'rgba(0,0,0,0.66)' : 'rgba(0,0,0,0.44)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss
  ctx.globalAlpha = active ? 0.72 : 0.42
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss
  ctx.font = '700 52px sans-serif'
  ctx.textAlign = 'center'
  fitText(ctx, label || '地区', canvas.width / 2, 100, 430)
  return toTexture(canvas)
}

function createImagePlaceholderTexture(image, region) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 336
  const ctx = canvas.getContext('2d')
  const accent = getAccentCss(region)
  ctx.fillStyle = 'rgba(12,9,6,0.92)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.42
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32)
  ctx.globalAlpha = 0.16
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.ellipse(256, 145, 118, 72, -0.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(246,238,224,0.82)'
  ctx.font = '700 28px sans-serif'
  ctx.textAlign = 'center'
  wrapText(ctx, image?.title || image?.caption || '地域素材', 52, 222, 408, 34, 3, 'center')
  return toTexture(canvas)
}

function createShapeCutoutTexture(index, accent) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  const accentCss = `#${accent.toString(16).padStart(6, '0')}`
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(4,3,2,0.74)'
  ctx.strokeStyle = accentCss
  ctx.lineWidth = 6
  ctx.save()
  ctx.translate(192, 64)
  ctx.beginPath()
  ctx.ellipse(0, 72, 54 + index * 2, 70, Math.sin(index) * 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-48, 150)
  ctx.bezierCurveTo(-78, 238, -62, 360, -92, 484)
  ctx.lineTo(92, 484)
  ctx.bezierCurveTo(62, 360, 78, 238, 48, 150)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.globalAlpha = 0.82
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath()
    ctx.ellipse(-42 + i * 21, 248 + Math.sin(index + i) * 28, 8, 17, 0.4, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 0.32
  ctx.fillStyle = accentCss
  ctx.beginPath()
  ctx.arc(-24, 76, 7, 0, Math.PI * 2)
  ctx.arc(24, 76, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return toTexture(canvas)
}

function createDustField() {
  const group = new THREE.Group()
  const count = 720
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (seededUnit(i, 16.87) - 0.5) * 26.4
    positions[i * 3 + 1] = seededUnit(i, 50.39) * 5.7 - 1.1
    positions[i * 3 + 2] = seededUnit(i, 88.13) * 24.4 - 11.2
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xf4c76f,
      size: 0.018,
      transparent: true,
      opacity: 0.32,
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

function createRegionSwitchField() {
  const group = new THREE.Group()
  group.position.set(0, -0.72, 0)
  group.visible = false
  let startedAt = 0
  let active = false
  let label = null
  const syncPoints = [
    { id: 'shape', title: 'FORM', point: [-11.4, -1.8], color: 0xf4c76f },
    { id: 'color', title: 'COLOR', point: [11.4, -1.8], color: 0x93efe5 },
    { id: 'voice', title: 'VOICE', point: [-8.4, 7.2], color: 0x93efe5 },
    { id: 'plays', title: 'PLAYS', point: [0, -9.6], color: 0xf4c76f },
    { id: 'materials', title: 'ARCHIVE', point: [8.4, -8.2], color: 0x93efe5 }
  ]

  const rings = [2.35, 3.42, 5.18].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.035, 160),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? 0x93efe5 : 0xf4c76f,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = index * 0.018
    group.add(ring)
    return ring
  })

  const sweep = new THREE.Mesh(
    new THREE.CircleGeometry(5.45, 96, 0, Math.PI * 0.34),
    new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  sweep.rotation.x = -Math.PI / 2
  sweep.position.y = 0.08
  group.add(sweep)

  const syncBeams = syncPoints.map((item, index) => {
    const length = Math.hypot(item.point[0], item.point[1])
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.012, 0.052),
      new THREE.MeshBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    beam.position.set(item.point[0] / 2, -0.53, item.point[1] / 2)
    beam.rotation.y = -Math.atan2(item.point[1], item.point[0])
    beam.userData.index = index
    group.add(beam)

    const ping = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.34, 64),
      new THREE.MeshBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ping.position.set(item.point[0], -0.51, item.point[1])
    ping.rotation.x = -Math.PI / 2
    ping.userData.index = index
    group.add(ping)

    const tag = createPlaneTextureMesh(
      createSmallLabelTexture('展项刷新', item.title, '当前地区数据已重新投影', item.color),
      1.55,
      0.38,
      { opacity: 0 }
    )
    tag.position.set(item.point[0], 1.24, item.point[1])
    tag.userData.index = index
    group.add(tag)
    return { beam, ping, tag }
  })

  function updateLabel(text) {
    if (label) {
      group.remove(label)
      disposeObject(label)
    }
    label = createPlaneTextureMesh(createSmallLabelTexture('节点同步', 'REGION SYNC', text, 0xf4c76f), 2.52, 0.62)
    label.position.set(0, 1.64, 2.92)
    group.add(label)
  }

  group.userData.trigger = (text = '当前地区') => {
    startedAt = 0
    active = true
    group.visible = true
    updateLabel(text)
  }

  group.userData.update = (elapsed, camera) => {
    if (!active) return
    if (!startedAt) startedAt = elapsed
    const age = elapsed - startedAt
    const intro = smoothstep(0, 0.28, age)
    const outro = 1 - smoothstep(0.82, 1.28, age)
    const alpha = intro * outro
    rings.forEach((ring, index) => {
      ring.scale.setScalar(0.82 + smoothstep(0.04 * index, 0.58 + 0.04 * index, age) * 0.28)
      ring.rotation.z = elapsed * (index % 2 ? -0.38 : 0.42)
      ring.material.opacity = (0.26 - index * 0.045) * alpha
    })
    sweep.rotation.z = elapsed * 1.25
    sweep.material.opacity = 0.16 * alpha
    syncBeams.forEach(({ beam, ping, tag }, index) => {
      const beamIntro = smoothstep(0.12 + index * 0.055, 0.54 + index * 0.055, age)
      const beamOutro = 1 - smoothstep(0.84 + index * 0.035, 1.26 + index * 0.035, age)
      const beamAlpha = beamIntro * beamOutro
      beam.material.opacity = 0.18 * beamAlpha
      beam.scale.x = 0.22 + beamIntro * 0.78
      ping.material.opacity = (0.26 + Math.sin(elapsed * 2.8 + index) * 0.08) * beamAlpha
      ping.scale.setScalar(0.72 + beamIntro * 0.56 + Math.sin(elapsed * 2 + index) * 0.06)
      tag.material.opacity = 0.68 * beamAlpha
      tag.lookAt(camera.position.x, tag.position.y + group.position.y, camera.position.z)
    })
    if (label) {
      label.material.opacity = alpha
      label.lookAt(camera.position.x, label.position.y + group.position.y, camera.position.z)
    }
    if (age > 1.34) {
      active = false
      group.visible = false
    }
  }

  return group
}

function drawPanelIcon(ctx, icon, accentCss) {
  ctx.save()
  ctx.translate(610, 90)
  ctx.strokeStyle = accentCss
  ctx.fillStyle = accentCss
  ctx.globalAlpha = 0.18
  if (icon === 'swatches') {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(-54 + i * 24, 0, 18, 96 - i * 10)
    }
  } else {
    ctx.beginPath()
    ctx.ellipse(0, 20, 38, 48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(-28, 74, 56, 82)
  }
  ctx.restore()
}

function toTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function getAccent(region) {
  return schoolPalette[region?.schoolCode] || 0xf4c76f
}

function getAccentCss(region) {
  return `#${getAccent(region).toString(16).padStart(6, '0')}`
}

function createSchoolColorSet(accent) {
  return [
    accent,
    0xf4c76f,
    0x93efe5,
    0xfff0cf,
    0x20120a
  ]
}

function normalizeRegionCode(code = '') {
  return String(code || '').trim()
}

function getRegionName(region) {
  return region?.provinceName || region?.province_name || region?.shortName || region?.short_name || region?.name || normalizeRegionCode(region?.code)
}

function uniqueRegions(regions = []) {
  const seen = new Set()
  return regions.filter((region) => {
    const code = normalizeRegionCode(region?.code || region?.regionCode || region?.region_code)
    if (!code || seen.has(code)) return false
    seen.add(code)
    return true
  })
}

function splitPlays(text = '') {
  const matches = String(text).match(/《[^》]+》/g)
  if (matches?.length) return matches
  return String(text)
    .split(/[、,，;；\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function summarizeRegionArchive(region) {
  const count = Array.isArray(region?.images) ? region.images.length : 0
  if (count) return `已接入 ${count} 张地域档案素材，中心投影优先使用人物皮影图。`
  return '当前地域档案图片整理中，展厅保留占位投影和来源标记。'
}

function compactText(text = '') {
  return String(text || '资料整理中')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72)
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

function fitText(ctx, text, x, y, maxWidth) {
  let value = String(text || '')
  while (value.length > 1 && ctx.measureText(value).width > maxWidth) {
    value = value.slice(0, -1)
  }
  ctx.fillText(value, x, y)
}

function smoothstep(edge0, edge1, value) {
  const x = THREE.MathUtils.clamp((value - edge0) / Math.max(edge1 - edge0, 0.0001), 0, 1)
  return x * x * (3 - 2 * x)
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children.pop()
    disposeObject(child)
  }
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
