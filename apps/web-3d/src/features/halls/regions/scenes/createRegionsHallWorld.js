import * as THREE from 'three'
import { createHallSpawn } from '../../shared/hallCameraPresets'
import { createHallPlayerRig } from '../../shared/createHallPlayerRig'
import { getHallPlayerProfile } from '../../shared/hallPlayerProfiles'
import { resizeHallViewport } from '../../shared/resizeHallViewport'
import { createCollisionWorld } from '../../../../scenes/gallery/collision/createCollisionWorld'
import { createProjectionGlobe } from './projectionGlobe'

const projectionInteraction = {
  id: 'regions-map-projector',
  title: '中国地图投影',
  position: [0, 0, -1.35],
  interactionRadius: 3.45,
  interactionType: 'projection'
}

const cameraSpawn = createHallSpawn('projectionRoom', {
  position: [0, 1.42, 5.75]
})

const playerProfile = getHallPlayerProfile('projectionRoom')

export function createRegionsHallWorld(container, {
  onProjectionFocus,
  onInteract
} = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050403)
  scene.fog = new THREE.FogExp2(0x070504, 0.038)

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
  scene.add(world)
  const centralProjection = createCentralProjectionRig()
  world.add(createProjectionRoomShell())
  world.add(centralProjection.group)
  world.add(createProjectorRig())
  world.add(createDustField())

  const ambient = new THREE.HemisphereLight(0xf8ead2, 0x100806, 0.92)
  const warmKey = new THREE.PointLight(0xf4c76f, 18, 18, 1.4)
  warmKey.position.set(0, 3.5, 3.2)
  const projectorLight = new THREE.SpotLight(0xf7d596, 22, 16, Math.PI * 0.17, 0.78, 1.1)
  projectorLight.position.set(0, 1.65, 5.4)
  projectorLight.target.position.set(0, 1.9, -3.2)
  const cyanFill = new THREE.PointLight(0x6cece4, 4.5, 12, 2)
  cyanFill.position.set(-5.6, 1.6, -1.8)
  scene.add(ambient, warmKey, projectorLight, projectorLight.target, cyanFill)

  const clock = new THREE.Clock()
  const cameraWorldPosition = new THREE.Vector3()
  const globeWorldPosition = new THREE.Vector3()
  const globeWorldQuaternion = new THREE.Quaternion()
  const focusDirection = new THREE.Vector3()
  let frameId = 0
  let paused = false
  let projectionLocked = false
  let activeTarget = null

  const collisionWorld = createCollisionWorld({
    bounds: {
      minX: -6.65,
      maxX: 6.65,
      minZ: -4.42,
      maxZ: 5.92
    },
    obstacles: [
      { x: 0, z: projectionInteraction.position[2], radius: 1.64 },
      { x: 0, z: 4.85, radius: 0.94 }
    ]
  })

  const player = createHallPlayerRig({
    domElement: renderer.domElement,
    collisionWorld,
    profile: playerProfile,
    spawnPose: cameraSpawn,
    interactionTargets: [projectionInteraction],
    onInteract: (target) => {
      if (!target) return false
      onInteract?.(target)
      return true
    },
    onActiveChange: (target) => {
      activeTarget = target
      onProjectionFocus?.(target)
    }
  })
  const camera = player.camera

  function resize() {
    resizeHallViewport(renderer, camera, container)
  }

  function render() {
    const delta = Math.min(clock.getDelta(), 0.05)
    const elapsed = clock.getElapsedTime()
    if (!paused) {
      player.update(delta)
    }
    world.children.forEach((child) => child.userData.update?.(elapsed))
    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }

  function getProjectionFocusDirection() {
    camera.updateMatrixWorld(true)
    centralProjection.projection.group.updateMatrixWorld(true)
    camera.getWorldPosition(cameraWorldPosition)
    centralProjection.projection.group.getWorldPosition(globeWorldPosition)
    centralProjection.projection.group.getWorldQuaternion(globeWorldQuaternion)

    focusDirection
      .copy(cameraWorldPosition)
      .sub(globeWorldPosition)
      .normalize()
      .applyQuaternion(globeWorldQuaternion.invert())

    return focusDirection.clone()
  }

  function releasePointerLock() {
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock?.()
    }
  }

  resize()
  window.addEventListener('resize', resize)
  render()

  return {
    setPaused(value) {
      paused = Boolean(value)
      player.setPaused(paused)
      if (paused) releasePointerLock()
    },
    async focusChinaProjection() {
      if (projectionLocked) return false
      projectionLocked = true
      paused = true
      player.setPaused(true)
      player.setInteractionTargets([])
      activeTarget = null
      onProjectionFocus?.(null)
      releasePointerLock()
      try {
        await centralProjection.projection.focusChina(getProjectionFocusDirection())
        return true
      } finally {
        projectionLocked = false
      }
    },
    resetProjectionGlobe() {
      if (projectionLocked) return
      centralProjection.projection.reset()
      paused = false
      player.setInteractionTargets([projectionInteraction])
      player.setPaused(false)
    },
    destroy() {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      player.destroy()
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

function createProjectionRoomShell() {
  const group = new THREE.Group()
  const wallTexture = createRoomTexture('wall')
  const floorTexture = createRoomTexture('floor')
  const ceilingTexture = createRoomTexture('ceiling')

  const wallMaterial = new THREE.MeshStandardMaterial({
    map: wallTexture,
    color: 0xd8c7a4,
    roughness: 0.86,
    metalness: 0.02
  })
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: floorTexture,
    color: 0x5b321b,
    roughness: 0.72,
    metalness: 0.08
  })
  const ceilingMaterial = new THREE.MeshStandardMaterial({
    map: ceilingTexture,
    color: 0x3c2415,
    roughness: 0.78,
    metalness: 0.02
  })

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), floorMaterial)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.45
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(15, 8), wallMaterial)
  backWall.position.set(0, 2.1, -5.1)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), wallMaterial.clone())
  leftWall.position.set(-7.5, 2.1, 1)
  leftWall.rotation.y = Math.PI / 2
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), wallMaterial.clone())
  rightWall.position.set(7.5, 2.1, 1)
  rightWall.rotation.y = -Math.PI / 2
  group.add(rightWall)

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(15, 18), ceilingMaterial)
  ceiling.position.set(0, 5.95, 1)
  ceiling.rotation.x = Math.PI / 2
  group.add(ceiling)

  for (let i = 0; i < 6; i += 1) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.16, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x23140d, roughness: 0.76 })
    )
    beam.position.set(0, 5.78, -4.7 + i * 1.95)
    group.add(beam)
  }

  return group
}

function createCentralProjectionRig() {
  const group = new THREE.Group()
  group.position.set(0, 0.2, -1.35)
  const projection = createProjectionGlobe()

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.95, 0.24, 96),
    new THREE.MeshStandardMaterial({
      color: 0x120d09,
      roughness: 0.56,
      metalness: 0.22,
      emissive: 0x2d1b0c,
      emissiveIntensity: 0.18
    })
  )
  base.position.y = -0.98
  group.add(base)

  projection.group.position.set(0, 0.74, 0)
  projection.group.rotation.x = -0.08
  group.add(projection.group)

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(2.05, 128),
    new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  glow.position.y = -0.82
  glow.rotation.x = -Math.PI / 2
  group.add(glow)

  const rings = [1.1, 1.58, 2.02].map((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.012, 160),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? 0x93efe5 : 0xf4c76f,
        transparent: true,
        opacity: 0.2 - index * 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    ring.position.y = -0.76 + index * 0.018
    ring.rotation.x = -Math.PI / 2
    group.add(ring)
    return ring
  })

  group.userData.update = (elapsed) => {
    projection.group.position.y = 0.74 + Math.sin(elapsed * 0.72) * 0.035
    projection.update(elapsed)
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.16 : 0.12)
      ring.material.opacity = (0.2 - index * 0.04) + (projection.group.userData.focusAmount || 0) * 0.08
    })
  }

  return { group, projection }
}

function createProjectorRig() {
  const group = new THREE.Group()
  group.position.set(0, -0.85, 4.85)

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x1d1b18,
    roughness: 0.58,
    metalness: 0.46,
    emissive: 0x090806,
    emissiveIntensity: 0.12
  })
  const brassMaterial = new THREE.MeshStandardMaterial({
    color: 0x9f6f2e,
    roughness: 0.42,
    metalness: 0.58,
    emissive: 0x3d2508,
    emissiveIntensity: 0.14
  })

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.08, 0.38, 42), bodyMaterial)
  group.add(base)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.82, 1.15), bodyMaterial)
  body.position.y = 0.62
  group.add(body)

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.9, 42), brassMaterial)
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0.72, -0.95)
  group.add(lens)

  ;[-0.58, 0.58].forEach((x) => {
    const reel = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 12, 64), brassMaterial)
    reel.position.set(x, 1.32, 0.05)
    reel.rotation.y = Math.PI / 2
    group.add(reel)
  })

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(3.15, 6.9, 4, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf4c76f,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  beam.position.set(0, 1.28, -3.1)
  beam.rotation.x = -Math.PI / 2
  beam.scale.x = 1.3
  group.add(beam)

  group.userData.update = (elapsed) => {
    group.children.forEach((child) => {
      if (child.geometry?.type === 'TorusGeometry') child.rotation.z = elapsed * 0.22
    })
    beam.material.opacity = 0.065 + Math.sin(elapsed * 1.4) * 0.012
  }

  return group
}

function createDustField() {
  const group = new THREE.Group()
  const count = 560
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)

  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (seededUnit(i, 18.37) - 0.5) * 13
    positions[i * 3 + 1] = seededUnit(i, 54.91) * 5.8 - 1.2
    positions[i * 3 + 2] = seededUnit(i, 92.45) * 10 - 4.2
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xf4c76f,
      size: 0.018,
      transparent: true,
      opacity: 0.36,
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

function createRoomTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const base = type === 'floor' ? '#4b2917' : type === 'ceiling' ? '#2b1b12' : '#b9a987'
  const dark = type === 'floor' ? '#2a160d' : type === 'ceiling' ? '#180f0a' : '#7f715c'

  ctx.fillStyle = base
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (let i = 0; i < 900; i += 1) {
    const alpha = seededUnit(i, 12.73) * 0.08
    ctx.fillStyle = seededUnit(i, 87.22) > 0.5 ? `rgba(255,245,220,${alpha})` : `rgba(0,0,0,${alpha})`
    ctx.fillRect(
      seededUnit(i, 31.91) * 512,
      seededUnit(i, 59.47) * 512,
      seededUnit(i, 19.13) * 4 + 1,
      seededUnit(i, 72.64) * 2 + 1
    )
  }

  if (type === 'floor' || type === 'ceiling') {
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'
    ctx.lineWidth = 2
    for (let y = 54; y < 512; y += 64) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(512, y + Math.sin(y) * 8)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(255,226,170,0.08)'
    for (let i = 0; i < 42; i += 1) {
      const y = seededUnit(i, 41.17) * 512
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(160, y + 18, 300, y - 22, 512, y + 8)
      ctx.stroke()
    }

    drawProjectionFloorMarks(ctx, type)
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'
    for (let x = 0; x < 512; x += 9) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + Math.sin(x) * 4, 512)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(64,38,22,0.12)'
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath()
      ctx.ellipse(
        seededUnit(i, 16.41) * 512,
        seededUnit(i, 63.19) * 512,
        seededUnit(i, 37.83) * 60 + 20,
        seededUnit(i, 92.55) * 18 + 8,
        seededUnit(i, 27.29) * Math.PI,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }

    drawProjectionWallMarks(ctx)
  }

  ctx.fillStyle = dark
  ctx.globalAlpha = 0.12
  ctx.fillRect(0, 0, 512, 512)
  ctx.globalAlpha = 1

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(type === 'wall' ? 2 : 3, type === 'wall' ? 1.4 : 3)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function drawProjectionFloorMarks(ctx, type) {
  if (type === 'ceiling') {
    ctx.strokeStyle = 'rgba(147,239,229,0.08)'
    ctx.lineWidth = 2
    ;[112, 256, 400].forEach((x, index) => {
      ctx.beginPath()
      ctx.moveTo(x, 28)
      ctx.bezierCurveTo(x - 28, 160, x + 34, 330, x + Math.sin(index) * 12, 492)
      ctx.stroke()
    })
    return
  }

  ctx.save()
  ctx.translate(256, 256)
  ctx.strokeStyle = 'rgba(147,239,229,0.16)'
  ctx.lineWidth = 2
  ;[72, 126, 188].forEach((radius) => {
    ctx.beginPath()
    ctx.ellipse(0, 0, radius * 1.18, radius * 0.72, 0, 0, Math.PI * 2)
    ctx.stroke()
  })

  ctx.strokeStyle = 'rgba(244,199,111,0.13)'
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * 38, Math.sin(angle) * 24)
    ctx.lineTo(Math.cos(angle) * 232, Math.sin(angle) * 152)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(255,245,220,0.1)'
  ctx.lineWidth = 1
  for (let i = -3; i <= 3; i += 1) {
    ctx.beginPath()
    ctx.moveTo(-236, i * 38)
    ctx.bezierCurveTo(-90, i * 26, 90, i * 26, 236, i * 38)
    ctx.stroke()
  }
  ctx.restore()
}

function drawProjectionWallMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(147,239,229,0.12)'
  ctx.lineWidth = 2
  for (let y = 76; y < 456; y += 76) {
    ctx.beginPath()
    ctx.moveTo(36, y)
    ctx.bezierCurveTo(162, y - 18, 320, y + 22, 476, y - 6)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(244,199,111,0.14)'
  ctx.lineWidth = 3
  ctx.strokeRect(58, 66, 396, 302)
  ctx.lineWidth = 1
  ;[124, 190, 256, 322, 388].forEach((x) => {
    ctx.beginPath()
    ctx.moveTo(x, 66)
    ctx.lineTo(x + Math.sin(x) * 6, 368)
    ctx.stroke()
  })

  ctx.fillStyle = 'rgba(64,38,22,0.16)'
  ctx.fillRect(76, 388, 188, 28)
  ctx.fillStyle = 'rgba(244,199,111,0.16)'
  ctx.font = '700 18px sans-serif'
  ctx.fillText('REGION PROJECTION', 88, 409)
  ctx.restore()
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose()
    if (!child.material) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (value && typeof value.dispose === 'function') value.dispose()
      })
      material.dispose()
    })
  })
}
