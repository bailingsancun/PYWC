import * as THREE from 'three'

const GLOBE_RADIUS = 0.84
const CHINA_CENTER = { lat: 35, lon: 104 }
const BASE_SCALE = 1
const FOCUS_SCALE = 1.52
const FOCUS_DURATION = 1.9
const RESET_DURATION = 0.75

export function createProjectionGlobe() {
  const group = new THREE.Group()
  const globeGroup = new THREE.Group()
  const orbitGroup = new THREE.Group()
  const materials = []

  const sphereMaterial = trackMaterial(materials, new THREE.MeshStandardMaterial({
    color: 0x17434a,
    roughness: 0.42,
    metalness: 0.12,
    transparent: true,
    opacity: 0.2,
    emissive: 0x0b5660,
    emissiveIntensity: 0.34,
    depthWrite: false
  }))

  const atmosphereMaterial = trackMaterial(materials, new THREE.MeshBasicMaterial({
    color: 0x93efe5,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide
  }))

  const gridMaterial = trackMaterial(materials, new THREE.LineBasicMaterial({
    color: 0x93efe5,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }))

  const chinaMaterial = trackMaterial(materials, new THREE.LineBasicMaterial({
    color: 0xf4c76f,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }))

  const globe = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_RADIUS, 72, 36), sphereMaterial)
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_RADIUS * 1.08, 72, 36), atmosphereMaterial)
  globeGroup.add(globe, atmosphere)
  globeGroup.add(createLatitudeLines(gridMaterial))
  globeGroup.add(createLongitudeLines(gridMaterial))
  globeGroup.add(createChinaHighlight(chinaMaterial))
  globeGroup.add(createDataDots(materials))

  const focusHalo = createFocusHalo(materials)
  focusHalo.position.copy(latLngToVector3(CHINA_CENTER.lat, CHINA_CENTER.lon, GLOBE_RADIUS * 1.1))
  focusHalo.lookAt(0, 0, 0)
  globeGroup.add(focusHalo)

  orbitGroup.add(createOrbitRing(1.08, 0.12, 0xf4c76f, 0.2, materials))
  orbitGroup.add(createOrbitRing(1.22, -0.48, 0x93efe5, 0.14, materials))
  orbitGroup.add(createOrbitRing(1.36, 0.68, 0xf4c76f, 0.1, materials))

  const scan = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.08, 160),
    trackMaterial(materials, new THREE.MeshBasicMaterial({
      color: 0x93efe5,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    }))
  )
  scan.rotation.x = Math.PI / 2
  scan.position.y = -1.02

  group.add(globeGroup, orbitGroup, scan)

  let lastElapsed = 0
  let mode = 'idle'
  let transition = null
  const defaultQuaternion = new THREE.Quaternion()
  const chinaNormal = latLngToVector3(CHINA_CENTER.lat, CHINA_CENTER.lon, 1).normalize()

  function startTransition(nextMode, duration, targetScale, targetY, targetQuat) {
    if (transition?.resolve) transition.resolve(false)
    transition = {
      mode: nextMode,
      duration,
      startElapsed: null,
      startScale: group.scale.x,
      targetScale,
      startY: group.position.y,
      targetY,
      startQuaternion: globeGroup.quaternion.clone(),
      targetQuaternion: targetQuat.clone(),
      resolve: null,
      promise: null
    }
    mode = nextMode
    transition.promise = new Promise((resolve) => {
      transition.resolve = resolve
    })
    return transition.promise
  }

  function update(elapsed) {
    const delta = Math.min(Math.max(elapsed - lastElapsed, 0), 0.05)
    lastElapsed = elapsed
    const focusAmount = group.userData.focusAmount || 0

    if (mode === 'idle') {
      globeGroup.rotation.y += delta * 0.22
      orbitGroup.rotation.y -= delta * 0.12
    } else {
      orbitGroup.rotation.y -= delta * THREE.MathUtils.lerp(0.08, 0.025, focusAmount)
    }

    if (transition) {
      if (transition.startElapsed === null) transition.startElapsed = elapsed
      const progress = THREE.MathUtils.clamp((elapsed - transition.startElapsed) / transition.duration, 0, 1)
      const eased = easeInOutCubic(progress)

      group.scale.setScalar(THREE.MathUtils.lerp(transition.startScale, transition.targetScale, eased))
      group.position.y = THREE.MathUtils.lerp(transition.startY, transition.targetY, eased)
      globeGroup.quaternion.slerpQuaternions(transition.startQuaternion, transition.targetQuaternion, eased)
      updateFocusIntensity(transition.mode === 'focus' ? eased : 1 - eased)

      if (progress >= 1) {
        const finished = transition
        transition = null
        mode = finished.mode === 'focus' ? 'focused' : 'idle'
        finished.resolve?.(true)
      }
    } else if (mode === 'focused') {
      updateFocusIntensity(1)
    } else {
      updateFocusIntensity(0)
    }

    orbitGroup.children.forEach((ring, index) => {
      ring.rotation.z += delta * (index % 2 ? -0.34 : 0.28)
    })
    scan.rotation.z -= delta * 0.42
    scan.scale.setScalar(THREE.MathUtils.lerp(1, 1.18, focusAmount))
    scan.material.opacity = (0.08 + Math.sin(elapsed * 1.8) * 0.025) * THREE.MathUtils.lerp(1, 1.7, focusAmount)
    focusHalo.scale.setScalar(THREE.MathUtils.lerp(0.72, 1.46, focusAmount) + Math.sin(elapsed * 2.2) * 0.035 * focusAmount)
    focusHalo.material.opacity = (0.2 + Math.sin(elapsed * 2.8) * 0.08) * THREE.MathUtils.lerp(0.55, 1.55, focusAmount)
  }

  function updateFocusIntensity(value) {
    const amount = THREE.MathUtils.clamp(value, 0, 1)
    sphereMaterial.opacity = THREE.MathUtils.lerp(0.2, 0.34, amount)
    sphereMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.34, 0.72, amount)
    atmosphereMaterial.opacity = THREE.MathUtils.lerp(0.08, 0.18, amount)
    gridMaterial.opacity = THREE.MathUtils.lerp(0.34, 0.58, amount)
    chinaMaterial.opacity = THREE.MathUtils.lerp(0.82, 1, amount)
    group.userData.focusAmount = amount
  }

  return {
    group,
    update,
    focusChina(targetVector) {
      if (mode === 'focus') return transition?.promise ?? Promise.resolve(false)
      const focusVector = (targetVector?.isVector3 ? targetVector : new THREE.Vector3(0, 0, 1)).clone().normalize()
      const targetQuaternion = new THREE.Quaternion().setFromUnitVectors(chinaNormal, focusVector)
      return startTransition('focus', FOCUS_DURATION, FOCUS_SCALE, 0.16, targetQuaternion)
    },
    reset() {
      if (mode === 'idle' && !transition) return Promise.resolve(true)
      return startTransition('reset', RESET_DURATION, BASE_SCALE, 0, defaultQuaternion)
    },
    dispose() {
      materials.forEach((material) => material.dispose())
    }
  }
}

function createLatitudeLines(material) {
  const group = new THREE.Group()
  for (let lat = -60; lat <= 60; lat += 20) {
    const radius = GLOBE_RADIUS * Math.cos(THREE.MathUtils.degToRad(lat))
    const y = GLOBE_RADIUS * Math.sin(THREE.MathUtils.degToRad(lat))
    const points = []
    for (let i = 0; i <= 160; i += 1) {
      const angle = (i / 160) * Math.PI * 2
      points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius))
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material))
  }
  return group
}

function createLongitudeLines(material) {
  const group = new THREE.Group()
  for (let lon = 0; lon < 180; lon += 20) {
    const points = []
    const lonRad = THREE.MathUtils.degToRad(lon)
    for (let i = 0; i <= 160; i += 1) {
      const angle = (i / 160) * Math.PI * 2
      const x = Math.cos(angle) * GLOBE_RADIUS * Math.cos(lonRad)
      const z = Math.cos(angle) * GLOBE_RADIUS * Math.sin(lonRad)
      const y = Math.sin(angle) * GLOBE_RADIUS
      points.push(new THREE.Vector3(x, y, z))
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material))
  }
  return group
}

function createChinaHighlight(material) {
  const group = new THREE.Group()
  const outline = [
    [49, 121], [45, 132], [40, 124], [39, 116], [35, 119], [31, 121],
    [24, 118], [22, 111], [18, 110], [24, 102], [28, 97], [31, 91],
    [36, 78], [42, 84], [44, 96], [49, 121]
  ]
  const points = outline.map(([lat, lon]) => latLngToVector3(lat, lon, GLOBE_RADIUS * 1.018))
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material)
  group.add(line)

  const anchors = [
    [39.9, 116.4], [31.2, 121.5], [34.3, 108.9], [23.1, 113.3], [30.7, 104.1]
  ]
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(anchors.length * 3)
  anchors.forEach(([lat, lon], index) => {
    const point = latLngToVector3(lat, lon, GLOBE_RADIUS * 1.035)
    positions[index * 3] = point.x
    positions[index * 3 + 1] = point.y
    positions[index * 3 + 2] = point.z
  })
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  group.add(new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xf4c76f,
      size: 0.034,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  ))
  return group
}

function createDataDots(materials) {
  const count = 180
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    const lat = THREE.MathUtils.randFloatSpread(132)
    const lon = THREE.MathUtils.randFloat(-180, 180)
    const point = latLngToVector3(lat, lon, GLOBE_RADIUS * 1.012)
    positions[i * 3] = point.x
    positions[i * 3 + 1] = point.y
    positions[i * 3 + 2] = point.z
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return new THREE.Points(
    geometry,
    trackMaterial(materials, new THREE.PointsMaterial({
      color: 0xb8fff4,
      size: 0.012,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }))
  )
}

function createFocusHalo(materials) {
  return new THREE.Mesh(
    new THREE.RingGeometry(0.13, 0.19, 64),
    trackMaterial(materials, new THREE.MeshBasicMaterial({
      color: 0xf4c76f,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    }))
  )
}

function createOrbitRing(radius, tilt, color, opacity, materials) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.0045, 8, 168),
    trackMaterial(materials, new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }))
  )
  ring.rotation.x = Math.PI / 2 + tilt
  ring.rotation.y = tilt * 0.6
  return ring
}

function latLngToVector3(lat, lon, radius) {
  const phi = THREE.MathUtils.degToRad(90 - lat)
  const theta = THREE.MathUtils.degToRad(lon + 180)
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  )
}

function trackMaterial(list, material) {
  list.push(material)
  return material
}

function easeInOutCubic(value) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2
}
