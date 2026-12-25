import * as THREE from 'three'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const BLUE = 0x8cc9ff
const PINK = 0xff7cb1
const CYAN = 0x65f3ff
const GOLD = 0xf4c76f
const DARK = 0x07101a
const FLOOR_Y = -1.34

const aiProfile = getHallPlayerProfile({
  baseProfile: 'wallGallery',
  fov: 68,
  far: 125,
  eyeHeight: 1.62,
  bodyRadius: 0.36,
  walkSpeed: 2.12,
  interactionRadius: 2.35,
  spawn: {
    position: [0, 1.62, 10.78],
    yaw: 0,
    pitch: -0.045
  }
})

export const aiLabStations = [
  {
    id: 'prompt',
    index: '01',
    title: '提示词控制台',
    kicker: 'PROMPT CONSOLE',
    kind: 'console',
    position: [-3.75, 4.62],
    guide: [-2.05, 1.62, 6.1],
    target: [-3.75, 2.05, 4.62],
    body: '观众通过问题、关键词、角色设定和地域意图组织创作方向。提示词控制台负责把模糊想法转成可执行的生成条件。',
    detail: '当前版本不会调用后端生成接口，只用空间装置表现流程。后续如果接入真实 AI 服务，这里适合放输入框、提示词模板和历史记录。',
    meta: [
      { label: '流程位置', value: '创意意图输入' },
      { label: '后续接口', value: '提示词模板、用户输入、会话记录' }
    ]
  },
  {
    id: 'image',
    index: '02',
    title: '图像合成墙',
    kicker: 'IMAGE SYNTHESIS',
    kind: 'image-wall',
    position: [3.75, 4.48],
    guide: [2.05, 1.62, 6.05],
    target: [3.75, 2.08, 4.48],
    body: '生成式图像可以用于草图、色彩方案和角色变体探索，最终仍需要人工审美、文化校对和工艺约束。',
    detail: '合成墙展示多张并列候选图，强调 AI 输出不是最终作品，而是可比较、可筛选、可再编辑的视觉草案。',
    meta: [
      { label: '流程位置', value: '造型草图与风格探索' },
      { label: '后续素材', value: '生成图、参考图、人工修订版本' }
    ]
  },
  {
    id: 'motion',
    index: '03',
    title: '动作骨架台',
    kicker: 'MOTION RIG',
    kind: 'skeleton',
    position: [6.42, -1.18],
    guide: [3.92, 1.62, -0.86],
    target: [6.42, 2.0, -1.18],
    body: '皮影动作来自杆件、关节和节奏。数字化时可以拆成骨架、关键帧和动作样本，让传统操纵经验被学习和复现。',
    detail: '动作骨架台用发光关节和连杆模拟皮影动作结构。未来可接入动作捕捉、手势识别或关键帧编辑数据。',
    meta: [
      { label: '流程位置', value: '动作结构采样' },
      { label: '后续素材', value: '骨架数据、关键帧、动作片段' }
    ]
  },
  {
    id: 'binding',
    index: '04',
    title: '关节绑定舱',
    kicker: 'JOINT BINDING',
    kind: 'binding',
    position: [4.7, -6.45],
    guide: [2.95, 1.62, -4.45],
    target: [4.7, 2.0, -6.45],
    body: '影件被拆成头、身、臂、腿和操纵杆之后，需要重新建立层级、旋转轴和运动约束，才能进入数字表演。',
    detail: '绑定舱表现“工艺结构如何转成计算结构”。这里后续可以接入真实皮影分层图片，展示从静态图到可动角色的转换。',
    meta: [
      { label: '流程位置', value: '影件分层与关节约束' },
      { label: '后续素材', value: '分层 PNG、骨骼绑定、操纵杆映射' }
    ]
  },
  {
    id: 'versions',
    index: '05',
    title: '共创版本架',
    kicker: 'VERSION RACK',
    kind: 'versions',
    position: [-0.55, -7.75],
    guide: [-0.55, 1.62, -4.95],
    target: [-0.55, 2.1, -7.75],
    body: '共创成果需要记录来源、参与者和修改过程。版本架用卡片表达从灵感、草图、修订到作品的迭代关系。',
    detail: '版本架提醒展厅后续不要只呈现最终图，还应保存生成条件、人工修改和审核意见，让 AI 共创有可追溯的档案。',
    meta: [
      { label: '流程位置', value: '版本沉淀与协作记录' },
      { label: '后续素材', value: '版本链、参与者、修改说明' }
    ]
  },
  {
    id: 'review',
    index: '06',
    title: '审核发布门',
    kicker: 'REVIEW GATE',
    kind: 'review',
    position: [-6.42, -1.48],
    guide: [-3.92, 1.62, -0.98],
    target: [-6.42, 2.1, -1.48],
    body: 'AI 产物进入展陈前，需要经过文化语义、图像版权、内容准确性和展示安全的审核流程。',
    detail: '审核发布门用四道扫描框表示准确性、版权、文化适配和展示安全。它把“能生成”之后必须面对的责任问题放进展厅。',
    meta: [
      { label: '流程位置', value: '人工审核与发布' },
      { label: '后续机制', value: '审核状态、版权说明、安全提示' }
    ]
  }
]

export function createAiLabHallWorld(container, {
  onActiveChange,
  onInteract,
  onFirstFrame
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x02050a)
  scene.fog = new THREE.FogExp2(0x030811, 0.024)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  container.appendChild(renderer.domElement)

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -9.35,
      maxX: 9.35,
      minZ: -10.25,
      maxZ: 12.8
    },
    obstacles: [
      { x: 0, z: 0, radius: 1.92 },
      ...aiLabStations.map((station) => ({
        x: station.position[0],
        z: station.position[1],
        radius: station.id === 'versions' ? 1.0 : 0.76
      }))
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
    profile: aiProfile,
    spawnPose: aiProfile.spawn,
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

  const shell = createLabShell()
  const loop = createLabLoop()
  const core = createGenerativeCore(registerTarget)
  const stations = createLabStations(registerTarget)
  const overhead = createOverheadDataRings()
  const particles = createParticleField()
  world.add(shell, loop, core, stations, overhead, particles)

  const ambient = new THREE.HemisphereLight(0xdff4ff, 0x03060c, 0.72)
  const coreLight = new THREE.PointLight(BLUE, 32, 29, 1.45)
  coreLight.position.set(0, 2.5, 0)
  const pinkLight = new THREE.PointLight(PINK, 14, 25, 1.6)
  pinkLight.position.set(-5.6, 2.8, 2.2)
  const cyanLight = new THREE.PointLight(CYAN, 12, 25, 1.6)
  cyanLight.position.set(5.4, 3.1, -2.6)
  const entryWash = new THREE.SpotLight(BLUE, 22, 34, Math.PI * 0.2, 0.74, 1.16)
  entryWash.position.set(0, 5.0, 10.2)
  entryWash.target.position.set(0, 1.3, -1.0)
  scene.add(ambient, coreLight, pinkLight, cyanLight, entryWash, entryWash.target)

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

function createLabShell() {
  const group = new THREE.Group()
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('floor'),
    color: 0x111927,
    roughness: 0.66,
    metalness: 0.18,
    emissive: BLUE,
    emissiveIntensity: 0.018
  })
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('wall'),
    color: 0x172538,
    roughness: 0.72,
    metalness: 0.14,
    emissive: PINK,
    emissiveIntensity: 0.012
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 26.6), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = FLOOR_Y
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(20.6, 7.6), wallMaterial)
  backWall.position.set(0, 2.2, -10.78)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(24.8, 7.6), wallMaterial.clone())
  leftWall.position.set(-10.25, 2.2, 0.75)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(24.8, 7.6), wallMaterial.clone())
  rightWall.position.set(10.25, 2.2, 0.75)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(20.6, 24.8),
    new THREE.MeshStandardMaterial({ color: 0x07101a, roughness: 0.7, metalness: 0.18, emissive: BLUE, emissiveIntensity: 0.018 })
  )
  ceiling.position.set(0, 5.85, 0.75)
  ceiling.rotation.x = Math.PI / 2
  group.add(ceiling)

  const title = createPlaneTextureMesh(createTitleTexture(), 6.2, 1.18, { opacity: 0.92 })
  title.position.set(0, 2.88, 11.04)
  title.rotation.y = Math.PI
  group.add(title)

  const entry = createPlaneTextureMesh(
    createSmallPanelTexture('实验舱入口', 'GENERATIVE LOOP', '沿环形光轨移动，靠近任一实验舱按 E 查看流程说明。', BLUE),
    1.9,
    0.4,
    { opacity: 0.42 }
  )
  entry.position.set(0, 3.55, 9.38)
  group.add(entry)

  createWallRibs(group, -10.1, Math.PI / 2)
  createWallRibs(group, 10.1, -Math.PI / 2)
  createCeilingStrips(group)

  group.userData.update = (elapsed, camera) => {
    entry.lookAt(camera.position.x, entry.position.y, camera.position.z)
    entry.material.opacity = 0.4 + Math.sin(elapsed * 0.95) * 0.028
  }

  return group
}

function createWallRibs(group, x, rotationY) {
  const material = new THREE.MeshBasicMaterial({
    color: BLUE,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
  for (let i = 0; i < 9; i += 1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 3.2, 0.08), material.clone())
    rib.position.set(x, 2.15, -8.0 + i * 2.1)
    rib.rotation.y = rotationY
    rib.userData.phase = i * 0.32
    group.add(rib)
  }
}

function createCeilingStrips(group) {
  for (let i = 0; i < 9; i += 1) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(18.8, 0.018, 0.04),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? PINK : CYAN,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    strip.position.set(0, 5.45 + Math.sin(i) * 0.16, -8.2 + i * 2.05)
    strip.userData.phase = i * 0.38
    group.add(strip)
  }
  group.userData.update = (elapsed) => {
    group.children.forEach((child) => {
      if (child.userData.phase === undefined || child.geometry?.type !== 'BoxGeometry') return
      child.material.opacity = 0.06 + Math.sin(elapsed * 1.0 + child.userData.phase) * 0.026
    })
  }
}

function createGenerativeCore(registerTarget) {
  const group = new THREE.Group()
  group.position.set(0, 0, 0)

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.86, 0.42, 96),
    new THREE.MeshStandardMaterial({
      color: 0x08121d,
      roughness: 0.44,
      metalness: 0.34,
      emissive: BLUE,
      emissiveIntensity: 0.08
    })
  )
  base.position.y = -1.07
  group.add(base)

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.58, 2),
    new THREE.MeshStandardMaterial({
      color: 0x102743,
      roughness: 0.32,
      metalness: 0.24,
      emissive: CYAN,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.86
    })
  )
  core.position.y = 0.45
  group.add(core)

  const orbitals = [1.2, 1.62, 2.18, 2.86].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.026, 144),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? PINK : BLUE,
        transparent: true,
        opacity: 0.18 - index * 0.024,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2 + index * 0.08
    ring.position.y = -0.6 + index * 0.15
    group.add(ring)
    return ring
  })

  const modules = ['意图', '图像', '动作', '绑定', '版本', '审核'].map((label, index) => {
    const angle = (index / 6) * Math.PI * 2
    const chip = createPlaneTextureMesh(createChipTexture(label, index), 0.66, 0.44, {
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    })
    chip.position.set(Math.cos(angle) * 1.18, 0.95 + Math.sin(index) * 0.07, Math.sin(angle) * 1.18)
    chip.rotation.y = -angle + Math.PI
    chip.userData.phase = index * 0.48
    group.add(chip)
    return chip
  })

  const label = createPlaneTextureMesh(
    createSmallPanelTexture('共创计算核心', 'CO-CREATION CORE', '把提示词、图像、动作、绑定、版本和审核串成一个可回看的闭环。', BLUE),
    3.45,
    0.88,
    { opacity: 0.88 }
  )
  label.position.set(0, 2.36, 1.42)
  group.add(label)

  registerTarget({
    id: 'ai-core',
    interactionType: 'ai-core',
    title: '共创计算核心',
    prompt: 'E 查看共创计算核心',
    position: [0, 0],
    interactionRadius: 3.05,
    detail: {
      kicker: 'CO-CREATION CORE',
      title: '共创计算核心',
      body: 'AI 创新实验厅目前不改后端，也不调用真实生成服务，而是先把完整工作流空间化：从提示词输入，到图像草图、动作骨架、关节绑定、版本沉淀，再到人工审核发布。\n\n后续材质和接口完善时，中央核心可以成为实时生成任务、素材状态和共创记录的可视化中枢。',
      meta: [
        { label: '空间功能', value: 'AI 共创流程总览与状态中枢' },
        { label: '开发边界', value: '当前仅前端展陈，不修改后端或数据库' }
      ]
    }
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.interactionType === 'ai-core'
    base.material.emissiveIntensity = active ? 0.18 : 0.08
    core.rotation.x = elapsed * 0.28
    core.rotation.y = elapsed * 0.46
    core.material.emissiveIntensity = active ? 0.34 : 0.18 + Math.sin(elapsed * 1.3) * 0.04
    orbitals.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.22 : 0.18)
      ring.material.opacity = (0.13 - index * 0.016) + Math.sin(elapsed * 1.2 + index) * 0.023 + (active ? 0.08 : 0)
    })
    modules.forEach((chip) => {
      chip.position.y = 0.95 + Math.sin(elapsed * 1.0 + chip.userData.phase) * 0.08
      chip.material.opacity = active ? 1 : 0.78 + Math.sin(elapsed + chip.userData.phase) * 0.06
    })
    label.lookAt(camera.position.x, label.position.y, camera.position.z)
    label.material.opacity = active ? 0.98 : 0.8
  }

  return group
}

function createLabStations(registerTarget) {
  const group = new THREE.Group()
  aiLabStations.forEach((station, index) => {
    const node = createStationPod(station, index)
    group.add(node)
    registerTarget({
      id: `ai-${station.id}`,
      interactionType: 'ai-station',
      title: station.title,
      prompt: `E 查看${station.title}`,
      position: station.position,
      interactionRadius: 3.2,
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

function createStationPod(station, index) {
  if (station.kind === 'console') return createPromptConsole(station, index)
  if (station.kind === 'image-wall') return createImageWall(station, index)
  if (station.kind === 'skeleton') return createMotionRig(station, index)
  if (station.kind === 'binding') return createBindingPod(station, index)
  if (station.kind === 'versions') return createVersionRack(station, index)
  return createReviewGate(station, index)
}

function createBasePod(station, index) {
  const group = new THREE.Group()
  group.position.set(station.position[0], 1.98, station.position[1])
  group.rotation.y = getStationFaceYaw(station)
  const color = index % 2 ? PINK : BLUE

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(3.05, 2.68, 0.12),
    new THREE.MeshStandardMaterial({
      color: DARK,
      roughness: 0.56,
      metalness: 0.24,
      emissive: color,
      emissiveIntensity: 0.035
    })
  )
  back.position.z = -0.08
  back.userData.role = 'pod-back'
  group.add(back)

  const frame = createPlaneTextureMesh(createFrameTexture(color, index % 2 ? BLUE : PINK), 3.3, 2.92, {
    opacity: 0.16,
    blending: THREE.AdditiveBlending
  })
  frame.position.z = 0.06
  frame.userData.role = 'pod-frame'
  group.add(frame)

  const header = createPlaneTextureMesh(createStationHeaderTexture(station, color), 2.58, 0.6, { opacity: 0.9 })
  header.position.set(0, 0.98, 0.08)
  header.userData.role = 'pod-header'
  group.add(header)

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
  marker.position.copy(getPodLocalGuideOffset(station, group))
  marker.userData.role = 'pod-marker'
  group.add(marker)

  return group
}

function getStationFaceYaw(station) {
  if (Array.isArray(station.guide) && station.guide.length >= 3) {
    return Math.atan2(station.guide[0] - station.position[0], station.guide[2] - station.position[1])
  }
  return Number.isFinite(station.angle) ? -station.angle + Math.PI : 0
}

function getPodLocalGuideOffset(station, group) {
  const offset = new THREE.Vector3(
    station.guide[0] - group.position.x,
    FLOOR_Y - group.position.y + 0.1,
    station.guide[2] - group.position.z
  )
  return offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -group.rotation.y)
}

function updateBasePod(group, targetId, activeTarget, elapsed) {
  const active = activeTarget?.id === targetId
  group.children.forEach((child) => {
    if (child.userData.role === 'pod-back') {
      child.material.emissiveIntensity = active ? 0.14 : 0.035
    }
    if (child.userData.role === 'pod-frame') {
      child.material.opacity = active ? 0.46 + Math.sin(elapsed * 2.2) * 0.06 : 0.15
    }
    if (child.userData.role === 'pod-marker') {
      child.rotation.z = elapsed * (active ? 0.78 : 0.25)
      child.material.opacity = active ? 0.48 : 0.18 + Math.sin(elapsed * 1.2) * 0.04
    }
  })
}

function createPromptConsole(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`

  const consoleBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.42, 0.84),
    new THREE.MeshStandardMaterial({ color: 0x091827, roughness: 0.42, metalness: 0.28, emissive: BLUE, emissiveIntensity: 0.05 })
  )
  consoleBody.position.set(0, -0.48, 0.22)
  group.add(consoleBody)

  const screen = createPlaneTextureMesh(createPromptScreenTexture(), 1.88, 0.72, { opacity: 0.92 })
  screen.position.set(0, 0.05, 0.26)
  group.add(screen)

  const keys = []
  for (let i = 0; i < 18; i += 1) {
    const key = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.035, 0.08),
      new THREE.MeshBasicMaterial({ color: i % 3 ? BLUE : PINK, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending })
    )
    key.position.set(-0.78 + (i % 6) * 0.31, -0.25 - Math.floor(i / 6) * 0.105, 0.66)
    key.userData.phase = i * 0.2
    group.add(key)
    keys.push(key)
  }

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    consoleBody.material.emissiveIntensity = active ? 0.12 : 0.05
    screen.material.opacity = active ? 1 : 0.84 + Math.sin(elapsed * 1.2) * 0.06
    keys.forEach((key) => {
      key.material.opacity = active ? 0.62 : 0.26 + Math.sin(elapsed * 3.0 + key.userData.phase) * 0.14
    })
  }
  return group
}

function createImageWall(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`
  const cards = []
  for (let i = 0; i < 6; i += 1) {
    const card = createPlaneTextureMesh(createGeneratedImageTexture(i), 0.62, 0.78, { opacity: 0.88 })
    card.position.set(-0.82 + (i % 3) * 0.82, 0.08 - Math.floor(i / 3) * 0.82, 0.16)
    card.userData.phase = i * 0.33
    group.add(card)
    cards.push(card)
  }

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    cards.forEach((card) => {
      card.position.y += Math.sin(elapsed * 0.9 + card.userData.phase) * 0.0005
      card.material.opacity = active ? 0.98 : 0.76 + Math.sin(elapsed + card.userData.phase) * 0.08
    })
  }
  return group
}

function createMotionRig(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`
  const joints = [
    [0, 0.54, 0.2],
    [0, 0.08, 0.2],
    [-0.46, -0.22, 0.2],
    [0.46, -0.22, 0.2],
    [-0.34, -0.78, 0.2],
    [0.34, -0.78, 0.2],
    [-0.72, 0.16, 0.2],
    [0.72, 0.16, 0.2]
  ].map(([x, y, z], jointIndex) => {
    const joint = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 18, 10),
      new THREE.MeshBasicMaterial({ color: jointIndex % 2 ? PINK : CYAN, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending })
    )
    joint.position.set(x, y, z)
    joint.userData.base = new THREE.Vector3(x, y, z)
    joint.userData.phase = jointIndex * 0.38
    group.add(joint)
    return joint
  })
  const bones = [
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 5],
    [1, 6],
    [1, 7]
  ].map(([a, b], boneIndex) => {
    const bone = createDynamicBone(joints[a], joints[b], boneIndex % 2 ? PINK : BLUE)
    group.add(bone)
    return bone
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    joints.forEach((joint) => {
      joint.position.x = joint.userData.base.x + Math.sin(elapsed * 1.4 + joint.userData.phase) * (active ? 0.085 : 0.045)
      joint.position.y = joint.userData.base.y + Math.cos(elapsed * 1.1 + joint.userData.phase) * (active ? 0.065 : 0.035)
      joint.material.opacity = active ? 0.92 : 0.58 + Math.sin(elapsed + joint.userData.phase) * 0.08
    })
    bones.forEach((bone) => bone.userData.update())
  }
  return group
}

function createBindingPod(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`
  const layers = ['头', '身', '臂', '腿', '杆'].map((label, layerIndex) => {
    const layer = createPlaneTextureMesh(createLayerTexture(label, layerIndex), 0.46, 0.76, {
      opacity: 0.86,
      blending: THREE.AdditiveBlending
    })
    layer.position.set(-0.96 + layerIndex * 0.48, -0.05 + Math.sin(layerIndex) * 0.08, 0.17 + layerIndex * 0.012)
    layer.userData.phase = layerIndex * 0.45
    group.add(layer)
    return layer
  })

  const axes = []
  for (let i = 0; i < 4; i += 1) {
    const axis = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.01, 8, 48),
      new THREE.MeshBasicMaterial({ color: i % 2 ? PINK : BLUE, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending })
    )
    axis.position.set(-0.48 + i * 0.32, -0.45 + i * 0.16, 0.28)
    axis.rotation.x = Math.PI / 2
    axis.userData.phase = i * 0.5
    group.add(axis)
    axes.push(axis)
  }

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    layers.forEach((layer) => {
      layer.position.y = -0.05 + Math.sin(elapsed * 0.85 + layer.userData.phase) * (active ? 0.13 : 0.07)
      layer.material.opacity = active ? 0.98 : 0.72 + Math.sin(elapsed + layer.userData.phase) * 0.06
    })
    axes.forEach((axis) => {
      axis.rotation.z = elapsed * (active ? 0.76 : 0.34) + axis.userData.phase
      axis.material.opacity = active ? 0.62 : 0.3 + Math.sin(elapsed + axis.userData.phase) * 0.07
    })
  }
  return group
}

function createVersionRack(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`
  const cards = []
  for (let i = 0; i < 8; i += 1) {
    const card = createPlaneTextureMesh(createVersionCardTexture(i), 0.48, 0.66, { opacity: 0.86 })
    card.position.set(-1.08 + (i % 4) * 0.72, 0.26 - Math.floor(i / 4) * 0.82, 0.18)
    card.userData.phase = i * 0.28
    group.add(card)
    cards.push(card)
  }

  const links = createVersionLinks()
  links.position.set(0, -0.12, 0.12)
  group.add(links)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    cards.forEach((card) => {
      card.material.opacity = active ? 0.98 : 0.7 + Math.sin(elapsed + card.userData.phase) * 0.08
    })
    links.userData.update?.(elapsed, active)
  }
  return group
}

function createReviewGate(station, index) {
  const group = createBasePod(station, index)
  const targetId = `ai-${station.id}`
  const gate = new THREE.Group()
  const bars = [
    [-0.92, 0, 0.22, 0.08, 1.45, 0.08],
    [0.92, 0, 0.22, 0.08, 1.45, 0.08],
    [0, 0.72, 0.22, 1.92, 0.08, 0.08],
    [0, -0.72, 0.22, 1.92, 0.08, 0.08]
  ].map(([x, y, z, w, h, d], barIndex) => {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ color: barIndex % 2 ? PINK : BLUE, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending })
    )
    bar.position.set(x, y, z)
    bar.userData.phase = barIndex * 0.35
    gate.add(bar)
    return bar
  })
  group.add(gate)

  const checks = ['准', '权', '文', '安'].map((label, checkIndex) => {
    const check = createPlaneTextureMesh(createCheckTexture(label, checkIndex), 0.38, 0.38, {
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    })
    check.position.set(-0.66 + checkIndex * 0.44, 0.0, 0.3)
    check.userData.phase = checkIndex * 0.42
    group.add(check)
    return check
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    updateBasePod(group, targetId, activeTarget, elapsed)
    bars.forEach((bar) => {
      bar.material.opacity = active ? 0.72 : 0.34 + Math.sin(elapsed * 1.3 + bar.userData.phase) * 0.08
    })
    checks.forEach((check) => {
      check.position.y = Math.sin(elapsed * 0.9 + check.userData.phase) * 0.06
      check.material.opacity = active ? 1 : 0.72 + Math.sin(elapsed + check.userData.phase) * 0.08
    })
  }
  return group
}

function createDynamicBone(start, end, color) {
  const bone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false })
  )
  bone.userData.update = () => {
    const direction = end.position.clone().sub(start.position)
    const length = Math.max(direction.length(), 0.001)
    bone.scale.set(1, length, 1)
    bone.position.copy(start.position).addScaledVector(direction, 0.5)
    bone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  }
  bone.userData.update()
  return bone
}

function createVersionLinks() {
  const group = new THREE.Group()
  for (let i = 0; i < 7; i += 1) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.012, 0.024),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? PINK : BLUE,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    line.position.set(-0.74 + (i % 4) * 0.5, 0.2 - Math.floor(i / 4) * 0.82, 0.02)
    line.rotation.z = i === 3 ? -0.92 : 0
    line.userData.phase = i * 0.25
    group.add(line)
  }
  group.userData.update = (elapsed, active) => {
    group.children.forEach((line) => {
      line.material.opacity = (active ? 0.3 : 0.1) + Math.sin(elapsed * 1.5 + line.userData.phase) * 0.05
    })
  }
  return group
}

function createLabLoop() {
  const group = new THREE.Group()
  const rings = [3.55, 4.92, 6.4].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.028, 192),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? PINK : BLUE,
        transparent: true,
        opacity: 0.1 - index * 0.02,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = FLOOR_Y + 0.095 + index * 0.014
    ring.userData.phase = index * 0.6
    group.add(ring)
    return ring
  })

  const guidePoints = aiLabStations.map(getStationGuidePoint)
  guidePoints.forEach((point, index) => {
    const nextPoint = guidePoints[(index + 1) % guidePoints.length]
    const path = createRouteSegment(point, nextPoint, index % 2 ? PINK : CYAN, {
      opacity: 0.072,
      width: 0.095,
      yOffset: 0.135
    })
    path.userData.role = 'guide-path'
    path.userData.phase = index * 0.44
    group.add(path)
  })

  aiLabStations.forEach((station, index) => {
    const guidePoint = getStationGuidePoint(station)
    const line = createRouteSegment([0, 0], guidePoint, index % 2 ? PINK : BLUE, {
      opacity: 0.035,
      width: 0.052,
      yOffset: 0.105
    })
    group.add(line)
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.51, 72),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? PINK : BLUE,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.set(guidePoint[0], FLOOR_Y + 0.11, guidePoint[1])
    marker.userData.stationId = `ai-${station.id}`
    group.add(marker)
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * 0.04 * (index % 2 ? -1 : 1)
      ring.material.opacity = 0.055 + Math.sin(elapsed * 0.9 + ring.userData.phase) * 0.018 + (activeTarget ? 0.015 : 0)
    })
    group.children.forEach((child) => {
      if (child.userData.role === 'guide-path') {
        child.material.opacity = 0.055 + Math.sin(elapsed * 0.72 + child.userData.phase) * 0.016
        return
      }
      if (!child.userData.stationId) return
      const active = activeTarget?.id === child.userData.stationId
      child.rotation.z = elapsed * (active ? 0.82 : 0.27)
      child.material.opacity = active ? 0.52 : 0.18 + Math.sin(elapsed * 1.1) * 0.04
    })
  }
  return group
}

function getStationGuidePoint(station) {
  return station.guidePoint || [station.guide[0], station.guide[2]]
}

function createRouteSegment(start, end, color, {
  opacity = 0.055,
  width = 0.07,
  yOffset = 0.09
} = {}) {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.hypot(dx, dz)
  const segment = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.012, width),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  segment.position.set((start[0] + end[0]) / 2, FLOOR_Y + yOffset, (start[1] + end[1]) / 2)
  segment.rotation.y = -Math.atan2(dz, dx)
  return segment
}

function createOverheadDataRings() {
  const group = new THREE.Group()
  for (let i = 0; i < 6; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.2 + i * 0.58, 0.01, 8, 160),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? PINK : BLUE,
        transparent: true,
        opacity: 0.075,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    ring.position.set(0, 4.65 + i * 0.11, 0.15)
    ring.rotation.x = Math.PI / 2 + i * 0.02
    ring.userData.phase = i * 0.42
    group.add(ring)
  }
  group.userData.update = (elapsed) => {
    group.children.forEach((ring, index) => {
      ring.rotation.z = elapsed * 0.08 * (index % 2 ? -1 : 1)
      ring.material.opacity = 0.05 + Math.sin(elapsed * 0.9 + ring.userData.phase) * 0.018
    })
  }
  return group
}

function createParticleField() {
  const group = new THREE.Group()
  const count = 860
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    const seedX = seededUnit(i, 17.13)
    const seedY = seededUnit(i, 47.91)
    const seedZ = seededUnit(i, 83.27)
    positions[i * 3] = (seedX - 0.5) * 19.5
    positions[i * 3 + 1] = seedY * 6.0 - 1.08
    positions[i * 3 + 2] = seedZ * 23.2 - 10.3
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: BLUE,
      size: 0.017,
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

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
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
  ctx.fillStyle = 'rgba(3,8,17,0.86)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(BLUE)
  ctx.globalAlpha = 0.48
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(PINK)
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('GENERATIVE CO-CREATION LAB', 70, 78)
  ctx.fillStyle = colorCss(BLUE)
  ctx.font = '900 80px "Microsoft YaHei", sans-serif'
  ctx.fillText('AI 创新实验舱', 70, 176)
  ctx.fillStyle = 'rgba(232,246,255,0.76)'
  ctx.font = '30px "Microsoft YaHei", sans-serif'
  wrapText(ctx, '提示词、图像、动作、绑定、版本和审核构成可漫游的数字共创闭环。', 70, 242, 1080, 40, 2)
  return toTexture(canvas)
}

function createSmallPanelTexture(title, kicker, body, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(3,8,17,0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(PINK)
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(kicker, 48, 68)
  ctx.fillStyle = colorCss(color)
  ctx.font = '800 46px "Microsoft YaHei", sans-serif'
  ctx.fillText(title, 48, 132)
  ctx.fillStyle = 'rgba(232,246,255,0.76)'
  ctx.font = '27px "Microsoft YaHei", sans-serif'
  wrapText(ctx, body, 48, 190, 790, 38, 3)
  return toTexture(canvas)
}

function createStationHeaderTexture(station, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(4,10,20,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(PINK)
  ctx.font = '700 26px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`${station.index} / ${station.kicker}`, 44, 70)
  ctx.fillStyle = colorCss(color)
  ctx.font = '900 52px "Microsoft YaHei", sans-serif'
  ctx.fillText(station.title, 44, 144)
  ctx.fillStyle = 'rgba(232,246,255,0.72)'
  ctx.font = '25px "Microsoft YaHei", sans-serif'
  wrapText(ctx, station.body, 44, 198, 790, 34, 2)
  return toTexture(canvas)
}

function createPromptScreenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 920
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(4,12,24,0.94)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(BLUE)
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.fillStyle = colorCss(PINK)
  ctx.font = '700 25px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('PROMPT STACK', 48, 72)
  const lines = ['地域: 秦晋影系', '角色: 武将 / 旦角', '材质: 牛皮透光', '动作: 转身 / 亮相']
  ctx.font = '31px "Microsoft YaHei", sans-serif'
  lines.forEach((line, index) => {
    ctx.fillStyle = index % 2 ? 'rgba(140,201,255,0.88)' : 'rgba(232,246,255,0.78)'
    ctx.fillText(`> ${line}`, 62, 134 + index * 48)
  })
  return toTexture(canvas)
}

function createGeneratedImageTexture(index) {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 460
  const ctx = canvas.getContext('2d')
  const accent = index % 2 ? PINK : BLUE
  ctx.fillStyle = 'rgba(4,10,20,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(accent)
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(accent)
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`VAR ${String(index + 1).padStart(2, '0')}`, 42, 58)
  ctx.save()
  ctx.translate(180, 232)
  ctx.strokeStyle = colorCss(index % 2 ? BLUE : PINK)
  ctx.lineWidth = 7
  ctx.globalAlpha = 0.75
  ctx.beginPath()
  ctx.ellipse(0, -44, 42, 58, Math.sin(index) * 0.12, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-38, 30)
  ctx.bezierCurveTo(-72, 88, -58, 152, -88, 194)
  ctx.lineTo(88, 194)
  ctx.bezierCurveTo(58, 152, 72, 88, 38, 30)
  ctx.stroke()
  ctx.globalAlpha = 0.24
  ctx.fillStyle = colorCss(accent)
  ctx.fillRect(-98, -120, 196, 250)
  ctx.restore()
  return toTexture(canvas)
}

function createLayerTexture(label, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 260
  canvas.height = 420
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = index % 2 ? 'rgba(28,11,24,0.76)' : 'rgba(4,17,30,0.76)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.font = '900 86px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, canvas.width / 2, canvas.height / 2)
  return toTexture(canvas)
}

function createVersionCardTexture(index) {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 430
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(4,10,20,0.88)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 5
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(index % 2 ? BLUE : PINK)
  ctx.font = '700 25px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`V${index + 1}.0`, 36, 62)
  ctx.fillStyle = 'rgba(232,246,255,0.13)'
  ctx.fillRect(42, 100, 236, 178)
  ctx.fillStyle = 'rgba(232,246,255,0.72)'
  ctx.font = '28px "Microsoft YaHei", sans-serif'
  ctx.fillText(index < 3 ? '草图' : index < 6 ? '修订' : '发布', 104, 340)
  return toTexture(canvas)
}

function createCheckTexture(label, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 240
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(4,10,20,0.78)'
  ctx.beginPath()
  ctx.arc(120, 120, 94, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.fillStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.font = '900 84px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 120, 122)
  return toTexture(canvas)
}

function createChipTexture(label, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(4,10,20,0.78)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.globalAlpha = 0.62
  ctx.lineWidth = 5
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(index % 2 ? PINK : BLUE)
  ctx.font = '900 62px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, canvas.width / 2, canvas.height / 2)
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
  ctx.globalAlpha = 0.72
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
  ctx.fillStyle = type === 'floor' ? '#111927' : '#172538'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (let i = 0; i < 900; i += 1) {
    const grain = seededUnit(i, type === 'floor' ? 9.17 : 10.43)
    const x = seededUnit(i, type === 'floor' ? 29.71 : 31.37) * 512
    const y = seededUnit(i, type === 'floor' ? 47.19 : 51.83) * 512
    const width = seededUnit(i, 67.27) * 5 + 1
    const height = seededUnit(i, 89.09) * 3 + 1
    ctx.fillStyle = grain > 0.5 ? 'rgba(160,220,255,0.055)' : 'rgba(0,0,0,0.08)'
    ctx.fillRect(x, y, width, height)
  }

  if (type === 'floor') {
    drawLabFloorGrid(ctx)
  } else {
    drawLabWallScanlines(ctx)
  }

  ctx.strokeStyle = type === 'floor' ? 'rgba(140,201,255,0.12)' : 'rgba(255,124,177,0.12)'
  for (let i = 0; i < 32; i += 1) {
    const y = i * 17 + seededUnit(i, type === 'floor' ? 111.23 : 117.59) * 12
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(140, y + 18, 330, y - 16, 512, y + 8)
    ctx.stroke()
  }

  const texture = toTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'floor' ? 3 : 2, type === 'floor' ? 4 : 1.4)
  return texture
}

function drawLabFloorGrid(ctx) {
  ctx.save()
  ctx.lineWidth = 1
  for (let x = 0; x <= 512; x += 32) {
    ctx.strokeStyle = x % 128 === 0 ? 'rgba(101,243,255,0.12)' : 'rgba(140,201,255,0.045)'
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, 512)
    ctx.stroke()
  }
  for (let y = 0; y <= 512; y += 32) {
    ctx.strokeStyle = y % 128 === 0 ? 'rgba(255,124,177,0.095)' : 'rgba(140,201,255,0.04)'
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(512, y + 0.5)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(101,243,255,0.16)'
  ctx.lineWidth = 2
  ;[
    [38, 88, 124, 88],
    [318, 72, 442, 72],
    [94, 318, 196, 318],
    [286, 420, 460, 420]
  ].forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(101,243,255,0.24)'
    ctx.fillRect(x1 - 2, y1 - 2, 4, 4)
    ctx.fillRect(x2 - 2, y2 - 2, 4, 4)
  })

  ctx.restore()
}

function drawLabWallScanlines(ctx) {
  ctx.save()
  for (let x = 24; x < 512; x += 56) {
    const height = 150 + ((x * 7) % 180)
    const y = 44 + ((x * 11) % 90)
    ctx.fillStyle = 'rgba(101,243,255,0.045)'
    ctx.fillRect(x, y, 2, height)
    ctx.fillStyle = 'rgba(255,124,177,0.055)'
    ctx.fillRect(x + 9, y + 22, 1, Math.max(54, height - 48))
  }
  ctx.strokeStyle = 'rgba(140,201,255,0.08)'
  ctx.lineWidth = 1
  for (let y = 42; y < 512; y += 74) {
    ctx.beginPath()
    ctx.moveTo(18, y + 0.5)
    ctx.lineTo(146, y + 0.5)
    ctx.moveTo(312, y + 24.5)
    ctx.lineTo(494, y + 24.5)
    ctx.stroke()
  }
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
