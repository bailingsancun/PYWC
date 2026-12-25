import * as THREE from 'three'

const CYAN = 0x5deee6
const GOLD = 0xf4c76f

export function createWorld(container, { sections = [], onPickSection } = {}) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x020406)
  scene.fog = new THREE.FogExp2(0x061014, 0.035)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  container.appendChild(renderer.domElement)

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120)
  camera.position.set(0, 1.2, 12)

  const world = new THREE.Group()
  scene.add(world)

  const ambient = new THREE.HemisphereLight(0x87f2ee, 0x120806, 1.1)
  scene.add(ambient)

  const coreLight = new THREE.PointLight(CYAN, 28, 34, 1.4)
  coreLight.position.set(0, 2.8, 2)
  scene.add(coreLight)

  const shaft = createShaft()
  const particles = createParticles(900)
  const cards = createCardCylinder(sections)
  world.add(shaft, particles, cards)

  const clock = new THREE.Clock()
  const state = {
    progress: 0,
    targetProgress: 0,
    focusIndex: 0,
    intro: 0,
    targetIntro: 0
  }

  const pointer = new THREE.Vector2()
  const targetPointer = new THREE.Vector2()
  const raycaster = new THREE.Raycaster()
  const pickPointer = new THREE.Vector2()
  let frameId = 0

  function resize() {
    const { width, height } = container.getBoundingClientRect()
    renderer.setSize(width, height, false)
    camera.aspect = width / Math.max(height, 1)
    camera.updateProjectionMatrix()
  }

  function handlePointerMove(event) {
    const rect = renderer.domElement.getBoundingClientRect()
    targetPointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    targetPointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1)
  }

  function pickSection(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect()
    pickPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pickPointer.y = -(((clientY - rect.top) / rect.height) * 2 - 1)
    raycaster.setFromCamera(pickPointer, camera)
    const hits = raycaster.intersectObjects(cards.userData.pickTargets, false)
    const hit = hits[0]
    if (!hit) return null
    const section = sections[hit.object.userData.sectionIndex]
    onPickSection?.(section)
    return section
  }

  function render() {
    const elapsed = clock.getElapsedTime()
    pointer.lerp(targetPointer, 0.07)
    state.progress += (state.targetProgress - state.progress) * 0.07
    state.intro += (state.targetIntro - state.intro) * 0.045

    const cylinderPhase = smoothWindow(state.progress, 0.42, 0.55, 0.76, 0.9)
    const focus = getFocusFromProgress(state.progress, sections.length)
    state.focusIndex += (focus - state.focusIndex) * 0.09

    const focusY = -state.progress * 10.4
    animateShaft(shaft, elapsed, state.intro)
    animateCards(cards, {
      elapsed,
      focus: state.focusIndex,
      focusY,
      phase: cylinderPhase,
      pointer
    })
    animateParticles(particles, focusY)

    const anchor = cards.userData.focusAnchor || new THREE.Vector3()
    camera.position.x += (anchor.x * cylinderPhase * 0.18 + pointer.x * 0.42 - camera.position.x) * 0.052
    camera.position.y += (focusY + 1.2 + anchor.y * cylinderPhase * 0.05 + pointer.y * 0.2 - camera.position.y) * 0.052
    camera.position.z += (12.4 - state.intro * 0.8 - state.progress * 3.1 - cylinderPhase * 0.8 - camera.position.z) * 0.048
    camera.lookAt(anchor.x * cylinderPhase * 0.95, focusY + anchor.y * cylinderPhase * 0.08, -1.4)

    world.rotation.y = pointer.x * 0.02 - anchor.x * cylinderPhase * 0.03

    renderer.render(scene, camera)
    frameId = requestAnimationFrame(render)
  }

  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', handlePointerMove)
  render()

  return {
    setScrollProgress(value) {
      state.targetProgress = THREE.MathUtils.clamp(value, 0, 1)
    },
    setIntroProgress(value) {
      state.targetIntro = value ? 1 : 0
    },
    pickSection,
    destroy() {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', handlePointerMove)
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

function createShaft() {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({
    color: CYAN,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  })
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.34, 56, 48, 1, true), material)
  beam.position.y = -20
  beam.userData.role = 'beam'
  group.add(beam)

  for (let i = 0; i < 9; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4 + (i % 3) * 0.34, 0.01, 8, 96),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? GOLD : CYAN,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      })
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = 2.6 - i * 2.7
    ring.userData.spin = i % 2 ? -0.001 : 0.001
    group.add(ring)
  }
  return group
}

function animateShaft(group, elapsed, intro) {
  group.children.forEach((child, index) => {
    if (child.userData.role === 'beam') {
      child.material.opacity += (0.08 * intro - child.material.opacity) * 0.04
      return
    }
    child.rotation.z += child.userData.spin || 0
    child.material.opacity += (((0.08 + (index % 3) * 0.025) * intro + Math.sin(elapsed * 0.4 + index) * 0.01) - child.material.opacity) * 0.035
  })
}

function createCardCylinder(sections) {
  const group = new THREE.Group()
  group.userData.pickTargets = []
  sections.forEach((section, index) => {
    const texture = createCardTexture(section, index)
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.68),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    )
    card.userData.sectionIndex = index
    group.userData.pickTargets.push(card)
    group.add(card)
  })
  return group
}

function animateCards(group, { elapsed, focus, focusY, phase, pointer }) {
  let focusAnchor = group.userData.focusAnchor || new THREE.Vector3()
  let closestDistance = Number.POSITIVE_INFINITY
  const count = Math.max(group.children.length, 1)
  group.children.forEach((card, index) => {
    const distance = index - focus
    const absDistance = Math.abs(distance)
    const active = Math.max(0, 1 - absDistance / 1.35)
    const reveal = smoothstep(0.08 + index * 0.035, 0.32 + index * 0.035, phase)
    const angle = Math.PI * 0.34 + distance * 0.94 + phase * 0.18
    const radius = 3 + active * 0.26
    const targetX = THREE.MathUtils.lerp(0, Math.cos(angle) * radius + pointer.x * 0.06, reveal)
    const targetY = focusY + THREE.MathUtils.lerp(-0.5, distance * 0.54, reveal)
    const targetZ = THREE.MathUtils.lerp(-3.8 - index * 0.08, -1.55 + Math.sin(angle) * 2.05 + active * 0.4, reveal)

    if (absDistance < closestDistance) {
      closestDistance = absDistance
      focusAnchor = new THREE.Vector3(targetX, targetY, targetZ)
    }

    card.position.x += (targetX - card.position.x) * 0.08
    card.position.y += (targetY - card.position.y) * 0.08
    card.position.z += (targetZ - card.position.z) * 0.08
    card.rotation.y += (THREE.MathUtils.lerp(-angle + Math.PI * 0.5, 0.06, active * reveal * 0.7) - card.rotation.y) * 0.08
    card.rotation.x += ((pointer.y * 0.03) - card.rotation.x) * 0.08
    card.material.opacity += ((0.15 + active * 0.82) * phase * reveal - card.material.opacity) * 0.08
    card.scale.setScalar(0.78 + active * 0.28 + Math.sin(elapsed + index) * 0.006)
  })
  group.userData.focusAnchor = focusAnchor
}

function createCardTexture(section, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  const bg = ctx.createLinearGradient(0, 0, 1024, 640)
  bg.addColorStop(0, index % 2 ? '#24170c' : '#06282c')
  bg.addColorStop(0.5, '#050708')
  bg.addColorStop(1, index % 2 ? '#063034' : '#2d170b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1024, 640)
  ctx.strokeStyle = 'rgba(246,238,224,0.52)'
  ctx.lineWidth = 2
  ctx.strokeRect(42, 42, 940, 556)
  ctx.fillStyle = 'rgba(246,238,224,0.94)'
  ctx.font = '700 106px "Microsoft YaHei", sans-serif'
  ctx.fillText(section.shortTitle, 74, 238)
  ctx.fillStyle = index % 2 ? 'rgba(244,199,111,0.84)' : 'rgba(93,238,230,0.86)'
  ctx.font = '700 38px Arial, sans-serif'
  ctx.fillText(section.englishTitle.toUpperCase(), 78, 306)
  ctx.fillStyle = 'rgba(246,238,224,0.54)'
  ctx.font = '24px Arial, sans-serif'
  ctx.fillText(section.id.toUpperCase(), 82, 534)
  ctx.fillText(section.index, 890, 534)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createParticles(count) {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3
    const radius = Math.random() * 5.2
    const angle = Math.random() * Math.PI * 2
    positions[i3] = Math.cos(angle) * radius
    positions[i3 + 1] = 4 - Math.random() * 22
    positions[i3 + 2] = Math.sin(angle) * radius - 1.4
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: CYAN,
      size: 0.025,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
}

function animateParticles(points, focusY) {
  points.rotation.y += 0.0008
  points.position.y += (focusY * 0.16 - points.position.y) * 0.035
}

function getFocusFromProgress(progress, count) {
  if (count <= 1) return 0
  return THREE.MathUtils.clamp(((progress - 0.48) / 0.22) * (count - 1), 0, count - 1)
}

function smoothstep(edge0, edge1, value) {
  const x = THREE.MathUtils.clamp((value - edge0) / Math.max(edge1 - edge0, 0.0001), 0, 1)
  return x * x * (3 - 2 * x)
}

function smoothWindow(value, fadeInStart, fadeInEnd, fadeOutStart, fadeOutEnd) {
  return smoothstep(fadeInStart, fadeInEnd, value) * (1 - smoothstep(fadeOutStart, fadeOutEnd, value))
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose()
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      materials.forEach((material) => {
        Object.values(material).forEach((value) => {
          if (value && typeof value.dispose === 'function') value.dispose()
        })
        material.dispose()
      })
    }
  })
}
