import * as THREE from 'three'
import { CYAN, GOLD, PAPER } from './palette'

export function createLightAtmosphere() {
  const group = new THREE.Group()
  const animatedMaterials = []

  function addSoftPlane({
    width,
    height,
    position,
    rotation = [0, 0, 0],
    color,
    opacity,
    texture = 'radial',
    pulse = 0.02
  }) {
    const map = texture === 'streak'
      ? createLightStreakTexture(color)
      : createRadialGlowTexture(color)
    const material = new THREE.MeshBasicMaterial({
      map,
      color: 0xffffff,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
    mesh.position.fromArray(position)
    mesh.rotation.set(...rotation)
    mesh.userData.baseOpacity = opacity
    mesh.userData.pulse = pulse
    group.add(mesh)
    animatedMaterials.push(material)
    return mesh
  }

  addSoftPlane({
    width: 6.8,
    height: 9.2,
    position: [0, 0.032, -2.4],
    rotation: [-Math.PI / 2, 0, 0],
    color: 'rgba(244,199,111,',
    opacity: 0.32,
    pulse: 0.04
  })

  addSoftPlane({
    width: 4.2,
    height: 7.8,
    position: [0, 0.036, 3.2],
    rotation: [-Math.PI / 2, 0, 0],
    color: 'rgba(255,168,82,',
    opacity: 0.18,
    pulse: 0.025
  })

  addSoftPlane({
    width: 12.6,
    height: 5.7,
    position: [0, 2.82, -10.92],
    color: 'rgba(244,199,111,',
    opacity: 0.26,
    pulse: 0.05
  })

  addSoftPlane({
    width: 8.6,
    height: 3.9,
    position: [-7.72, 2.65, -4.4],
    rotation: [0, Math.PI / 2, 0],
    color: 'rgba(218,96,48,',
    opacity: 0.16,
    pulse: 0.025
  })

  addSoftPlane({
    width: 8.2,
    height: 3.7,
    position: [7.58, 2.55, -4.9],
    rotation: [0, -Math.PI / 2, 0],
    color: 'rgba(93,238,230,',
    opacity: 0.1,
    pulse: 0.018
  })

  ;[-2.8, -1.35, 1.35, 2.8].forEach((x, index) => {
    addSoftPlane({
      width: 1.3 + index * 0.1,
      height: 5.4,
      position: [x, 3.05, -7.95 + index * 0.38],
      rotation: [0, 0, (index - 1.5) * 0.07],
      color: 'rgba(255,218,150,',
      opacity: 0.065,
      texture: 'streak',
      pulse: 0.018
    })
  })

  ;[-4.85, 4.85].forEach((x) => {
    addSoftPlane({
      width: 2.9,
      height: 4.1,
      position: [x, 1.95, 1.28],
      rotation: [0, x > 0 ? -0.45 : 0.45, 0],
      color: 'rgba(244,199,111,',
      opacity: 0.1,
      pulse: 0.02
    })
  })

  return {
    group,
    update(elapsed) {
      group.children.forEach((mesh, index) => {
        const pulse = mesh.userData.pulse ?? 0.02
        mesh.material.opacity = mesh.userData.baseOpacity + Math.sin(elapsed * 0.65 + index * 0.9) * pulse
      })
    }
  }
}


export function createAmbientParticles() {
  const group = new THREE.Group()
  const coolDust = createDustField(720, 7.6, 18, CYAN)
  const warmDust = createDustField(340, 4.6, 13, GOLD)
  warmDust.position.set(0, 0.25, -2.2)
  group.add(coolDust, warmDust, createFloatingShadowScraps())
  return group
}

function createRadialGlowTexture(colorPrefix) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(256, 256, 18, 256, 256, 256)
  gradient.addColorStop(0, `${colorPrefix}0.78)`)
  gradient.addColorStop(0.32, `${colorPrefix}0.32)`)
  gradient.addColorStop(0.68, `${colorPrefix}0.08)`)
  gradient.addColorStop(1, `${colorPrefix}0)`)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createLightStreakTexture(colorPrefix) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const vertical = ctx.createLinearGradient(0, 0, 0, canvas.height)
  vertical.addColorStop(0, `${colorPrefix}0)`)
  vertical.addColorStop(0.18, `${colorPrefix}0.12)`)
  vertical.addColorStop(0.54, `${colorPrefix}0.4)`)
  vertical.addColorStop(0.86, `${colorPrefix}0.08)`)
  vertical.addColorStop(1, `${colorPrefix}0)`)
  ctx.fillStyle = vertical
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const horizontal = ctx.createLinearGradient(0, 0, canvas.width, 0)
  horizontal.addColorStop(0, 'rgba(255,255,255,0)')
  horizontal.addColorStop(0.46, 'rgba(255,255,255,0.8)')
  horizontal.addColorStop(0.54, 'rgba(255,255,255,0.8)')
  horizontal.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = horizontal
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.globalCompositeOperation = 'source-over'

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}


function createFloatingShadowScraps() {
  const group = new THREE.Group()
  for (let i = 0; i < 42; i += 1) {
    const material = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? GOLD : PAPER,
      transparent: true,
      opacity: i % 3 === 0 ? 0.16 : 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    const piece = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08 + seededUnit(i, 15.2) * 0.13, 0.18 + seededUnit(i, 38.7) * 0.26),
      material
    )
    piece.position.set(
      (seededUnit(i, 61.4) - 0.5) * 12.5,
      1 + seededUnit(i, 27.5) * 3.8,
      5.8 - seededUnit(i, 84.1) * 16
    )
    piece.rotation.set(seededUnit(i, 19.9) * Math.PI, seededUnit(i, 52.3) * Math.PI, seededUnit(i, 73.8) * Math.PI)
    group.add(piece)
  }
  return group
}


export function createDustField(count, radius, depth, color) {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(count * 3)

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3
    positions[i3] = (seededUnit(i, 13.8) - 0.5) * radius * 2
    positions[i3 + 1] = seededUnit(i, 46.2) * 4.6 - 0.2
    positions[i3 + 2] = -seededUnit(i, 79.6) * depth
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color,
      size: 0.018,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}
