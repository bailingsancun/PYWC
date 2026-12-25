import * as THREE from 'three'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'

const GOLD = 0xf4c76f
const CYAN = 0x93efe5
const RED = 0xd84a35
const FLOOR_Y = -1.34

const originProfile = getHallPlayerProfile({
  baseProfile: 'wallGallery',
  fov: 66,
  far: 125,
  eyeHeight: 1.62,
  bodyRadius: 0.36,
  walkSpeed: 2.1,
  interactionRadius: 2.35,
  spawn: {
    position: [0, 1.62, 13.2],
    yaw: 0,
    pitch: -0.045
  }
})

export const originStations = [
  {
    id: 'lamp-source',
    index: '01',
    year: '民间灯影',
    title: '灯与幕',
    kicker: 'LAMP / SCREEN',
    position: [-4.8, 8.8],
    target: [-7.4, 2.1, 8.8],
    guide: [-3.9, 1.62, 9.1],
    body: '皮影最小的舞台由一盏灯、一张幕、一组影人和一段口传故事组成。光源把平面影件转化为可观看的戏剧空间。',
    detail: '这里用光锥、幕面和影人轮廓表现皮影的基本生成条件：光在后，幕在前，艺人在暗处完成操纵。'
  },
  {
    id: 'market-stage',
    index: '02',
    year: '宋元市井',
    title: '瓦舍勾栏',
    kicker: 'MARKET THEATER',
    position: [4.8, 5.0],
    target: [7.4, 2.1, 5.0],
    guide: [3.9, 1.62, 5.3],
    body: '城市娱乐空间让影戏获得稳定观众，唱词、故事、行当和演出节奏开始沉淀为可反复表演的结构。',
    detail: '节点装置以市井看棚和票牌为意象，强调影戏从家庭和乡土夜场走向公共表演空间。'
  },
  {
    id: 'ritual-story',
    index: '03',
    year: '礼俗叙事',
    title: '节令与故事',
    kicker: 'RITUAL STORY',
    position: [-4.8, 1.2],
    target: [-7.4, 2.1, 1.2],
    guide: [-3.9, 1.62, 1.5],
    body: '节庆、祈福、酬神和家族活动让影戏嵌入地方生活。影人既是戏中角色，也承载地方共同记忆。',
    detail: '这里的悬挂签牌对应不同礼俗场景，表达皮影在娱乐之外的社会功能。'
  },
  {
    id: 'qing-troupe',
    index: '04',
    year: '明清班社',
    title: '戏台与班社',
    kicker: 'TROUPE',
    position: [4.8, -2.6],
    target: [7.4, 2.1, -2.6],
    guide: [3.9, 1.62, -2.3],
    body: '班社、箱具、乐器和固定剧目让影戏形成完整演出系统。操纵、唱腔、伴奏和雕刻分工更清晰。',
    detail: '侧墙箱柜与戏台框架表现班社流动演出的物质基础。'
  },
  {
    id: 'regional-schools',
    index: '05',
    year: '地域流派',
    title: '唱腔分流',
    kicker: 'SCHOOLS',
    position: [-4.8, -6.4],
    target: [-7.4, 2.1, -6.4],
    guide: [-3.9, 1.62, -6.1],
    body: '不同地区在皮料、雕镂、色彩、唱腔和剧目上形成差异，逐渐沉淀为今天的地域流派谱系。',
    detail: '多条光线从时间轴分出，指向地域厅，提示这个展厅与流派展厅之间的叙事关系。'
  },
  {
    id: 'digital-archive',
    index: '06',
    year: '数字保存',
    title: '采集与再现',
    kicker: 'DIGITAL ARCHIVE',
    position: [4.8, -10.2],
    target: [7.4, 2.1, -10.2],
    guide: [3.9, 1.62, -9.9],
    body: '当代数字化把影件、剧目、艺人经验和演出现场转译为可检索、可展示、可再创作的资料系统。',
    detail: '节点以扫描光栅和数据卡表示数字采集，后续可接入真实图像、音频和口述资料。'
  }
]

export function createOriginHallWorld(container, {
  onActiveChange,
  onInteract,
  onFirstFrame
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050403)
  scene.fog = new THREE.FogExp2(0x070504, 0.023)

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

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -6.15,
      maxX: 6.15,
      minZ: -14.35,
      maxZ: 14.1
    },
    obstacles: [
      { x: 0, z: -12.25, radius: 1.25 },
      { x: 0, z: 11.15, radius: 0.78 }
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
    profile: originProfile,
    spawnPose: originProfile.spawn,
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

  const shell = createTimelineShell()
  const timeline = createTimelineFloor()
  const lampGate = createLampGate()
  const stage = createTerminalStage(registerTarget)
  const stations = createStationSequence(registerTarget)
  const overhead = createOverheadThreads()
  const dust = createDustField()
  world.add(shell, timeline, lampGate, stations, stage, overhead, dust)

  const ambient = new THREE.HemisphereLight(0xf8ead2, 0x120806, 0.82)
  const entryLight = new THREE.PointLight(GOLD, 18, 24, 1.4)
  entryLight.position.set(0, 3.2, 10.8)
  const stageLight = new THREE.SpotLight(GOLD, 34, 34, Math.PI * 0.18, 0.76, 1.1)
  stageLight.position.set(0, 4.6, -8.8)
  stageLight.target.position.set(0, 1.55, -13.2)
  const cyanThreadLight = new THREE.PointLight(CYAN, 9, 26, 1.7)
  cyanThreadLight.position.set(-4.2, 2.8, -2.2)
  const redSideLight = new THREE.PointLight(RED, 5.4, 22, 1.8)
  redSideLight.position.set(4.6, 2.6, -6.4)
  scene.add(ambient, entryLight, stageLight, stageLight.target, cyanThreadLight, redSideLight)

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

function createTimelineShell() {
  const group = new THREE.Group()
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('wall'),
    color: 0xb8a783,
    roughness: 0.88,
    metalness: 0.03
  })
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: createSurfaceTexture('floor'),
    color: 0x4d2a17,
    roughness: 0.74,
    metalness: 0.08
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 31.2), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = FLOOR_Y
  group.add(floor)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(31.2, 7.4), wallMaterial)
  leftWall.position.set(-7.65, 2.15, -0.1)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(31.2, 7.4), wallMaterial.clone())
  rightWall.position.set(7.65, 2.15, -0.1)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 7.4), wallMaterial.clone())
  backWall.position.set(0, 2.15, -14.85)
  group.add(backWall)

  const entryWall = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 7.4), wallMaterial.clone())
  entryWall.position.set(0, 2.15, 14.85)
  entryWall.rotation.y = Math.PI
  group.add(entryWall)

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(15.2, 31.2),
    new THREE.MeshStandardMaterial({ color: 0x24160f, roughness: 0.82, metalness: 0.02 })
  )
  ceiling.position.set(0, 5.82, -0.1)
  ceiling.rotation.x = Math.PI / 2
  group.add(ceiling)

  for (let i = 0; i < 10; i += 1) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(15.4, 0.14, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x1e120b, roughness: 0.76 })
    )
    beam.position.set(0, 5.5, -13.2 + i * 3.0)
    group.add(beam)
  }

  const title = createPlaneTextureMesh(createTitleTexture(), 5.8, 1.18, { opacity: 0.92 })
  title.position.set(0, 2.75, 14.66)
  title.rotation.y = Math.PI
  group.add(title)

  return group
}

function createTimelineFloor() {
  const group = new THREE.Group()
  const points = [
    [0, 12.6],
    [-2.8, 8.8],
    [2.8, 5.0],
    [-2.8, 1.2],
    [2.8, -2.6],
    [-2.8, -6.4],
    [2.8, -10.2],
    [0, -12.2]
  ]
  const segments = []

  for (let i = 0; i < points.length - 1; i += 1) {
    const segment = createRouteSegment(points[i], points[i + 1], i % 2 ? CYAN : GOLD)
    group.add(segment)
    segments.push(segment)
  }

  originStations.forEach((station, index) => {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.53, 72),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.set(station.position[0], FLOOR_Y + 0.11, station.position[1])
    marker.userData.stationId = station.id
    group.add(marker)
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    segments.forEach((segment, index) => {
      const wave = 0.5 + Math.sin(elapsed * 1.25 - index * 0.36) * 0.5
      segment.material.opacity = 0.06 + wave * 0.045 + (activeTarget ? 0.014 : 0)
      segment.scale.z = 0.78 + wave * 0.22
    })
    group.children.forEach((child) => {
      if (child.userData.stationId) {
        const active = activeTarget?.station?.id === child.userData.stationId
        child.rotation.z = elapsed * (active ? 0.78 : 0.26)
        child.material.opacity = active ? 0.46 : 0.18 + Math.sin(elapsed * 1.2) * 0.04
      }
    })
  }

  return group
}

function createLampGate() {
  const group = new THREE.Group()
  group.position.set(0, 0, 11.25)

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 32, 16),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.92
    })
  )
  lamp.position.set(0, 1.55, 0)
  group.add(lamp)

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(2.35, 4.8, 72, 1, true),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  beam.rotation.x = -Math.PI / 2
  beam.position.set(0, 1.5, -2.18)
  group.add(beam)

  const screen = createPlaneTextureMesh(
    createSmallPanelTexture('入口：灯影生成', 'ENTRY CALIBRATION', '站在时间线起点，先看见光怎样把影人变成戏。', CYAN),
    3.25,
    0.72,
    { opacity: 0.78 }
  )
  screen.position.set(0, 2.4, -1.7)
  group.add(screen)

  group.userData.update = (elapsed, camera) => {
    lamp.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.08)
    beam.material.opacity = 0.075 + Math.sin(elapsed * 1.4) * 0.018
    screen.lookAt(camera.position.x, screen.position.y, camera.position.z)
  }

  return group
}

function createStationSequence(registerTarget) {
  const group = new THREE.Group()
  originStations.forEach((station, index) => {
    const node = createTimelineStation(station, index)
    group.add(node)
    registerTarget({
      id: `origin-${station.id}`,
      interactionType: 'origin-station',
      title: station.title,
      prompt: `E 查看${station.title}`,
      position: station.position,
      interactionRadius: 2.25,
      station,
      detail: {
        kicker: station.kicker,
        title: `${station.year} / ${station.title}`,
        body: `${station.body}\n\n${station.detail}`,
        meta: [
          { label: '序号', value: station.index },
          { label: '历史线索', value: station.year }
        ]
      }
    })
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    group.children.forEach((child) => child.userData.update?.(elapsed, camera, activeTarget))
  }
  return group
}

function createTimelineStation(station, index) {
  const group = new THREE.Group()
  const left = station.position[0] < 0
  const wallX = left ? -7.48 : 7.48
  const color = index % 2 ? CYAN : GOLD
  const targetId = `origin-${station.id}`
  group.position.set(wallX, 2.2, station.position[1])
  group.rotation.y = left ? Math.PI / 2 : -Math.PI / 2

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(3.28, 2.78, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x11100e,
      roughness: 0.66,
      metalness: 0.14,
      emissive: color,
      emissiveIntensity: 0.025
    })
  )
  back.position.z = -0.07
  group.add(back)

  const panel = createPlaneTextureMesh(createStationTexture(station, color), 3.0, 2.46, { opacity: 0.94 })
  panel.position.z = 0.035
  group.add(panel)

  const relief = createShadowRelief(index, color)
  relief.position.set(0.95, -0.02, 0.09)
  group.add(relief)

  const frame = createPlaneTextureMesh(createFrameTexture(color), 3.45, 2.95, {
    opacity: 0.13,
    blending: THREE.AdditiveBlending
  })
  frame.position.z = 0.1
  group.add(frame)

  const thread = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, Math.abs(wallX) - Math.abs(station.position[0]), 10),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending
    })
  )
  thread.rotation.z = Math.PI / 2
  thread.position.set(left ? 1.3 : -1.3, -3.45, 0)
  group.add(thread)

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.id === targetId
    back.material.emissiveIntensity = active ? 0.13 : 0.025
    frame.material.opacity = active ? 0.42 + Math.sin(elapsed * 2.4) * 0.06 : 0.13
    relief.userData.update?.(elapsed, active)
    thread.material.opacity = active ? 0.42 : 0.16 + Math.sin(elapsed + index) * 0.035
  }

  return group
}

function createTerminalStage(registerTarget) {
  const group = new THREE.Group()
  group.position.set(0, 0, -12.35)

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 2.05, 0.42, 96),
    new THREE.MeshStandardMaterial({
      color: 0x120d09,
      roughness: 0.52,
      metalness: 0.25,
      emissive: GOLD,
      emissiveIntensity: 0.08
    })
  )
  platform.position.y = -1.07
  group.add(platform)

  const screen = createPlaneTextureMesh(createStageTexture(), 4.8, 2.15, { opacity: 0.92 })
  screen.position.set(0, 1.75, -0.42)
  group.add(screen)

  const columns = [-2.7, 2.7].map((x) => {
    const column = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 3.05, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x22140c, roughness: 0.64, metalness: 0.1, emissive: RED, emissiveIntensity: 0.035 })
    )
    column.position.set(x, 1.2, -0.5)
    group.add(column)
    return column
  })

  const puppet = createShadowRelief(6, GOLD)
  puppet.position.set(0, 1.5, -0.22)
  puppet.scale.setScalar(1.25)
  group.add(puppet)

  const rings = [1.55, 2.15, 2.85].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.028, 128),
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
    ring.position.y = -0.78 + index * 0.018
    group.add(ring)
    return ring
  })

  registerTarget({
    id: 'origin-stage-core',
    interactionType: 'origin-core',
    title: '源流戏台',
    prompt: 'E 查看源流戏台',
    position: [0, -12.0],
    interactionRadius: 2.75,
    detail: {
      kicker: 'STAGE SUMMARY',
      title: '源流戏台',
      body: '时间线最终汇入戏台：灯、幕、影人、唱腔、箱具和观众在这里重新合成为一次完整演出。后续素材优化时，这里适合接入真实戏台照片、老影卷纹理和表演视频片段。',
      meta: [
        { label: '空间功能', value: '历史线索汇总与终点装置' },
        { label: '后续材质', value: '木构戏台、半透明幕布、旧箱具、纸本档案' }
      ]
    }
  })

  group.userData.update = (elapsed, camera, activeTarget) => {
    const active = activeTarget?.interactionType === 'origin-core'
    platform.material.emissiveIntensity = active ? 0.16 : 0.08
    puppet.userData.update?.(elapsed, active)
    columns.forEach((column, index) => {
      column.material.emissiveIntensity = active ? 0.09 : 0.035 + Math.sin(elapsed + index) * 0.01
    })
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.18 : 0.14)
      ring.material.opacity = (0.12 - index * 0.02) + (active ? 0.08 : 0) + Math.sin(elapsed * 1.3 + index) * 0.018
    })
  }

  return group
}

function createShadowRelief(index, color) {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({
    map: createPuppetTexture(index, color),
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.42), material)
  group.add(mesh)

  group.userData.update = (elapsed, active) => {
    material.opacity = active ? 0.98 : 0.66 + Math.sin(elapsed * 0.9 + index) * 0.08
    group.rotation.y = Math.sin(elapsed * 0.52 + index) * 0.08
    group.position.y += Math.sin(elapsed * 0.8 + index) * 0.0007
  }
  return group
}

function createOverheadThreads() {
  const group = new THREE.Group()
  for (let i = 0; i < 8; i += 1) {
    const z = 10.2 - i * 2.8
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(9.4, 0.018, 0.035),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    line.position.set(0, 4.55 + Math.sin(i) * 0.24, z)
    line.rotation.z = Math.sin(i) * 0.08
    line.userData.phase = i * 0.5
    group.add(line)
  }
  group.userData.update = (elapsed) => {
    group.children.forEach((line) => {
      line.material.opacity = 0.06 + Math.sin(elapsed * 1.1 + line.userData.phase) * 0.025
      line.scale.x = 0.86 + Math.sin(elapsed * 0.7 + line.userData.phase) * 0.08
    })
  }
  return group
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
  segment.position.set((start[0] + end[0]) / 2, FLOOR_Y + 0.095, (start[1] + end[1]) / 2)
  segment.rotation.y = -Math.atan2(dz, dx)
  return segment
}

function createDustField() {
  const group = new THREE.Group()
  const count = 820
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (seededUnit(i, 19.17) - 0.5) * 14.2
    positions[i * 3 + 1] = seededUnit(i, 53.41) * 5.8 - 1.05
    positions[i * 3 + 2] = seededUnit(i, 91.73) * 28.2 - 13.7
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
    points.rotation.y = elapsed * 0.006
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
  ctx.fillStyle = 'rgba(7,6,5,0.82)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(GOLD)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(CYAN)
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('ORIGIN TIMELINE', 70, 78)
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '900 82px "Microsoft YaHei", sans-serif'
  ctx.fillText('光影源流长廊', 70, 178)
  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '30px "Microsoft YaHei", sans-serif'
  wrapText(ctx, '沿时间线穿过灯影、戏台、礼俗、班社、流派和数字保存节点。', 70, 242, 1080, 40, 2)
  return toTexture(canvas)
}

function createStationTexture(station, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(8,7,5,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.46
  ctx.lineWidth = 5
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
  ctx.globalAlpha = 1
  drawTimelineGraphic(ctx, station, color)
  ctx.fillStyle = colorCss(CYAN)
  ctx.font = '700 26px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`${station.index} / ${station.kicker}`, 58, 72)
  ctx.fillStyle = colorCss(color)
  ctx.font = '900 56px "Microsoft YaHei", sans-serif'
  ctx.fillText(station.title, 58, 150)
  ctx.fillStyle = 'rgba(246,238,224,0.62)'
  ctx.font = '700 28px "Microsoft YaHei", sans-serif'
  ctx.fillText(station.year, 58, 202)
  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '29px "Microsoft YaHei", sans-serif'
  wrapText(ctx, station.body, 58, 492, 770, 42, 4)
  return toTexture(canvas)
}

function drawTimelineGraphic(ctx, station, color) {
  const seed = Number(station.index) || 1
  ctx.save()
  ctx.translate(448, 326)
  ctx.strokeStyle = colorCss(color)
  ctx.fillStyle = colorCss(CYAN)
  ctx.lineWidth = 7
  ctx.globalAlpha = 0.45
  ctx.beginPath()
  ctx.moveTo(-230, 48)
  ctx.bezierCurveTo(-118, -94 + seed * 8, 112, -118 + seed * 6, 230, 52)
  ctx.stroke()
  for (let i = 0; i < 5; i += 1) {
    const x = -188 + i * 94
    const y = Math.sin(seed + i) * 34
    ctx.globalAlpha = 0.18 + i * 0.055
    ctx.beginPath()
    ctx.arc(x, y, 23 + i * 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 0.5
    ctx.fillRect(x - 4, y + 24, 8, 96 - i * 7)
  }
  ctx.globalAlpha = 0.32
  ctx.fillStyle = colorCss(GOLD)
  ctx.beginPath()
  ctx.ellipse(0, 92, 165, 38, -0.04, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.globalAlpha = 1
}

function createPuppetTexture(index, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(4,3,2,0.74)'
  ctx.strokeStyle = colorCss(color)
  ctx.lineWidth = 6
  ctx.save()
  ctx.translate(192, 70)
  ctx.beginPath()
  ctx.ellipse(0, 72, 52 + index, 70, Math.sin(index) * 0.08, 0, Math.PI * 2)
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
  ctx.strokeStyle = colorCss(CYAN)
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath()
    ctx.ellipse(-42 + i * 21, 248 + Math.sin(index + i) * 28, 8, 17, 0.4, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  return toTexture(canvas)
}

function createStageTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(7,6,5,0.9)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(GOLD)
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 5
  ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52)
  ctx.globalAlpha = 0.18
  ctx.fillStyle = colorCss(GOLD)
  ctx.fillRect(98, 132, 828, 204)
  ctx.globalAlpha = 1
  ctx.fillStyle = colorCss(CYAN)
  ctx.font = '700 26px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('STAGE SUMMARY', 58, 78)
  ctx.fillStyle = colorCss(GOLD)
  ctx.font = '900 60px "Microsoft YaHei", sans-serif'
  ctx.fillText('源流汇入戏台', 58, 152)
  ctx.fillStyle = 'rgba(246,238,224,0.72)'
  ctx.font = '30px "Microsoft YaHei", sans-serif'
  wrapText(ctx, '灯、幕、影人、唱腔、箱具与观众在这里重新合成为一次完整演出。', 58, 382, 850, 40, 2)
  return toTexture(canvas)
}

function createSmallPanelTexture(title, kicker, body, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 896
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(7,6,5,0.76)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40)
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(151,239,229,0.78)'
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(kicker, 48, 68)
  ctx.fillStyle = colorCss(color)
  ctx.font = '800 46px "Microsoft YaHei", sans-serif'
  ctx.fillText(title, 48, 132)
  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '27px "Microsoft YaHei", sans-serif'
  wrapText(ctx, body, 48, 190, 790, 38, 3)
  return toTexture(canvas)
}

function createFrameTexture(color) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = colorCss(color)
  ctx.lineWidth = 8
  ctx.globalAlpha = 0.7
  const inset = 28
  ctx.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2)
  ctx.strokeStyle = colorCss(CYAN)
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
  ctx.fillStyle = type === 'floor' ? '#4b2917' : '#b8a786'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < 900; i += 1) {
    const grain = seededUnit(i, type === 'floor' ? 7.31 : 8.47)
    const x = seededUnit(i, type === 'floor' ? 23.91 : 27.45) * 512
    const y = seededUnit(i, type === 'floor' ? 41.23 : 43.67) * 512
    const width = seededUnit(i, 61.19) * 5 + 1
    const height = seededUnit(i, 79.37) * 3 + 1
    ctx.fillStyle = grain > 0.5 ? 'rgba(255,244,210,0.055)' : 'rgba(0,0,0,0.055)'
    ctx.fillRect(x, y, width, height)
  }
  ctx.strokeStyle = type === 'floor' ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.07)'
  for (let i = 0; i < 30; i += 1) {
    const y = i * 18 + seededUnit(i, type === 'floor' ? 103.11 : 109.87) * 12
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(150, y + 16, 330, y - 18, 512, y + 8)
    ctx.stroke()
  }
  if (type === 'floor') {
    drawTimelineFloorPatina(ctx)
  } else {
    drawTimelineWallPatina(ctx)
  }
  const texture = toTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'floor' ? 2 : 2.5, type === 'floor' ? 5 : 1.4)
  return texture
}

function drawTimelineFloorPatina(ctx) {
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(22,10,4,0.28)'
  for (let y = 36; y < 512; y += 52) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.bezierCurveTo(120, y + 4, 290, y - 6, 512, y + 0.5)
    ctx.stroke()
  }

  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(244,199,111,0.14)'
  for (let x = 68; x < 512; x += 92) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 24)
    ctx.bezierCurveTo(x - 8, 160, x + 9, 330, x + 0.5, 500)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(0,0,0,0.08)'
  ;[
    [86, 118, 124, 18],
    [250, 260, 162, 22],
    [132, 402, 104, 16]
  ].forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h)
  })

  ctx.strokeStyle = 'rgba(147,239,229,0.12)'
  ctx.lineWidth = 2
  ;[
    [60, 430, 154, 396],
    [278, 96, 398, 124],
    [310, 364, 452, 338]
  ].forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  })
  ctx.restore()
}

function drawTimelineWallPatina(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(74,42,22,0.16)'
  ctx.lineWidth = 2
  ;[
    [74, 64, 112, 176, 94, 288],
    [244, 36, 292, 144, 270, 244],
    [390, 170, 362, 284, 420, 420]
  ].forEach(([x1, y1, x2, y2, x3, y3]) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.bezierCurveTo(x2, y2, x2, y2 + 40, x3, y3)
    ctx.stroke()
  })

  ctx.fillStyle = 'rgba(244,199,111,0.07)'
  ;[
    [42, 82, 156, 58],
    [286, 116, 118, 44],
    [178, 320, 188, 52]
  ].forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h)
  })

  ctx.strokeStyle = 'rgba(216,74,53,0.12)'
  ctx.lineWidth = 1
  for (let y = 58; y < 512; y += 92) {
    ctx.beginPath()
    ctx.moveTo(24, y + 0.5)
    ctx.lineTo(150, y + 0.5)
    ctx.moveTo(330, y + 28.5)
    ctx.lineTo(488, y + 28.5)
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
