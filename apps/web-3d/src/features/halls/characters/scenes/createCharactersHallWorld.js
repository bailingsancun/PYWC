import * as THREE from 'three'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const GOLD = 0xf4c76f
const CYAN = 0x93efe5
const RED = 0xd84a35
const GREEN = 0x66bb6a
const VIOLET = 0x9f8cff
const AMBER = 0xff9f4a

const bounds = {
  minX: -18,
  maxX: 18,
  minZ: -18,
  maxZ: 18
}

const playerProfile = getHallPlayerProfile('characterGallery')

const categoryLayouts = [
  {
    code: 'head-piece',
    fallbackIndex: 0,
    wall: 'left',
    position: [-17.48, 2.35, 8.2],
    stand: [-13.35, 1.62, 8.2],
    target: [-13.35, 0, 8.2],
    rotation: Math.PI / 2,
    color: GOLD,
    label: '01'
  },
  {
    code: 'body-piece',
    fallbackIndex: 1,
    wall: 'left',
    position: [-17.48, 2.35, -2.0],
    stand: [-13.35, 1.62, -2.0],
    target: [-13.35, 0, -2.0],
    rotation: Math.PI / 2,
    color: CYAN,
    label: '02'
  },
  {
    code: 'cloud-prop',
    fallbackIndex: 2,
    wall: 'right',
    position: [17.48, 2.35, 8.0],
    stand: [13.35, 1.62, 8.0],
    target: [13.35, 0, 8.0],
    rotation: -Math.PI / 2,
    color: VIOLET,
    label: '03'
  },
  {
    code: 'furniture-prop',
    fallbackIndex: 3,
    wall: 'right',
    position: [17.48, 2.35, -1.8],
    stand: [13.35, 1.62, -1.8],
    target: [13.35, 0, -1.8],
    rotation: -Math.PI / 2,
    color: GREEN,
    label: '04'
  },
  {
    code: 'scene-prop',
    fallbackIndex: 4,
    wall: 'right',
    position: [17.48, 2.35, -11.6],
    stand: [13.35, 1.62, -11.6],
    target: [13.35, 0, -11.6],
    rotation: -Math.PI / 2,
    color: RED,
    label: '05'
  }
]

const loader = new THREE.TextureLoader()
loader.setCrossOrigin('anonymous')

export function createCharactersHallWorld(container, {
  categories = [],
  materials = [],
  onActiveChange,
  onInteract
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x030302)
  scene.fog = new THREE.FogExp2(0x070503, 0.018)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  container.appendChild(renderer.domElement)

  const clock = new THREE.Clock()
  const staticGroup = new THREE.Group()
  const dynamicGroup = new THREE.Group()
  scene.add(staticGroup, dynamicGroup)

  const hallShell = createHallShell()
  const floorRoute = createFloorRoute()
  const centerStage = createCenterStage()
  staticGroup.add(hallShell, floorRoute, centerStage)

  const ambient = new THREE.HemisphereLight(0xf8ead2, 0x120806, 0.82)
  const entranceLight = new THREE.PointLight(0xf4c76f, 28, 42, 1.35)
  entranceLight.position.set(0, 4.6, 11.5)
  const centerLight = new THREE.PointLight(0x93efe5, 25, 36, 1.45)
  centerLight.position.set(0, 3.4, 2.2)
  const backLight = new THREE.PointLight(0xf4c76f, 20, 42, 1.35)
  backLight.position.set(0, 4.2, -14)
  const leftLight = new THREE.PointLight(0xff9f4a, 15, 38, 1.55)
  leftLight.position.set(-13, 3.8, 2)
  const rightLight = new THREE.PointLight(0x93efe5, 15, 38, 1.55)
  rightLight.position.set(13, 3.8, 2)
  scene.add(ambient, entranceLight, centerLight, backLight, leftLight, rightLight)

  const collisionWorld = createCollisionWorld({
    bounds,
    obstacles: [
      { x: 0, z: 4.2, radius: 1.35 }
    ]
  })

  let animationFrame = 0
  let paused = false
  let categoryGroup = null
  let materialGroup = null
  let currentCategories = categories
  let currentMaterials = materials
  let targets = []
  let activeTarget = null

  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld,
    profile: playerProfile,
    spawnPose: playerProfile.spawn,
    interactionTargets: targets,
    onActiveChange: handleActiveTargetChange,
    onInteract: (target) => {
      if (target) onInteract?.(target)
    }
  })
  const camera = player.camera

  function registerTarget(target) {
    targets.push(target)
  }

  function syncTargets() {
    player.setInteractionTargets(targets)
  }

  function updateCategories(nextCategories = []) {
    currentCategories = Array.isArray(nextCategories) ? nextCategories : []
    if (categoryGroup) {
      dynamicGroup.remove(categoryGroup)
      disposeObject(categoryGroup)
    }
    targets = targets.filter((target) => !['category', 'overview'].includes(target.interactionType))
    categoryGroup = createCategoryExhibitionWalls(currentCategories, registerTarget, centerStage)
    dynamicGroup.add(categoryGroup)
    centerStage.userData.setCategory?.(currentCategories[0])
    registerTarget({
      id: 'character-overview',
      interactionType: 'overview',
      prompt: 'E 查看角色图鉴馆总览',
      position: new THREE.Vector3(0, 0, 4.25),
      radius: 2.85,
      highlight: centerStage.userData.setActive
    })
    syncTargets()
  }

  function updateMaterials(nextMaterials = []) {
    currentMaterials = Array.isArray(nextMaterials) ? nextMaterials : []
    if (materialGroup) {
      dynamicGroup.remove(materialGroup)
      disposeObject(materialGroup)
    }
    targets = targets.filter((target) => !['material-wall'].includes(target.interactionType))
    materialGroup = createBackMaterialWall(currentMaterials, registerTarget)
    dynamicGroup.add(materialGroup)
    syncTargets()
  }

  function handleActiveTargetChange(target) {
    activeTarget = target
    targets.forEach((item) => {
      const active = item.id === activeTarget?.id
      item.highlight?.(active)
      if (active && item.interactionType === 'category') {
        centerStage.userData.setCategory?.(item.category)
      }
    })
    onActiveChange?.(activeTarget)
  }

  function resize() {
    resizeHallViewport(renderer, camera, container)
  }

  function animate() {
    animationFrame = window.requestAnimationFrame(animate)
    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.elapsedTime
    if (!paused) player.update(delta)

    scene.traverse((child) => {
      child.userData.update?.(elapsed, delta, activeTarget)
    })

    renderer.render(scene, camera)
  }

  updateCategories(currentCategories)
  updateMaterials(currentMaterials)
  resize()
  window.addEventListener('resize', resize)
  animate()

  return {
    updateCategories,
    updateMaterials,
    focusGuideStop(stop = {}) {
      player.focusPose(stop)
    },
    setPaused(value) {
      paused = Boolean(value)
      player.setPaused(paused)
    },
    destroy() {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      player.destroy()
      disposeObject(staticGroup)
      disposeObject(dynamicGroup)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

function createHallShell() {
  const group = new THREE.Group()
  const floorTexture = createCatalogFloorTexture()
  const wallTexture = createCatalogWallTexture()

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38, 36, 36),
    new THREE.MeshStandardMaterial({
      color: 0x120907,
      map: floorTexture,
      roughness: 0.78,
      metalness: 0.2
    })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -1, 0)
  group.add(floor)

  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a0d08,
    map: wallTexture,
    emissive: 0x080302,
    emissiveIntensity: 0.2,
    roughness: 0.68,
    metalness: 0.12
  })
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 6.2, 36), wallMaterial.clone())
  leftWall.position.set(-18.16, 1.9, 0)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 6.2, 36), wallMaterial.clone())
  rightWall.position.set(18.16, 1.9, 0)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(36.4, 6.2, 0.34), wallMaterial.clone())
  backWall.position.set(0, 1.9, -18.16)
  const frontLintel = new THREE.Mesh(new THREE.BoxGeometry(36.4, 1.6, 0.28), wallMaterial.clone())
  frontLintel.position.set(0, 4.05, 18.05)
  group.add(leftWall, rightWall, backWall, frontLintel)
  addCatalogWallRails(group)

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    new THREE.MeshBasicMaterial({
      color: 0x050403,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide
    })
  )
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 5.02, 0)
  group.add(ceiling)

  const gridMaterial = new THREE.LineBasicMaterial({
    color: CYAN,
    transparent: true,
    opacity: 0.1
  })
  for (let x = -16; x <= 16; x += 2) {
    group.add(createLine([x, -0.982, -16.5], [x, -0.982, 16.5], gridMaterial.clone()))
  }
  for (let z = -16; z <= 16; z += 2) {
    group.add(createLine([-16.5, -0.98, z], [16.5, -0.98, z], gridMaterial.clone()))
  }

  const entrance = createPlaneTextureMesh(
    createTextPanelTexture('CHARACTER CATALOG', '角色图鉴馆', '沿左右展墙阅读分类，后墙查看拓展素材。', GOLD, 1024, 360),
    5.2,
    1.82
  )
  entrance.position.set(0, 2.25, 17.88)
  entrance.rotation.y = Math.PI
  group.add(entrance)

  return group
}

function addCatalogWallRails(group) {
  const railMaterials = [
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide })
  ]

  ;[1.08, 2.9, 4.55].forEach((y, index) => {
    const left = new THREE.Mesh(new THREE.PlaneGeometry(31.2, 0.035), railMaterials[index].clone())
    left.position.set(-17.965, y, -1.0)
    left.rotation.y = Math.PI / 2

    const right = new THREE.Mesh(new THREE.PlaneGeometry(31.2, 0.035), railMaterials[(index + 1) % railMaterials.length].clone())
    right.position.set(17.965, y, -1.0)
    right.rotation.y = -Math.PI / 2

    const back = new THREE.Mesh(new THREE.PlaneGeometry(32.6, 0.035), railMaterials[(index + 2) % railMaterials.length].clone())
    back.position.set(0, y, -17.965)

    group.add(left, right, back)
  })

  for (let z = -14; z <= 12; z += 4) {
    const tick = new THREE.Mesh(
      new THREE.PlaneGeometry(0.035, 0.68),
      new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })
    )
    tick.position.set(-17.96, 1.82, z)
    tick.rotation.y = Math.PI / 2
    group.add(tick)

    const mirror = tick.clone()
    mirror.material = tick.material.clone()
    mirror.material.color.setHex(CYAN)
    mirror.position.x = 17.96
    mirror.rotation.y = -Math.PI / 2
    group.add(mirror)
  }

  for (let x = -14; x <= 14; x += 4) {
    const tick = new THREE.Mesh(
      new THREE.PlaneGeometry(0.035, 0.68),
      new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide })
    )
    tick.position.set(x, 1.82, -17.96)
    group.add(tick)
  }
}

function createFloorRoute() {
  const group = new THREE.Group()
  const material = new THREE.LineBasicMaterial({
    color: GOLD,
    transparent: true,
    opacity: 0.42
  })
  const route = [
    [0, -0.93, 14.4],
    [0, -0.93, 7.8],
    [-13.1, -0.93, 8.2],
    [-13.1, -0.93, -2.0],
    [0, -0.93, -13.1],
    [13.1, -0.93, -11.6],
    [13.1, -0.93, 8.0],
    [0, -0.93, 7.8]
  ].map((point) => new THREE.Vector3(...point))
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(route), material))

  route.forEach((point, index) => {
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(index === 0 ? 0.2 : 0.13, 32),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    dot.rotation.x = -Math.PI / 2
    dot.position.copy(point)
    dot.userData.update = (elapsed) => {
      dot.material.opacity = 0.24 + Math.sin(elapsed * 1.7 + index * 0.55) * 0.05
    }
    group.add(dot)
  })

  const caption = createPlaneTextureMesh(
    createCaptionTexture('CATALOG ROUTE / 左侧构件，右侧道具与布景，后墙拓展素材', CYAN),
    6.2,
    0.42
  )
  caption.rotation.x = -Math.PI / 2
  caption.position.set(0, -0.912, 12.2)
  group.add(caption)

  return group
}

function createCenterStage() {
  const group = new THREE.Group()
  group.position.set(0, -0.98, 4.25)
  let currentKey = ''
  let previewGroup = new THREE.Group()
  group.add(previewGroup)

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.38, 0.22, 80),
    new THREE.MeshStandardMaterial({
      color: 0x2a1508,
      emissive: 0x321606,
      emissiveIntensity: 0.38,
      roughness: 0.46,
      metalness: 0.36
    })
  )
  base.position.y = 0.11
  group.add(base)

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.6, 0.015, 8, 120),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide
    })
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.28
  group.add(ring)

  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(2.05, 80),
    new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  halo.rotation.x = -Math.PI / 2
  halo.position.y = 0.02
  group.add(halo)

  let label = createPlaneTextureMesh(
    createTextPanelTexture('CATALOG CORE', '影人检视台', '靠近任一分类展墙后，这里切换对应代表图。', GOLD, 1024, 360),
    3.15,
    1.1
  )
  label.position.set(0, 2.2, -0.62)
  group.add(label)

  function setCategory(category = {}) {
    const key = category?.code || category?.id || ''
    if (key && key === currentKey) return
    currentKey = key

    group.remove(previewGroup)
    disposeObject(previewGroup)
    previewGroup = new THREE.Group()
    group.add(previewGroup)

    if (label) {
      group.remove(label)
      disposeObject(label)
    }
    label = createPlaneTextureMesh(
      createTextPanelTexture('CATALOG CORE', category?.title || '影人检视台', category?.summary || category?.subtitle || '靠近分类展墙后切换图鉴样本。', GOLD, 1024, 360),
      3.15,
      1.1
    )
    label.position.set(0, 2.2, -0.62)
    group.add(label)

    const images = category?.images?.length ? category.images.slice(0, 3) : [{ title: category?.title || '图鉴素材', fullUrl: '' }]
    images.forEach((image, index) => {
      const offset = (index - (images.length - 1) / 2) * 0.82
      const card = createImageCard(image, 0.72, 1.08, {
        color: index % 2 ? CYAN : GOLD,
        placeholderTitle: image.title || category?.title || '图鉴素材'
      })
      card.position.set(offset, 0.98, -0.05 + Math.abs(offset) * 0.08)
      card.rotation.y = offset * 0.18
      previewGroup.add(card)
    })
  }

  group.userData.setCategory = setCategory
  group.userData.setActive = (active) => {
    ring.material.opacity = active ? 0.86 : 0.52
    halo.material.opacity = active ? 0.14 : 0.055
  }
  group.userData.update = (elapsed) => {
    ring.rotation.z = elapsed * 0.12
    previewGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.08
    ring.material.opacity = Math.max(ring.material.opacity * 0.96, 0.46 + Math.sin(elapsed * 1.7) * 0.035)
    halo.material.opacity = Math.max(halo.material.opacity * 0.96, 0.05 + Math.sin(elapsed * 1.3) * 0.012)
  }

  setCategory()
  return group
}

function createCategoryExhibitionWalls(categories = [], registerTarget, centerStage) {
  const group = new THREE.Group()
  const assigned = assignCategoryLayouts(categories)

  assigned.forEach(({ category, layout }) => {
    const bay = createCategoryBay(category, layout)
    bay.position.fromArray(layout.position)
    bay.rotation.y = layout.rotation
    group.add(bay)

    registerTarget({
      id: `category-${category.code || category.id || layout.label}`,
      interactionType: 'category',
      prompt: `E 查看${category.title || '图鉴'}详情`,
      category,
      position: new THREE.Vector3(...layout.target),
      radius: 2.35,
      highlight: (active) => {
        bay.userData.setActive?.(active)
        if (active) centerStage.userData.setCategory?.(category)
      }
    })

    const standMarker = createStandMarker(layout)
    group.add(standMarker)
  })

  return group
}

function assignCategoryLayouts(categories = []) {
  const remaining = [...categories]
  return categoryLayouts
    .map((layout) => {
      const matchIndex = remaining.findIndex((category) => category.code === layout.code)
      const category = matchIndex >= 0
        ? remaining.splice(matchIndex, 1)[0]
        : remaining.splice(Math.min(layout.fallbackIndex, Math.max(remaining.length - 1, 0)), 1)[0]
      return category ? { category, layout } : null
    })
    .filter(Boolean)
}

function createCategoryBay(category = {}, layout = categoryLayouts[0]) {
  const group = new THREE.Group()
  const color = layout.color

  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 5.35),
    new THREE.MeshBasicMaterial({
      color: 0x0b0806,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide
    })
  )
  group.add(back)
  const frame = createFrame(7.2, 5.35, color, 0.045)
  frame.position.z = 0.035
  group.add(frame)

  const cover = category.images?.[0] || { title: category.title, fullUrl: category.coverFullUrl }
  const hero = createImageCard(cover, 3.0, 2.36, {
    color,
    placeholderTitle: category.title || '图鉴素材'
  })
  hero.position.set(-1.64, 0.78, 0.08)
  group.add(hero)

  const label = createPlaneTextureMesh(
    createTextPanelTexture(layout.label, category.title || '图鉴分类', category.summary || category.subtitle || '图鉴素材整理中。', color, 1024, 520),
    2.58,
    2.0
  )
  label.position.set(2.08, 0.84, 0.09)
  group.add(label)

  const subtitle = createPlaneTextureMesh(
    createCaptionTexture(category.subtitle || '影人构件 / 道具 / 布景', color),
    6.36,
    0.44
  )
  subtitle.position.set(0, -2.12, 0.09)
  group.add(subtitle)

  const thumbs = (category.images || []).slice(1, 6)
  const startX = -2.72
  thumbs.forEach((image, index) => {
    const thumb = createImageCard(image, 0.88, 0.7, {
      color: index % 2 ? CYAN : GOLD,
      placeholderTitle: image.title || category.title || '图鉴素材'
    })
    thumb.position.set(startX + index * 1.14, -1.34, 0.1)
    group.add(thumb)
  })

  if (!thumbs.length) {
    for (let index = 0; index < 5; index += 1) {
      const thumb = createImageCard({ title: '图鉴素材', fullUrl: '' }, 0.88, 0.7, {
        color: index % 2 ? CYAN : GOLD,
        placeholderTitle: '素材整理中'
      })
      thumb.position.set(startX + index * 1.14, -1.34, 0.1)
      group.add(thumb)
    }
  }

  const marker = new THREE.Mesh(
    new THREE.CircleGeometry(0.17, 32),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide
    })
  )
  marker.position.set(-3.18, 2.32, 0.11)
  group.add(marker)

  group.userData.setActive = (active) => {
    back.material.opacity = active ? 0.9 : 0.76
    frame.traverse((child) => {
      if (child.material) child.material.opacity = active ? 0.9 : 0.36
    })
    marker.material.opacity = active ? 0.95 : 0.48
  }
  group.userData.update = (elapsed) => {
    marker.material.opacity = Math.max(marker.material.opacity * 0.96, 0.42 + Math.sin(elapsed * 2.2 + layout.fallbackIndex) * 0.06)
  }

  return group
}

function createStandMarker(layout) {
  const group = new THREE.Group()
  const color = layout.color
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.set(layout.stand[0], -0.91, layout.stand[2])
  group.add(ring)

  const label = createPlaneTextureMesh(createCaptionTexture(`VIEW ${layout.label}`, color), 1.2, 0.28)
  label.rotation.x = -Math.PI / 2
  label.position.set(layout.stand[0], -0.905, layout.stand[2] + (layout.wall === 'left' ? 0.82 : -0.82))
  group.add(label)

  group.userData.update = (elapsed) => {
    ring.material.opacity = 0.26 + Math.sin(elapsed * 1.8 + layout.fallbackIndex) * 0.05
  }

  return group
}

function createBackMaterialWall(materials = [], registerTarget) {
  const group = new THREE.Group()
  const frame = createFrame(27.5, 6.05, CYAN, 0.045)
  frame.position.set(0, 1.55, -17.44)
  group.add(frame)

  const title = createPlaneTextureMesh(
    createTextPanelTexture('MATERIAL WALL', '拓展素材墙', '来自 interactive-materials 的影偶、道具和地域皮影补充样本。', CYAN, 1024, 360),
    6.4,
    1.32
  )
  title.position.set(0, 4.22, -17.43)
  group.add(title)

  const source = materials.length ? materials.slice(0, 18) : createPlaceholderMaterials(18)
  const columns = 6
  const startX = -10.8
  const startY = 2.98
  const cellX = 4.32
  const cellY = 1.66

  source.forEach((material, index) => {
    const card = createMaterialCard(material, index)
    const col = index % columns
    const row = Math.floor(index / columns)
    card.position.set(startX + col * cellX, startY - row * cellY, -17.38)
    group.add(card)
  })

  const beacon = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 80),
    new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  beacon.rotation.x = -Math.PI / 2
  beacon.position.set(0, -0.9, -13.1)
  group.add(beacon)

  group.userData.setActive = (active) => {
    frame.traverse((child) => {
      if (child.material) child.material.opacity = active ? 0.86 : 0.36
    })
    beacon.material.opacity = active ? 0.16 : 0.06
  }
  group.userData.update = (elapsed) => {
    beacon.material.opacity = Math.max(beacon.material.opacity * 0.96, 0.055 + Math.sin(elapsed * 1.4) * 0.012)
  }

  registerTarget({
    id: 'material-wall',
    interactionType: 'material-wall',
    prompt: 'E 查看拓展素材墙',
    materials: materials.slice(0, 18),
    position: new THREE.Vector3(0, 0, -13.1),
    radius: 3.5,
    highlight: group.userData.setActive
  })

  return group
}

function createMaterialCard(material = {}, index = 0) {
  const group = new THREE.Group()
  const color = index % 3 === 0 ? GOLD : (index % 3 === 1 ? CYAN : VIOLET)
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45, 1.32),
    new THREE.MeshBasicMaterial({
      color: 0x0b0806,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    })
  )
  group.add(back)

  const image = createImageCard(
    {
      title: material.title || material.name || '拓展素材',
      fullUrl: material.imageFullUrl || material.fullUrl
    },
    1.02,
    1.02,
    {
      color,
      placeholderTitle: material.title || material.name || '素材整理中'
    }
  )
  image.position.set(-1.1, 0.02, 0.05)
  group.add(image)

  const label = createPlaneTextureMesh(
    createMaterialLabelTexture(material, color),
    1.65,
    0.92
  )
  label.position.set(0.72, 0, 0.06)
  group.add(label)

  const frame = createFrame(3.45, 1.32, color, 0.025)
  frame.position.z = 0.07
  group.add(frame)

  return group
}

function createImageCard(image = {}, width = 1, height = 1, { color = GOLD, placeholderTitle = '图鉴素材' } = {}) {
  const group = new THREE.Group()
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.16, height + 0.16),
    new THREE.MeshBasicMaterial({
      color: 0x050403,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    })
  )
  group.add(back)

  const texture = createImagePlaceholderTexture(placeholderTitle, '图鉴素材加载中', color)
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  mesh.position.z = 0.035
  mesh.scale.set(width, height, 1)
  group.add(mesh)

  const frame = createFrame(width + 0.16, height + 0.16, color, 0.018)
  frame.position.z = 0.05
  group.add(frame)

  const url = normalizeTextureUrl(image.fullUrl || image.imageFullUrl || image.url || image.imageUrl || '')
  if (url) {
    loader.load(
      url,
      (loadedTexture) => {
        loadedTexture.colorSpace = THREE.SRGBColorSpace
        loadedTexture.anisotropy = 4
        loadedTexture.minFilter = THREE.LinearFilter
        loadedTexture.magFilter = THREE.LinearFilter
        loadedTexture.generateMipmaps = false
        if (material.userData.disposed) {
          loadedTexture.dispose()
          return
        }
        const ratio = Math.max((loadedTexture.image?.width || 1) / (loadedTexture.image?.height || 1), 0.01)
        const frameRatio = width / height
        let displayWidth = width
        let displayHeight = height
        if (ratio > frameRatio) {
          displayHeight = width / ratio
        } else {
          displayWidth = height * ratio
        }
        material.map?.dispose()
        material.map = loadedTexture
        material.needsUpdate = true
        mesh.scale.set(displayWidth, displayHeight, 1)
      },
      undefined,
      () => {
        if (!material.userData.disposed) {
          material.map?.dispose()
          material.map = createImagePlaceholderTexture(placeholderTitle, '后端图片暂不可用', color)
          material.needsUpdate = true
          mesh.scale.set(width, height, 1)
        }
      }
    )
  }

  return group
}

function createFrame(width, height, color = GOLD, thickness = 0.035) {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide
  })
  const top = new THREE.Mesh(new THREE.PlaneGeometry(width, thickness), material.clone())
  top.position.set(0, height / 2, 0)
  const bottom = new THREE.Mesh(new THREE.PlaneGeometry(width, thickness), material.clone())
  bottom.position.set(0, -height / 2, 0)
  const left = new THREE.Mesh(new THREE.PlaneGeometry(thickness, height), material.clone())
  left.position.set(-width / 2, 0, 0)
  const right = new THREE.Mesh(new THREE.PlaneGeometry(thickness, height), material.clone())
  right.position.set(width / 2, 0, 0)
  group.add(top, bottom, left, right)
  return group
}

function createLine(from, to, material) {
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...from),
      new THREE.Vector3(...to)
    ]),
    material
  )
}

function createPlaneTextureMesh(texture, width, height) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
}

function createTextPanelTexture(kicker = '', title = '', body = '', color = GOLD, width = 1024, height = 420) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(8, 6, 4, 0.82)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = hexToRgba(color, 0.58)
  ctx.lineWidth = 4
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32)
  ctx.fillStyle = hexToRgba(CYAN, 0.95)
  ctx.font = '800 34px sans-serif'
  ctx.fillText(String(kicker || 'CATALOG'), 54, 78)
  ctx.fillStyle = '#f8ead2'
  ctx.font = '900 70px sans-serif'
  wrapText(ctx, String(title || '图鉴分类'), 54, 156, canvas.width - 108, 78, 1)
  ctx.fillStyle = 'rgba(248, 234, 210, 0.8)'
  ctx.font = '400 34px sans-serif'
  wrapText(ctx, String(body || '图鉴素材整理中。'), 54, 252, canvas.width - 112, 46, 3)
  return createCanvasTexture(canvas)
}

function createCaptionTexture(text = '', color = GOLD) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(8, 6, 4, 0.76)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = hexToRgba(color, 0.42)
  ctx.lineWidth = 3
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28)
  ctx.fillStyle = '#f8ead2'
  ctx.font = '600 34px sans-serif'
  wrapText(ctx, text, 42, 68, 930, 42, 2)
  return createCanvasTexture(canvas)
}

function createMaterialLabelTexture(material = {}, color = GOLD) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(8, 6, 4, 0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = hexToRgba(color, 0.9)
  ctx.font = '800 24px sans-serif'
  ctx.fillText(String(material.category || 'material').toUpperCase(), 30, 58)
  ctx.fillStyle = '#f8ead2'
  ctx.font = '800 42px sans-serif'
  wrapText(ctx, material.title || material.name || '拓展素材', 30, 122, 560, 48, 2)
  ctx.fillStyle = 'rgba(248, 234, 210, 0.7)'
  ctx.font = '400 26px sans-serif'
  wrapText(ctx, material.region || material.tag || material.description || '互动素材池', 30, 270, 560, 34, 2)
  return createCanvasTexture(canvas)
}

function createImagePlaceholderTexture(title = '图鉴素材', subtitle = '图鉴素材加载中', color = GOLD) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, 'rgba(32, 18, 8, 0.94)')
  gradient.addColorStop(1, 'rgba(5, 4, 3, 0.96)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = hexToRgba(color, 0.55)
  ctx.lineWidth = 8
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.strokeStyle = hexToRgba(CYAN, 0.18)
  for (let i = 0; i < 12; i += 1) {
    const offset = 70 + i * 32
    ctx.beginPath()
    ctx.moveTo(74, offset)
    ctx.lineTo(438, offset + Math.sin(i) * 14)
    ctx.stroke()
  }
  ctx.fillStyle = '#f8ead2'
  ctx.font = '800 44px sans-serif'
  wrapText(ctx, title, 56, 224, 400, 50, 2, 'center')
  ctx.fillStyle = hexToRgba(color, 0.84)
  ctx.font = '500 28px sans-serif'
  wrapText(ctx, subtitle, 56, 340, 400, 36, 2, 'center')
  return createCanvasTexture(canvas)
}

function createCatalogFloorTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#090604'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const glow = ctx.createRadialGradient(512, 430, 40, 512, 512, 650)
  glow.addColorStop(0, 'rgba(147, 239, 229, 0.14)')
  glow.addColorStop(0.42, 'rgba(244, 199, 111, 0.075)')
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.lineWidth = 2
  for (let x = 40; x < canvas.width; x += 64) {
    ctx.strokeStyle = x % 128 === 40 ? 'rgba(244, 199, 111, 0.13)' : 'rgba(147, 239, 229, 0.07)'
    ctx.beginPath()
    ctx.moveTo(x, 34)
    ctx.lineTo(x + Math.sin(x) * 5, canvas.height - 34)
    ctx.stroke()
  }

  for (let y = 40; y < canvas.height; y += 64) {
    ctx.strokeStyle = y % 128 === 40 ? 'rgba(248, 234, 210, 0.08)' : 'rgba(147, 239, 229, 0.055)'
    ctx.beginPath()
    ctx.moveTo(34, y)
    ctx.lineTo(canvas.width - 34, y + Math.cos(y) * 5)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(244, 199, 111, 0.22)'
  ctx.lineWidth = 7
  ctx.strokeRect(104, 104, canvas.width - 208, canvas.height - 208)
  ctx.strokeStyle = 'rgba(147, 239, 229, 0.18)'
  ctx.lineWidth = 3
  ctx.strokeRect(142, 142, canvas.width - 284, canvas.height - 284)

  const labels = ['HEAD', 'BODY', 'PROP', 'SCENE', 'MATERIAL', 'INDEX']
  ctx.font = '700 24px sans-serif'
  labels.forEach((label, index) => {
    const x = 134 + (index % 3) * 270
    const y = 210 + Math.floor(index / 3) * 540
    ctx.fillStyle = index % 2 ? 'rgba(147, 239, 229, 0.19)' : 'rgba(244, 199, 111, 0.19)'
    ctx.fillText(label, x, y)
    ctx.fillStyle = 'rgba(248, 234, 210, 0.055)'
    ctx.fillRect(x, y + 20, 138, 10)
  })

  for (let i = 0; i < 120; i += 1) {
    const seedX = Math.sin((i + 1) * 91.7) * 43758.5453
    const seedY = Math.sin((i + 1) * 43.3) * 24634.6345
    const seedSize = Math.sin((i + 1) * 17.9) * 13579.2468
    const x = (seedX - Math.floor(seedX)) * canvas.width
    const y = (seedY - Math.floor(seedY)) * canvas.height
    const size = 1 + (seedSize - Math.floor(seedSize)) * 2.5
    ctx.fillStyle = i % 3 === 0 ? 'rgba(244, 199, 111, 0.16)' : 'rgba(248, 234, 210, 0.08)'
    ctx.fillRect(x, y, size, size)
  }

  return createCanvasTexture(canvas)
}

function createCatalogWallTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#1b0d07')
  gradient.addColorStop(0.48, '#120806')
  gradient.addColorStop(1, '#050403')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      const x = 70 + column * 185
      const y = 94 + row * 214
      const width = 128 + ((row + column) % 2) * 24
      const height = 92 + ((row + column) % 3) * 18
      const color = (row + column) % 3 === 0 ? GOLD : ((row + column) % 3 === 1 ? CYAN : VIOLET)
      ctx.fillStyle = hexToRgba(color, 0.035)
      ctx.fillRect(x, y, width, height)
      ctx.strokeStyle = hexToRgba(color, 0.16)
      ctx.lineWidth = 3
      ctx.strokeRect(x, y, width, height)
      ctx.fillStyle = 'rgba(248, 234, 210, 0.045)'
      ctx.fillRect(x + 16, y + height - 18, width - 32, 6)
    }
  }

  ctx.lineWidth = 2
  for (let y = 58; y < canvas.height; y += 118) {
    ctx.strokeStyle = y % 236 === 58 ? 'rgba(244, 199, 111, 0.13)' : 'rgba(147, 239, 229, 0.075)'
    ctx.beginPath()
    ctx.moveTo(42, y)
    ctx.lineTo(canvas.width - 42, y + Math.sin(y * 0.03) * 8)
    ctx.stroke()
  }

  for (let x = 34; x < canvas.width; x += 146) {
    ctx.strokeStyle = 'rgba(248, 234, 210, 0.035)'
    ctx.beginPath()
    ctx.moveTo(x, 54)
    ctx.lineTo(x + Math.cos(x * 0.02) * 10, canvas.height - 54)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(248, 234, 210, 0.055)'
  ctx.font = '700 22px sans-serif'
  ;['CATALOG', 'PUPPET', 'ARCHIVE', 'LIGHTBOX'].forEach((label, index) => {
    ctx.fillText(label, 68 + index * 222, 958)
  })

  return createCanvasTexture(canvas)
}

function createCanvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 2
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  return texture
}

function createPlaceholderMaterials(count = 18) {
  return Array.from({ length: count }, (_, index) => ({
    id: `placeholder-${index}`,
    title: '拓展素材整理中',
    category: 'placeholder',
    imageFullUrl: '',
    description: '互动素材池暂不可用时显示的占位灯箱。',
    sourceType: 'placeholder'
  }))
}

function normalizeTextureUrl(url = '') {
  const value = String(url || '').trim()
  if (!value) return ''
  if (value.startsWith('data:') || value.startsWith('blob:')) return value

  try {
    const target = new URL(value, window.location.origin)
    if (/^\/(images|videos|data)\//i.test(target.pathname)) {
      return `${target.pathname}${target.search}${target.hash}`
    }
    return target.toString()
  } catch {
    return value
  }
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

function hexToRgba(color, opacity = 1) {
  const value = new THREE.Color(color)
  return `rgba(${Math.round(value.r * 255)}, ${Math.round(value.g * 255)}, ${Math.round(value.b * 255)}, ${opacity})`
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
