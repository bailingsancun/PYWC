import * as THREE from 'three'
import { resizeHallViewport } from '../features/halls/shared/resizeHallViewport'

const CYAN = 0x5deee6
const GOLD = 0xf4c76f
const RADIUS = 1.18
const WIDTH = 0.16
const FIT_DIAMETER = 4.1
const BASE_SCALE = 0.5
const EXPANDED_SCALE = 7.8
const U_SEGMENTS = 176
const V_SEGMENTS = 18

export function createLoadingMobius(container) {
  const scene = new THREE.Scene()

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  container.appendChild(renderer.domElement)

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30)
  camera.position.set(0, 0, 5.2)

  const keyLight = new THREE.PointLight(0xcff9ff, 8, 12, 1.8)
  keyLight.position.set(-1.8, 2.2, 3.6)
  scene.add(keyLight)

  const warmLight = new THREE.PointLight(GOLD, 4.5, 10, 1.7)
  warmLight.position.set(2.2, -1.6, 2.5)
  scene.add(warmLight)

  const rimLight = new THREE.DirectionalLight(0xffffff, 1)
  rimLight.position.set(0, 0, 4)
  scene.add(rimLight)

  const mobiusGeometry = createMobiusGeometry()
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xe8f5f3,
    emissive: 0x071112,
    metalness: 0.02,
    roughness: 0.74,
    transmission: 0.58,
    thickness: 0.55,
    ior: 1.28,
    attenuationColor: 0xd9fbff,
    attenuationDistance: 1.2,
    clearcoat: 0.28,
    clearcoatRoughness: 0.72,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  const mobius = new THREE.Mesh(mobiusGeometry, material)
  const edgeLines = createEdgeLines()
  const mobiusGroup = new THREE.Group()
  mobiusGroup.add(mobius, edgeLines)
  scene.add(mobiusGroup)

  const halo = createHalo()
  scene.add(halo)

  const clock = new THREE.Clock()
  const state = {
    progress: 0,
    targetProgress: 0,
    reveal: 0,
    targetReveal: 0,
    layoutScale: 1
  }

  let frameId = 0
  let geometryFrame = 0

  function resize() {
    resizeHallViewport(renderer, camera, container)
    state.layoutScale = camera.aspect < 0.76 ? 1.55 : 1
    camera.position.z = getFitCameraZ(camera.aspect)
    camera.updateProjectionMatrix()
  }

  function render() {
    const elapsed = clock.getElapsedTime()
    state.progress += (state.targetProgress - state.progress) * 0.08
    state.reveal += (state.targetReveal - state.reveal) * 0.09

    const morph = smoothstep(0.02, 0.38, state.reveal)
    const thin = smoothstep(0.5, 0.84, state.reveal)
    const expansion = smoothstep(0.5, 0.94, state.reveal)
    geometryFrame += 1
    const shouldUpdateNormals = state.reveal < 0.96 && (geometryFrame % 2 === 0 || state.reveal > 0.02)
    updateMobiusGeometry(mobiusGeometry, morph, thin, elapsed, shouldUpdateNormals)
    updateEdgeLines(edgeLines, morph, thin, elapsed)

    mobiusGroup.rotation.x = THREE.MathUtils.lerp(-0.31 + Math.sin(elapsed * 0.42) * 0.045, 0, morph)
    mobiusGroup.rotation.y = THREE.MathUtils.lerp(elapsed * 0.16, 0, morph)
    mobiusGroup.rotation.z = elapsed * THREE.MathUtils.lerp(0.08, 0.025, morph)
    mobiusGroup.scale.setScalar(
      THREE.MathUtils.lerp(BASE_SCALE * state.layoutScale, EXPANDED_SCALE, expansion)
    )

    material.opacity = (0.36 + morph * 0.08) * (1 - smoothstep(0.9, 1, state.reveal))
    material.emissiveIntensity = 0.04 + state.progress * 0.05 + morph * 0.07
    edgeLines.children.forEach((line, index) => {
      line.material.opacity = (0.18 + index * 0.08) * (1 - smoothstep(0.9, 1, state.reveal))
    })

    halo.rotation.z -= 0.002
    halo.scale.setScalar(
      THREE.MathUtils.lerp(BASE_SCALE * state.layoutScale * 1.42 + Math.sin(elapsed * 1.2) * 0.012, EXPANDED_SCALE * 1.04, expansion)
    )
    halo.children.forEach((ring, index) => {
      ring.material.opacity = (0.09 + index * 0.035) * (1 - smoothstep(0.88, 1, state.reveal))
    })

    renderer.render(scene, camera)
    frameId = window.requestAnimationFrame(render)
  }

  resize()
  window.addEventListener('resize', resize)
  render()

  return {
    setProgress(value) {
      state.targetProgress = THREE.MathUtils.clamp(value / 100, 0, 1)
    },
    setRevealProgress(value) {
      state.targetReveal = THREE.MathUtils.clamp(value, 0, 1)
    },
    destroy() {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

function createMobiusGeometry() {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array((U_SEGMENTS + 1) * (V_SEGMENTS + 1) * 3)
  const indices = []

  for (let u = 0; u < U_SEGMENTS; u += 1) {
    for (let v = 0; v < V_SEGMENTS; v += 1) {
      const a = vertexIndex(u, v)
      const b = vertexIndex(u + 1, v)
      const c = vertexIndex(u + 1, v + 1)
      const d = vertexIndex(u, v + 1)
      indices.push(a, b, d, b, c, d)
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  updateMobiusGeometry(geometry, 0, 0, 0)
  return geometry
}

function updateMobiusGeometry(geometry, morph, thin, elapsed, updateNormals = true) {
  const positions = geometry.getAttribute('position')

  for (let uIndex = 0; uIndex <= U_SEGMENTS; uIndex += 1) {
    const u = (uIndex / U_SEGMENTS) * Math.PI * 2
    for (let vIndex = 0; vIndex <= V_SEGMENTS; vIndex += 1) {
      const v = ((vIndex / V_SEGMENTS) * 2 - 1) * WIDTH * THREE.MathUtils.lerp(1, 0.26, thin)
      const mobius = getMobiusPoint(u, v, elapsed)
      const ring = getRingPoint(u, v)
      const index = vertexIndex(uIndex, vIndex)

      positions.setXYZ(
        index,
        THREE.MathUtils.lerp(mobius.x, ring.x, morph),
        THREE.MathUtils.lerp(mobius.y, ring.y, morph),
        THREE.MathUtils.lerp(mobius.z, ring.z, morph)
      )
    }
  }

  positions.needsUpdate = true
  if (updateNormals) geometry.computeVertexNormals()
}

function getMobiusPoint(u, v, elapsed) {
  const breath = Math.sin(u * 3 + elapsed * 0.9) * 0.006
  const twist = u / 2
  const radius = RADIUS + (v + breath) * Math.cos(twist) * 0.88

  return {
    x: radius * Math.cos(u),
    y: radius * Math.sin(u),
    z: (v + breath) * Math.sin(twist) * 0.78
  }
}

function getRingPoint(u, v) {
  const radius = RADIUS + v * 0.76

  return {
    x: radius * Math.cos(u),
    y: radius * Math.sin(u),
    z: 0
  }
}

function createHalo() {
  const group = new THREE.Group()
  const radii = [1.7, 2.04, 2.42]

  radii.forEach((radius, index) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.004, 8, 160),
      new THREE.MeshBasicMaterial({
        color: index === 1 ? GOLD : CYAN,
        transparent: true,
        opacity: 0.07 + index * 0.03,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    group.add(ring)
  })

  return group
}

function createEdgeLines() {
  const group = new THREE.Group()
  ;[-1, 1].forEach((side, index) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((U_SEGMENTS + 1) * 3), 3))
    const material = new THREE.LineBasicMaterial({
      color: index ? 0xf3d58a : 0xd8ffff,
      transparent: true,
      opacity: index ? 0.18 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    const line = new THREE.Line(geometry, material)
    line.userData.side = side
    group.add(line)
  })
  updateEdgeLines(group, 0, 0, 0)
  return group
}

function updateEdgeLines(group, morph, thin, elapsed) {
  group.children.forEach((line) => {
    const positions = line.geometry.getAttribute('position')
    const side = line.userData.side

    for (let uIndex = 0; uIndex <= U_SEGMENTS; uIndex += 1) {
      const u = (uIndex / U_SEGMENTS) * Math.PI * 2
      const v = side * WIDTH * THREE.MathUtils.lerp(1, 0.26, thin)
      const mobius = getMobiusPoint(u, v, elapsed)
      const ring = getRingPoint(u, v)
      positions.setXYZ(
        uIndex,
        THREE.MathUtils.lerp(mobius.x, ring.x, morph),
        THREE.MathUtils.lerp(mobius.y, ring.y, morph),
        THREE.MathUtils.lerp(mobius.z, ring.z, morph)
      )
    }

    positions.needsUpdate = true
  })
}

function getFitCameraZ(aspect) {
  const fitAxis = Math.min(Math.max(aspect, 0.1), 1)
  const fovRadians = THREE.MathUtils.degToRad(36)
  return (FIT_DIAMETER * 1.24) / (2 * Math.tan(fovRadians / 2) * fitAxis)
}

function vertexIndex(uIndex, vIndex) {
  return uIndex * (V_SEGMENTS + 1) + vIndex
}

function smoothstep(edge0, edge1, value) {
  const x = THREE.MathUtils.clamp((value - edge0) / Math.max(edge1 - edge0, 0.0001), 0, 1)
  return x * x * (3 - 2 * x)
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose()
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      materials.forEach((material) => material.dispose())
    }
  })
}
