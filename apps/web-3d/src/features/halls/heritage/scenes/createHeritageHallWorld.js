import * as THREE from 'three'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const LEAF = 0xa6e28a
const GOLD = 0xf4c76f
const JADE = 0x65cfa6
const RED = 0xb84c36
const INK = 0x10140e
const FLOOR_Y = -1.34

const heritageProfile = getHallPlayerProfile({
  baseProfile: 'wallGallery',
  fov: 64,
  far: 118,
  eyeHeight: 1.62,
  bodyRadius: 0.36,
  walkSpeed: 2.08,
  interactionRadius: 2.35,
  spawn: {
    position: [0, 1.62, 11.25],
    yaw: 0,
    pitch: -0.04
  }
})

export const heritageStations = [
  {
    id: 'masters',
    index: '01',
    title: '代表人物',
    kicker: 'MASTER LANTERNS',
    kind: 'lanterns',
    position: [-5.45, 6.9],
    guide: [-3.55, 1.62, 6.95],
    target: [-7.15, 2.18, 6.85],
    body: '传承人的唱、念、操、刻、绘共同构成皮影技艺的活态核心。这里用一排人物灯笼表现经验、手法和地方记忆如何依附在具体的人身上。',
    detail: '后续接入真实资料时，这一组灯笼适合替换为传承人照片、口述片段和代表剧目。当前版本先用剪影、名牌和灯光层级表达“人是传承入口”。',
    meta: [
      { label: '展陈形式', value: '人物灯笼 + 口述档案牌' },
      { label: '后续素材', value: '传承人肖像、采访音频、代表作品' }
    ]
  },
  {
    id: 'lineage',
    index: '02',
    title: '师承谱系',
    kicker: 'LINEAGE TREE',
    kind: 'tree',
    position: [-3.35, 1.95],
    guide: [-4.9, 1.62, 2.0],
    target: [-2.55, 2.25, 1.95],
    body: '师徒传授、家族班社和地方剧团让技艺有了连续性。谱系树把不同代际、不同角色的关系转成可观察的枝干和光点。',
    detail: '这个节点强调知识不是单独存在的文件，而是在“看、学、练、演”的关系里流动。枝干之间的光线表示代际之间持续传递的技艺线索。',
    meta: [
      { label: '展陈形式', value: '发光谱系树 + 代际光点' },
      { label: '后续素材', value: '师承关系、班社沿革、地方剧团资料' }
    ]
  },
  {
    id: 'protection',
    index: '03',
    title: '非遗保护',
    kicker: 'PROTECTION CABINETS',
    kind: 'cabinets',
    position: [5.55, 5.25],
    guide: [3.55, 1.62, 5.35],
    target: [7.15, 2.08, 5.25],
    body: '名录申报、资料采录、剧目整理、影件修复和展演活动共同组成保护网络，让传统技艺进入公共视野。',
    detail: '档案柜不是普通信息面板，而是把名录、影卷、修复记录和展演证明收纳在同一组装置里，表现保护工作背后的制度和材料基础。',
    meta: [
      { label: '展陈形式', value: '保护档案柜 + 抽屉式记录' },
      { label: '后续素材', value: '非遗名录、修复前后对照、展演档案' }
    ]
  },
  {
    id: 'workshop',
    index: '04',
    title: '教育传习',
    kicker: 'WORKSHOP TABLE',
    kind: 'workshop',
    position: [5.45, -1.3],
    guide: [3.45, 1.62, -1.15],
    target: [7.05, 1.9, -1.35],
    body: '课堂、研学、社区工坊和博物馆课程把皮影变成可参与的学习过程，也让年轻观众理解材料、关节和表演逻辑。',
    detail: '工坊桌上保留刀具、颜料、半成品影件和步骤卡，强调传承不是静态保存，而是一次次重新上手、重新讲述的过程。',
    meta: [
      { label: '展陈形式', value: '工坊桌 + 材料工具 + 半成品影件' },
      { label: '后续素材', value: '课程照片、研学记录、教学视频片段' }
    ]
  },
  {
    id: 'stage',
    index: '05',
    title: '公共展演',
    kicker: 'PUBLIC STAGE',
    kind: 'stage',
    position: [-5.55, -3.95],
    guide: [-3.55, 1.62, -3.95],
    target: [-7.05, 1.95, -3.95],
    body: '庙会、剧场、校园、社区和博物馆让皮影保持被观看、被讨论和被再次组织的现场性。',
    detail: '这个节点用小型半透幕和观众光点表现公共展演。未来可以接入真实演出视频，成为传承厅里最有现场感的段落。',
    meta: [
      { label: '展陈形式', value: '半透幕影戏 + 观众光点' },
      { label: '后续素材', value: '演出视频、剧目单、活动海报' }
    ]
  },
  {
    id: 'media',
    index: '06',
    title: '当代传播',
    kicker: 'MEDIA WALL',
    kind: 'media',
    position: [0, -7.65],
    guide: [0, 1.62, -5.35],
    target: [0, 2.05, -9.75],
    body: '短视频、舞台跨界、文创设计和数字展馆让皮影不只被保存，也被重新观看、转译和共同创作。',
    detail: '传播墙用多块纵向屏幕显示不同媒介形态：短视频、课程、文创、数字化采集和线上展陈。它为后续全馆素材优化预留了真实图像入口。',
    meta: [
      { label: '展陈形式', value: '多屏传播墙 + 数据流光' },
      { label: '后续素材', value: '短视频封面、文创图、数字展陈截图' }
    ]
  }
]

export function createHeritageHallWorld(container, {
  onActiveChange,
  onInteract,
  onFirstFrame
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x040604)
  scene.fog = new THREE.FogExp2(0x050805, 0.027)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  container.appendChild(renderer.domElement)

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -8.65,
      maxX: 8.65,
      minZ: -10.75,
      maxZ: 12.35
    },
    obstacles: [
      { x: 0, z: 0.15, radius: 1.78 },
      { x: 0, z: -7.95, radius: 1.05 },
      { x: -5.9, z: -4.0, radius: 0.74 },
      { x: 5.55, z: -1.25, radius: 0.72 }
    ]
  })

  const targets = []
  let activeTarget = null
  let paused = false
  let tabHidden = document.visibilityState === 'hidden'
  let frameId = 0
  let firstFrameEmitted = false

  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld,
    profile: heritageProfile,
    spawnPose: heritageProfile.spawn,
    interactionTargets: targets,
    onActiveChange: (target) => {
      activeTarget = target
      onActiveChange?.(target)
    },
    onInteract: (target) => {
      if (!target) return false
      onInteract?.(target)
      return true
    }
  })
  const camera = player.camera

  const world = new THREE.Group()
  scene.add(world)

  const shell = createHeritageShell()
  const route = createHeritageRoute()
  const core = createLivingCore(registerTarget)
  const stations = createHeritageStations(registerTarget)
  const canopy = createCanopyThreads()
  const motes = createMoteField()
  world.add(shell, route, core, stations, canopy, motes)

  const ambient = new THREE.HemisphereLight(0xf5edd7, 0x0c120a, 0.78)
  const entryLight = new THREE.PointLight(GOLD, 18, 26, 1.45)
  entryLight.position.set(0, 3.3, 9.4)
  const coreLight = new THREE.PointLight(LEAF, 24, 25, 1.45)
  coreLight.position.set(0, 2.35, 0.15)
  const sideLight = new THREE.PointLight(JADE, 8, 24, 1.7)
  sideLight.position.set(-6.3, 3.1, 1.1)
  const stageWash = new THREE.SpotLight(GOLD, 23, 32, Math.PI * 0.2, 0.74, 1.18)
  stageWash.position.set(0, 5.1, 8.2)
  stageWash.target.position.set(0, 1.2, -7.6)
  const warmLantern = new THREE.PointLight(RED, 6.8, 20, 1.8)
  warmLantern.position.set(-6.2, 2.5, 6.6)
  scene.add(ambient, entryLight, coreLight, sideLight, stageWash, stageWash.target, warmLantern)

  player.setInteractionTargets(targets)
  const clock = new THREE.Clock()

  function registerTarget(target) {
    targets.push(target)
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

  function render() {
    if (tabHidden) {
      frameId = requestAnimationFrame(render)
      return
    }
    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.getElapsedTime()
    if (!paused) player.update(delta)
    world.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
    renderer.render(scene, camera)
    if (!firstFrameEmitted) {
      firstFrameEmitted = true
      onFirstFrame?.()
    }
    frameId = requestAnimationFrame(render)
  }

  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  render()

  return {
    focusGuideStop(stop = {}) {
      if (!Array.isArray(stop.position)) return
      player.focusPose(stop)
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

function createHeritageShell() {
  const group = new THREE.Group()
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('floor'),
    color: 0x3b2d1c,
    roughness: 0.78,
    metalness: 0.06
  })
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('wall'),
    color: 0xb3a47e,
    roughness: 0.9,
    metalness: 0.03
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 25.6), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = FLOOR_Y
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(19.8, 7.2), wallMaterial)
  backWall.position.set(0, 2.12, -10.85)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(24.2, 7.2), wallMaterial.clone())
  leftWall.position.set(-9.85, 2.12, 0.65)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(24.2, 7.2), wallMaterial.clone())
  rightWall.position.set(9.85, 2.12, 0.65)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const entryBeam = new THREE.Mesh(
    new THREE.BoxGeometry(19.8, 0.22, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x2a150c, roughness: 0.72, metalness: 0.06 })
  )
  entryBeam.position.set(0, 4.95, 10.95)
  group.add(entryBeam)

  for (let i = 0; i < 8; i += 1) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(19.8, 0.13, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x1b140d, roughness: 0.78, metalness: 0.04 })
    )
    beam.position.set(0, 5.42, -8.7 + i * 2.75)
    group.add(beam)
  }

  const title = createPlaneTextureMesh(createTitleTexture(), 5.9, 1.2, { opacity: 0.93 })
  title.position.set(0, 2.82, 11.03)
  title.rotation.y = Math.PI
  group.add(title)

  const entry = createPlaneTextureMesh(
    createSmallPanelTexture('庭院入口', 'LIVING HERITAGE', '沿地面藤蔓光线进入，先观察中央活态传承台，再按导览访问六个节点。', GOLD),
    2.85,
    0.62,
    { opacity: 0.72 }
  )
  entry.position.set(0, 2.08, 8.25)
  group.add(entry)

  createLatticeWall(group, -9.72, 6.0, Math.PI / 2)
  createLatticeWall(group, 9.72, 3.55, -Math.PI / 2)
  createLatticeWall(group, -9.72, -4.55, Math.PI / 2)

  group.userData.update = (elapsed, camera) => {
    entry.lookAt(camera.position.x, entry.position.y, camera.position.z)
    entry.material.opacity = 0.72 + Math.sin(elapsed * 0.92) * 0.04
  }

  return group
}

function createLatticeWall(group, x, z, rotationY) {
  const holder = new THREE.Group()
  holder.position.set(x, 1.5, z)
  holder.rotation.y = rotationY
  const material = new THREE.MeshStandardMaterial({
    color: 0x25180f,
    roughness: 0.75,
    metalness: 0.05,
    emissive: LEAF,
    emissiveIntensity: 0.025
  })
  for (let i = -2; i <= 2; i += 1) {
    const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.7, 0.06), material)
    vertical.position.set(i * 0.42, 0, 0.02)
    holder.add(vertical)
    const horizontal = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.035, 0.06), material)
    horizontal.position.set(0, i * 0.34, 0.025)
    holder.add(horizontal)
  }
  group.add(holder)
}

function createLivingCore(registerTarget) {
  const group = new THREE.Group()
  group.position.set(0, 0, 0.15)

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.9, 0.42, 96),
    new THREE.MeshStandardMaterial({
      color: 0x15120d,
      roughness: 0.52,
      metalness: 0.28,
      emissive: LEAF,
      emissiveIntensity: 0.06
    })
  )
  base.position.y = -1.07
  group.add(base)

  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 0.16, 96),
    new THREE.MeshStandardMaterial({
      color: 0x4c2d18,
      roughness: 0.58,
      metalness: 0.1,
      emissive: GOLD,
      emissiveIntensity: 0.035
    })
  )
  table.position.y = -0.74
  group.add(table)

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.14, 2.15, 18),
    new THREE.MeshStandardMaterial({ color: 0x2f2115, roughness: 0.72, emissive: LEAF, emissiveIntensity: 0.04 })
  )
  trunk.position.y = 0.42
  group.add(trunk)

  const rings = [1.15, 1.68, 2.28, 2.92].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.026, 144),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? GOLD : LEAF,
        transparent: true,
        opacity: 0.16 - index * 0.02,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -0.69 + index * 0.035
    group.add(ring)
    return ring
  })

  const tablets = ['人', '艺', '谱', '护', '教', '演'].map((label, index) => {
    const angle = (index / 6) * Math.PI * 2 + 0.25
    const tablet = createPlaneTextureMesh(createTabletTexture(label, index), 0.62, 0.86, {
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    })
    tablet.position.set(Math.cos(angle) * 1.04, 0.52 + Math.sin(index) * 0.08, Math.sin(angle) * 1.04)
    tablet.rotation.y = -angle + Math.PI
    tablet.userData.phase = index * 0.6
    group.add(tablet)
    return tablet
  })

  const label = createPlaneTextureMesh(
    createSmallPanelTexture('活态传承台', 'CORE TABLE', '传承不是静态收藏，而是人物、技艺、制度和公共现场持续互相点亮。', LEAF),
    3.35,
    0.9,
    { opacity: 0.88 }
  )
  label.position.set(0, 2.33, 1.42)
  group.add(label)

  registerTarget({
    id: 'heritage-core',
    interactionType: 'heritage-core',
    title: '活态传承台',
    prompt: 'E 查看活态传承台',
    position: [0, 0.15],
    interactionRadius: 3.0,
    detail: {
      kicker: 'CORE TABLE',
      title: '活态传承台',
      body: '非遗传承厅以“活态”为中心：传承人、师承谱系、保护机制、教育传习、公共展演和当代传播共同构成一个仍在运转的现场。\n\n后续材质优化时，中央台可以增加真实木纹、皮革、旧档案纸张和半透明幕布，让传承关系更像可触摸的展馆资产。',
      meta: [
        { label: '空间功能', value: '全厅内容索引与传承关系中枢' },
        { label: '交互方式', value: '靠近后按 E 打开总览光幕' }
      ]
    }
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.interactionType === 'heritage-core'
    base.material.emissiveIntensity = active ? 0.16 : 0.06
    table.material.emissiveIntensity = active ? 0.08 : 0.035
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.16 : 0.12)
      ring.material.opacity = (0.11 - index * 0.016) + Math.sin(elapsed * 1.2 + index) * 0.02 + (active ? 0.08 : 0)
    })
    tablets.forEach((tablet) => {
      tablet.position.y = 0.56 + Math.sin(elapsed * 0.9 + tablet.userData.phase) * 0.08
      tablet.material.opacity = active ? 1 : 0.78 + Math.sin(elapsed * 1.1 + tablet.userData.phase) * 0.06
    })
    label.lookAt(camera.position.x, label.position.y, camera.position.z)
    label.material.opacity = active ? 0.98 : 0.8
  }

  return group
}

function createHeritageStations(registerTarget) {
  const group = new THREE.Group()

  heritageStations.forEach((station, index) => {
    const node = createStationInstallation(station, index)
    group.add(node)
    registerTarget({
      id: `heritage-${station.id}`,
      interactionType: 'heritage-station',
      title: station.title,
      prompt: `E 查看${station.title}`,
      position: station.position,
      interactionRadius: 2.65,
      station,
      detail: {
        kicker: station.kicker,
        title: `${station.index} / ${station.title}`,
        body: `${station.body}\n\n${station.detail}`,
        meta: station.meta
      }
    })
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    group.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
  }

  return group
}

function createStationInstallation(station, index) {
  if (station.kind === 'lanterns') return createMasterLanterns(station, index)
  if (station.kind === 'tree') return createLineageTree(station, index)
  if (station.kind === 'cabinets') return createProtectionCabinets(station, index)
  if (station.kind === 'workshop') return createWorkshopTable(station, index)
  if (station.kind === 'stage') return createPublicStage(station, index)
  return createMediaWall(station, index)
}

function createMasterLanterns(station, index) {
  const group = createStationBase(station, index, true)
  const targetId = `heritage-${station.id}`
  for (let i = 0; i < 4; i += 1) {
    const x = -1.18 + i * 0.78
    const lantern = new THREE.Group()
    lantern.position.set(x, -0.02 + Math.sin(i) * 0.05, 0.16)

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 1.02, 24),
      new THREE.MeshStandardMaterial({
        color: i % 2 ? 0x5a281e : 0x26331f,
        roughness: 0.52,
        metalness: 0.08,
        emissive: i % 2 ? RED : LEAF,
        emissiveIntensity: 0.09,
        transparent: true,
        opacity: 0.88
      })
    )
    body.position.y = 0.12
    lantern.add(body)

    const portrait = createPlaneTextureMesh(createPortraitTexture(i), 0.36, 0.62, { opacity: 0.88 })
    portrait.position.set(0, 0.1, 0.265)
    lantern.add(portrait)

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.06, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x22140c, roughness: 0.64, metalness: 0.12 })
    )
    cap.position.y = 0.68
    lantern.add(cap)

    lantern.userData.phase = i * 0.72
    group.add(lantern)
  }

  group.userData.update = (elapsed, camera, activeTarget) => {
    updateStationBase(group, targetId, activeTarget, elapsed)
    group.children.forEach((child) => {
      if (!child.userData.phase) return
      child.position.y = Math.sin(elapsed * 0.9 + child.userData.phase) * 0.08
      child.rotation.y = Math.sin(elapsed * 0.55 + child.userData.phase) * 0.08
      child.traverse((part) => {
        if (part.material?.emissiveIntensity !== undefined) {
          part.material.emissiveIntensity = activeTarget?.id === targetId ? 0.16 : 0.08 + Math.sin(elapsed + child.userData.phase) * 0.02
        }
      })
    })
  }
  return group
}

function createLineageTree(station, index) {
  const group = createStationBase(station, index, false)
  const targetId = `heritage-${station.id}`
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x352516, roughness: 0.7, emissive: LEAF, emissiveIntensity: 0.04 })
  const glowMaterial = new THREE.MeshBasicMaterial({ color: LEAF, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending })

  const trunk = createBranchTube([
    new THREE.Vector3(0, -0.9, 0),
    new THREE.Vector3(0.06, -0.1, 0.03),
    new THREE.Vector3(-0.04, 0.68, 0.02),
    new THREE.Vector3(0.08, 1.15, 0)
  ], 0.055, trunkMaterial)
  group.add(trunk)

  const branches = [
    [[0.02, 0.1, 0], [-0.72, 0.52, 0.05], [-1.18, 0.88, 0.02]],
    [[0.04, 0.32, 0], [0.72, 0.62, 0.04], [1.18, 0.98, 0.02]],
    [[0.02, 0.65, 0], [-0.42, 1.06, 0.05], [-0.76, 1.34, 0.02]],
    [[0.05, 0.82, 0], [0.48, 1.16, 0.04], [0.86, 1.48, 0.02]]
  ].map((points) => createBranchTube(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), 0.026, trunkMaterial.clone()))
  branches.forEach((branch) => group.add(branch))

  const nodes = [
    [-1.18, 0.88, 0.08],
    [1.18, 0.98, 0.08],
    [-0.76, 1.34, 0.08],
    [0.86, 1.48, 0.08],
    [0.08, 1.18, 0.08]
  ].map(([x, y, z], nodeIndex) => {
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.1 + nodeIndex * 0.006, 24, 12), glowMaterial.clone())
    node.position.set(x, y, z)
    node.userData.phase = nodeIndex * 0.55
    group.add(node)
    return node
  })

  const label = createPlaneTextureMesh(createStationMiniLabel(station, LEAF), 2.15, 0.55, { opacity: 0.84 })
  label.position.set(0, -1.0, 0.16)
  group.add(label)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateStationBase(group, targetId, activeTarget, elapsed)
    trunk.material.emissiveIntensity = active ? 0.12 : 0.04
    branches.forEach((branch, branchIndex) => {
      branch.material.emissiveIntensity = active ? 0.1 : 0.035 + Math.sin(elapsed + branchIndex) * 0.012
    })
    nodes.forEach((node) => {
      node.scale.setScalar(1 + Math.sin(elapsed * 1.5 + node.userData.phase) * (active ? 0.22 : 0.11))
      node.material.opacity = active ? 0.72 : 0.34 + Math.sin(elapsed + node.userData.phase) * 0.08
    })
  }
  return group
}

function createProtectionCabinets(station, index) {
  const group = createStationBase(station, index, true)
  const targetId = `heritage-${station.id}`
  for (let i = 0; i < 3; i += 1) {
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 1.38 + i * 0.12, 0.34),
      new THREE.MeshStandardMaterial({
        color: i % 2 ? 0x2e2417 : 0x44331e,
        roughness: 0.62,
        metalness: 0.16,
        emissive: GOLD,
        emissiveIntensity: 0.028
      })
    )
    cabinet.position.set(-0.92 + i * 0.92, -0.08 + i * 0.07, 0.08)
    group.add(cabinet)
    for (let j = 0; j < 4; j += 1) {
      const drawer = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.18, 0.035),
        new THREE.MeshBasicMaterial({ color: i % 2 ? LEAF : GOLD, transparent: true, opacity: 0.28 })
      )
      drawer.position.set(cabinet.position.x, -0.55 + j * 0.3 + i * 0.07, 0.275)
      drawer.userData.phase = i + j * 0.3
      group.add(drawer)
    }
  }

  const scroll = createPlaneTextureMesh(createArchiveScrollTexture(), 1.15, 1.5, { opacity: 0.9 })
  scroll.position.set(1.52, 0.18, 0.24)
  group.add(scroll)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateStationBase(group, targetId, activeTarget, elapsed)
    group.children.forEach((child) => {
      if (child.geometry?.type === 'BoxGeometry' && child.material?.emissiveIntensity !== undefined) {
        child.material.emissiveIntensity = active ? 0.09 : 0.026 + Math.sin(elapsed * 0.8 + child.position.x) * 0.01
      }
      if (child.userData.phase !== undefined && child.material?.opacity !== undefined) {
        child.material.opacity = active ? 0.48 : 0.2 + Math.sin(elapsed * 1.2 + child.userData.phase) * 0.06
      }
    })
  }
  return group
}

function createWorkshopTable(station, index) {
  const group = createStationBase(station, index, true)
  const targetId = `heritage-${station.id}`
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.18, 0.92),
    new THREE.MeshStandardMaterial({ color: 0x4b2c17, roughness: 0.6, metalness: 0.08, emissive: GOLD, emissiveIntensity: 0.035 })
  )
  table.position.set(0, -0.42, 0.12)
  group.add(table)

  const tools = [
    [-0.8, -0.27, 0.27, 0.56, 0.025, RED],
    [-0.2, -0.25, 0.28, 0.42, 0.02, LEAF],
    [0.42, -0.26, 0.28, 0.5, 0.018, GOLD]
  ].map(([x, y, z, length, radius, color], toolIndex) => {
    const tool = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 14),
      new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.32, emissive: color, emissiveIntensity: 0.04 })
    )
    tool.position.set(x, y, z)
    tool.rotation.z = Math.PI / 2 + toolIndex * 0.35
    tool.userData.phase = toolIndex * 0.4
    group.add(tool)
    return tool
  })

  const puppetSheet = createPlaneTextureMesh(createPracticeSheetTexture(), 1.02, 0.72, { opacity: 0.9 })
  puppetSheet.position.set(0.78, -0.24, 0.39)
  puppetSheet.rotation.x = -0.24
  group.add(puppetSheet)

  const cards = ['刻', '染', '装', '演'].map((label, cardIndex) => {
    const card = createPlaneTextureMesh(createTabletTexture(label, cardIndex), 0.38, 0.5, { opacity: 0.82 })
    card.position.set(-0.76 + cardIndex * 0.42, 0.1, 0.33)
    card.userData.phase = cardIndex * 0.5
    group.add(card)
    return card
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateStationBase(group, targetId, activeTarget, elapsed)
    table.material.emissiveIntensity = active ? 0.1 : 0.035
    tools.forEach((tool) => {
      tool.rotation.y = Math.sin(elapsed * 0.7 + tool.userData.phase) * 0.08
      tool.material.emissiveIntensity = active ? 0.1 : 0.04
    })
    cards.forEach((card) => {
      card.position.y = 0.1 + Math.sin(elapsed * 1.1 + card.userData.phase) * 0.045
      card.material.opacity = active ? 0.98 : 0.74 + Math.sin(elapsed + card.userData.phase) * 0.05
    })
  }
  return group
}

function createPublicStage(station, index) {
  const group = createStationBase(station, index, true)
  const targetId = `heritage-${station.id}`
  const screen = createPlaneTextureMesh(createStageScreenTexture(), 2.18, 1.12, { opacity: 0.9 })
  screen.position.set(0, 0.18, 0.2)
  group.add(screen)

  const puppet = createPlaneTextureMesh(createShadowFigureTexture(LEAF), 0.6, 0.88, {
    opacity: 0.82,
    blending: THREE.AdditiveBlending
  })
  puppet.position.set(-0.18, 0.16, 0.28)
  group.add(puppet)

  const audience = []
  for (let i = 0; i < 10; i += 1) {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 ? GOLD : LEAF, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
    )
    dot.position.set(-0.95 + i * 0.21, -0.72 + Math.sin(i) * 0.05, 0.55)
    dot.userData.phase = i * 0.27
    group.add(dot)
    audience.push(dot)
  }

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateStationBase(group, targetId, activeTarget, elapsed)
    puppet.position.x = -0.18 + Math.sin(elapsed * 1.2) * 0.16
    puppet.material.opacity = active ? 1 : 0.74 + Math.sin(elapsed * 1.4) * 0.08
    screen.material.opacity = active ? 0.98 : 0.82
    audience.forEach((dot) => {
      dot.scale.setScalar(1 + Math.sin(elapsed * 1.5 + dot.userData.phase) * 0.18)
      dot.material.opacity = active ? 0.72 : 0.36 + Math.sin(elapsed + dot.userData.phase) * 0.08
    })
  }
  return group
}

function createMediaWall(station, index) {
  const group = createStationBase(station, index, false)
  const targetId = `heritage-${station.id}`
  const screens = []
  for (let i = 0; i < 7; i += 1) {
    const col = i % 4
    const row = Math.floor(i / 4)
    const screen = createPlaneTextureMesh(createMediaCardTexture(i), 0.78, 1.18, { opacity: 0.86 })
    screen.position.set(-1.25 + col * 0.82 + row * 0.36, 0.22 + row * 0.72 + Math.sin(i) * 0.04, 0.14)
    screen.userData.phase = i * 0.36
    group.add(screen)
    screens.push(screen)
  }

  const dataLines = createDataWallLines()
  dataLines.position.set(0, 0.22, 0.08)
  group.add(dataLines)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateStationBase(group, targetId, activeTarget, elapsed)
    screens.forEach((screen) => {
      screen.position.y += Math.sin(elapsed * 0.9 + screen.userData.phase) * 0.0005
      screen.material.opacity = active ? 0.98 : 0.72 + Math.sin(elapsed + screen.userData.phase) * 0.08
    })
    dataLines.userData.update?.(elapsed, active)
  }
  return group
}

function createStationBase(station, index, wallMounted) {
  const group = new THREE.Group()
  const left = station.position[0] < 0
  const back = station.position[1] < -6.8
  const wallX = left ? -9.58 : 9.58
  const color = index % 2 ? GOLD : LEAF

  if (back) {
    group.position.set(station.position[0], 2.1, -10.58)
    group.rotation.y = 0
  } else if (wallMounted) {
    group.position.set(wallX, 2.08, station.position[1])
    group.rotation.y = left ? Math.PI / 2 : -Math.PI / 2
  } else {
    group.position.set(station.position[0], 2.02, station.position[1])
    group.rotation.y = left ? 0.36 : -0.36
  }

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.75, 0.12),
    new THREE.MeshStandardMaterial({
      color: INK,
      roughness: 0.68,
      metalness: 0.14,
      emissive: color,
      emissiveIntensity: 0.025
    })
  )
  plate.position.z = -0.08
  plate.userData.role = 'station-plate'
  group.add(plate)

  const frame = createPlaneTextureMesh(createFrameTexture(color, index % 2 ? LEAF : GOLD), 3.45, 2.98, {
    opacity: 0.14,
    blending: THREE.AdditiveBlending
  })
  frame.position.z = 0.06
  frame.userData.role = 'station-frame'
  group.add(frame)

  const label = createPlaneTextureMesh(createStationHeaderTexture(station, color), 2.62, 0.62, { opacity: 0.9 })
  label.position.set(-0.12, 1.02, 0.08)
  label.userData.role = 'station-label'
  group.add(label)

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.43, 72),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  marker.rotation.x = -Math.PI / 2
  marker.position.set(station.guide[0] - group.position.x, FLOOR_Y - group.position.y + 0.1, station.guide[2] - group.position.z)
  marker.userData.role = 'station-marker'
  group.add(marker)

  return group
}

function updateStationBase(group, targetId, activeTarget, elapsed) {
  const active = activeTarget?.id === targetId
  group.children.forEach((child) => {
    if (child.userData.role === 'station-plate') {
      child.material.emissiveIntensity = active ? 0.13 : 0.025
    }
    if (child.userData.role === 'station-frame') {
      child.material.opacity = active ? 0.44 + Math.sin(elapsed * 2.2) * 0.06 : 0.13
    }
    if (child.userData.role === 'station-marker') {
      child.rotation.z = elapsed * (active ? 0.72 : 0.25)
      child.material.opacity = active ? 0.48 : 0.18 + Math.sin(elapsed * 1.2) * 0.04
    }
  })
}

function createHeritageRoute() {
  const group = new THREE.Group()
  const points = [
    [0, 9.6],
    [0, 0.15],
    [-3.55, 6.95],
    [0, 0.15],
    [-4.9, 2.0],
    [0, 0.15],
    [3.55, 5.35],
    [0, 0.15],
    [3.45, -1.15],
    [0, 0.15],
    [-3.55, -3.95],
    [0, 0.15],
    [0, -5.35]
  ]
  const segments = []

  for (let i = 0; i < points.length - 1; i += 1) {
    const segment = createRouteSegment(points[i], points[i + 1], i % 2 ? GOLD : LEAF)
    group.add(segment)
    segments.push(segment)
  }

  heritageStations.forEach((station, index) => {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.51, 72),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? GOLD : LEAF,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.set(station.guide[0], FLOOR_Y + 0.105, station.guide[2])
    marker.userData.stationId = `heritage-${station.id}`
    group.add(marker)
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    segments.forEach((segment, index) => {
      const wave = 0.5 + Math.sin(elapsed * 1.18 - index * 0.33) * 0.5
      segment.material.opacity = 0.055 + wave * 0.04 + (activeTarget ? 0.015 : 0)
      segment.scale.z = 0.78 + wave * 0.22
    })
    group.children.forEach((child) => {
      if (!child.userData.stationId) return
      const active = activeTarget?.id === child.userData.stationId
      child.rotation.z = elapsed * (active ? 0.74 : 0.25)
      child.material.opacity = active ? 0.48 : 0.18 + Math.sin(elapsed * 1.1) * 0.04
    })
  }

  return group
}

function createCanopyThreads() {
  const group = new THREE.Group()
  heritageStations.forEach((station, index) => {
    const line = createThreadLine(new THREE.Vector3(0, 3.35, 0.15), new THREE.Vector3(station.position[0] * 0.84, 3.0 + Math.sin(index) * 0.18, station.position[1]), index % 2 ? GOLD : LEAF, 0.014)
    line.userData.phase = index * 0.42
    group.add(line)
  })
  for (let i = 0; i < 5; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.8 + i * 1.25, 1.82 + i * 1.25, 160),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? GOLD : LEAF,
        transparent: true,
        opacity: 0.055,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.set(0, 4.82 + i * 0.045, 0.1)
    ring.userData.phase = i * 0.6
    group.add(ring)
  }
  group.userData.update = (elapsed) => {
    group.children.forEach((child) => {
      if (child.geometry?.type === 'CylinderGeometry') {
        child.material.opacity = 0.06 + Math.sin(elapsed + child.userData.phase) * 0.025
      } else {
        child.rotation.z = elapsed * 0.025 * (child.userData.phase % 2 ? -1 : 1)
        child.material.opacity = 0.04 + Math.sin(elapsed * 0.8 + child.userData.phase) * 0.018
      }
    })
  }
  return group
}

function createMoteField() {
  const group = new THREE.Group()
  const count = 760
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (seededUnit(i, 15.29) - 0.5) * 18.2
    positions[i * 3 + 1] = seededUnit(i, 49.73) * 5.8 - 1.05
    positions[i * 3 + 2] = seededUnit(i, 87.61) * 22.2 - 10.0
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: LEAF,
      size: 0.018,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  group.add(points)
  group.userData.update = (elapsed) => {
    points.rotation.y = elapsed * 0.006
    points.position.y = Math.sin(elapsed * 0.42) * 0.035
  }
  return group
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

function createRouteSegment(start, end, color) {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.hypot(dx, dz)
  const segment = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.012, 0.085),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  segment.position.set((start[0] + end[0]) / 2, FLOOR_Y + 0.09, (start[1] + end[1]) / 2)
  segment.rotation.y = -Math.atan2(dz, dx)
  return segment
}

function createThreadLine(start, end, color, radius = 0.01) {
  const direction = end.clone().sub(start)
  const length = direction.length()
  const line = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 10),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  line.position.copy(start).addScaledVector(direction, 0.5)
  line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  return line
}

function createBranchTube(points, radius, material) {
  const curve = new THREE.CatmullRomCurve3(points)
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 28, radius, 10, false), material)
}

function createDataWallLines() {
  const group = new THREE.Group()
  for (let i = 0; i < 10; i += 1) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 0.012, 0.024),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? GOLD : LEAF,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    line.position.set(0, -1.08 + i * 0.26, 0.02)
    line.userData.phase = i * 0.28
    group.add(line)
  }
  group.userData.update = (elapsed, active) => {
    group.children.forEach((line) => {
      line.material.opacity = (active ? 0.18 : 0.07) + Math.sin(elapsed * 1.6 + line.userData.phase) * 0.04
      line.scale.x = 0.74 + Math.sin(elapsed * 0.7 + line.userData.phase) * 0.12
    })
  }
  return group
}

function createPlaneTextureMesh(texture, width, height, {
  opacity = 1,
  blending,
  side = THREE.DoubleSide
} = {}) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity,
      side,
      blending,
      depthWrite: opacity >= 0.95
    })
  )
}

function createTitleTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(5,8,5,0.84)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(LEAF)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('LIVING HERITAGE COURTYARD', 70, 78)
  ctx.fillStyle = colorCss(LEAF)
  ctx.font = '900 80px "Microsoft YaHei", sans-serif'
  ctx.fillText('非遗传承庭院', 70, 176)
  ctx.fillStyle = 'rgba(245,239,222,0.76)'
  ctx.font = '30px "Microsoft YaHei", sans-serif'
  wrapText(ctx, '人物、谱系、保护、教学、展演和传播围绕活态传承台展开。', 70, 242, 1080, 40, 2)
  return toTexture(canvas)
}

function createSmallPanelTexture(title, kicker, body, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(5,8,5,0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(kicker, 48, 68)
  ctx.fillStyle = colorCss(color)
  ctx.font = '800 46px "Microsoft YaHei", sans-serif'
  ctx.fillText(title, 48, 132)
  ctx.fillStyle = 'rgba(245,239,222,0.76)'
  ctx.font = '27px "Microsoft YaHei", sans-serif'
  wrapText(ctx, body, 48, 190, 790, 38, 3)
  return toTexture(canvas)
}

function createStationHeaderTexture(station, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(7,10,6,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.38
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '700 26px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`${station.index} / ${station.kicker}`, 44, 70)
  ctx.fillStyle = colorCss(color)
  ctx.font = '900 56px "Microsoft YaHei", sans-serif'
  ctx.fillText(station.title, 44, 144)
  ctx.fillStyle = 'rgba(245,239,222,0.72)'
  ctx.font = '25px "Microsoft YaHei", sans-serif'
  wrapText(ctx, station.body, 44, 198, 790, 34, 2)
  return toTexture(canvas)
}

function createStationMiniLabel(station, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(6,10,6,0.72)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(station.kicker, 42, 64)
  ctx.fillStyle = colorCss(color)
  ctx.font = '800 46px "Microsoft YaHei", sans-serif'
  ctx.fillText(station.title, 42, 132)
  return toTexture(canvas)
}

function createTabletTexture(label, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = index % 2 ? 'rgba(38,51,31,0.72)' : 'rgba(52,36,20,0.72)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? GOLD : LEAF)
  ctx.globalAlpha = 0.64
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(index % 2 ? GOLD : LEAF)
  ctx.font = '900 132px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, canvas.width / 2, canvas.height / 2)
  return toTexture(canvas)
}

function createPortraitTexture(index) {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 560
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(246,220,158,0.12)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? GOLD : LEAF)
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.fillStyle = 'rgba(5,6,4,0.82)'
  ctx.beginPath()
  ctx.ellipse(180, 160, 58, 74, Math.sin(index) * 0.08, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(114, 250)
  ctx.quadraticCurveTo(180, 205, 246, 250)
  ctx.lineTo(270, 438)
  ctx.lineTo(90, 438)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = colorCss(index % 2 ? LEAF : GOLD)
  ctx.font = '700 28px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`传承人 ${index + 1}`, 180, 500)
  return toTexture(canvas)
}

function createArchiveScrollTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 420
  canvas.height = 620
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(224,201,153,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = 'rgba(69,42,22,0.5)'
  ctx.lineWidth = 8
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.fillStyle = 'rgba(75,44,22,0.72)'
  ctx.font = '800 42px "Microsoft YaHei", sans-serif'
  ctx.fillText('保护档案', 62, 104)
  ctx.font = '28px "Microsoft YaHei", sans-serif'
  ;['名录申报', '资料采录', '影件修复', '剧目整理', '公共展演'].forEach((line, index) => {
    ctx.fillText(line, 74, 190 + index * 70)
    ctx.fillRect(58, 198 + index * 70, 10, 10)
  })
  return toTexture(canvas)
}

function createPracticeSheetTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 520
  canvas.height = 380
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(238,216,165,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(RED)
  ctx.lineWidth = 6
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40)
  ctx.strokeStyle = colorCss(INK)
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.ellipse(250, 102, 48, 62, 0.08, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(218, 172)
  ctx.bezierCurveTo(188, 228, 196, 290, 172, 332)
  ctx.lineTo(328, 332)
  ctx.bezierCurveTo(304, 288, 316, 226, 282, 172)
  ctx.stroke()
  ctx.fillStyle = 'rgba(69,42,22,0.72)'
  ctx.font = '700 26px "Microsoft YaHei", sans-serif'
  ctx.fillText('练习影件', 40, 62)
  return toTexture(canvas)
}

function createStageScreenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 480
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(245,231,194,0.18)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(GOLD)
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 6
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(5,6,4,0.74)'
  ctx.fillRect(94, 142, 710, 180)
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('PUBLIC STAGE', 54, 86)
  ctx.fillStyle = 'rgba(245,239,222,0.72)'
  ctx.font = '34px "Microsoft YaHei", sans-serif'
  ctx.fillText('公共展演现场', 54, 390)
  return toTexture(canvas)
}

function createShadowFigureTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 560
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(4,4,3,0.82)'
  ctx.strokeStyle = colorCss(color)
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.ellipse(178, 98, 46, 58, 0.04, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(138, 172)
  ctx.bezierCurveTo(100, 262, 116, 386, 74, 500)
  ctx.lineTo(286, 500)
  ctx.bezierCurveTo(244, 386, 260, 262, 218, 172)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  return toTexture(canvas)
}

function createMediaCardTexture(index) {
  const labels = ['短视频', '课程', '文创', '展演', '采集', '线上展', '共创']
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 560
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = index % 2 ? 'rgba(6,14,10,0.88)' : 'rgba(18,12,8,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? LEAF : GOLD)
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(index % 2 ? GOLD : LEAF)
  ctx.font = '700 26px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`MEDIA ${String(index + 1).padStart(2, '0')}`, 40, 72)
  ctx.fillStyle = 'rgba(245,239,222,0.12)'
  ctx.fillRect(48, 118, 264, 260)
  ctx.fillStyle = colorCss(index % 2 ? LEAF : GOLD)
  ctx.font = '900 44px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(labels[index] || '传播', 180, 454)
  return toTexture(canvas)
}

function createFrameTexture(accent, secondary) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(accent)
  ctx.lineWidth = 8
  ctx.globalAlpha = 0.7
  const inset = 28
  ctx.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2)
  ctx.strokeStyle = colorCss(secondary)
  ctx.lineWidth = 5
  const corner = 104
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
  ctx.globalAlpha = 1
  return toTexture(canvas)
}

function createSurfaceTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = type === 'floor' ? '#3b2d1c' : '#b3a47e'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (let i = 0; i < 900; i += 1) {
    const grain = seededUnit(i, type === 'floor' ? 6.91 : 8.19)
    const x = seededUnit(i, type === 'floor' ? 21.47 : 25.13) * 512
    const y = seededUnit(i, type === 'floor' ? 39.83 : 45.11) * 512
    const width = seededUnit(i, 63.07) * 5 + 1
    const height = seededUnit(i, 77.53) * 3 + 1
    ctx.fillStyle = grain > 0.5 ? 'rgba(255,244,210,0.055)' : 'rgba(0,0,0,0.055)'
    ctx.fillRect(x, y, width, height)
  }

  ctx.strokeStyle = type === 'floor' ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.07)'
  for (let i = 0; i < 32; i += 1) {
    const y = i * 17 + seededUnit(i, type === 'floor' ? 101.41 : 107.29) * 12
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(140, y + 18, 330, y - 16, 512, y + 8)
    ctx.stroke()
  }

  if (type === 'floor') {
    drawCourtyardFloorTexture(ctx)
  } else {
    drawCourtyardWallTexture(ctx)
  }

  ctx.globalAlpha = 0.06
  ctx.fillStyle = colorCss(LEAF)
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.globalAlpha = 1

  const texture = toTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'floor' ? 3 : 2, type === 'floor' ? 4 : 1.4)
  return texture
}

function drawCourtyardFloorTexture(ctx) {
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(20,12,6,0.24)'
  for (let y = 42; y < 512; y += 58) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.bezierCurveTo(120, y - 5, 290, y + 7, 512, y + 0.5)
    ctx.stroke()
  }

  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(244,199,111,0.12)'
  for (let x = 38; x < 512; x += 74) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 18)
    ctx.bezierCurveTo(x - 4, 155, x + 7, 318, x + 0.5, 496)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(166,226,138,0.13)'
  ctx.lineWidth = 2
  ;[
    [56, 388, 126, 354, 196, 370],
    [310, 92, 356, 136, 438, 118],
    [252, 430, 308, 396, 382, 414]
  ].forEach(([x1, y1, x2, y2, x3, y3]) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(x2, y2, x3, y3)
    ctx.stroke()
  })

  ctx.fillStyle = 'rgba(244,199,111,0.06)'
  ;[
    [96, 92, 86, 18],
    [282, 240, 126, 22],
    [350, 346, 96, 20]
  ].forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h)
  })
  ctx.restore()
}

function drawCourtyardWallTexture(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(88,50,24,0.18)'
  ctx.lineWidth = 3
  for (let x = 34; x < 512; x += 68) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 36)
    ctx.lineTo(x + 0.5, 482)
    ctx.stroke()
  }
  ctx.lineWidth = 2
  for (let y = 70; y < 512; y += 96) {
    ctx.beginPath()
    ctx.moveTo(18, y + 0.5)
    ctx.lineTo(494, y + 0.5)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(88,50,24,0.08)'
  ;[
    [54, 86, 78, 126],
    [286, 58, 96, 168],
    [386, 264, 74, 142]
  ].forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h)
  })

  ctx.fillStyle = 'rgba(166,226,138,0.08)'
  ;[
    [142, 128, 24, 12],
    [166, 150, 32, 14],
    [214, 118, 22, 10],
    [338, 302, 34, 14],
    [376, 328, 24, 12]
  ].forEach(([x, y, w, h]) => {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, -0.35, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.restore()
}

function colorCss(color) {
  return `#${color.toString(16).padStart(6, '0')}`
}

function toTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 8) {
  const chars = String(text || '').replace(/\s+/g, ' ').split('')
  let line = ''
  let lineCount = 0
  for (let i = 0; i < chars.length; i += 1) {
    const testLine = line + chars[i]
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y)
      line = chars[i]
      y += lineHeight
      lineCount += 1
      if (lineCount >= maxLines) return
    } else {
      line = testLine
    }
  }
  if (line && lineCount < maxLines) ctx.fillText(line, x, y)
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
