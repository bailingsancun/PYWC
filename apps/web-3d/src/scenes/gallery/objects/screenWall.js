import * as THREE from 'three'
import { drawAgedEdges, drawNoiseGrain } from './surfaceTextures'
import { createScreenTexture } from './screenTexture'

export function createScreenWall(screen, { videoUrl, onVideoStatusChange } = {}) {
  const group = new THREE.Group()
  const { texture, update, dispose } = createScreenTexture(videoUrl, {
    onStatusChange: onVideoStatusChange
  })
  const [width, height] = screen.size

  const frameBack = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.25, height + 1.2, 0.34),
    new THREE.MeshStandardMaterial({
      color: 0x140905,
      roughness: 0.56,
      metalness: 0.32,
      emissive: 0x160804,
      emissiveIntensity: 0.22
    })
  )
  frameBack.position.set(screen.position[0], screen.position[1], screen.position[2] - 0.18)
  group.add(frameBack)

  const curtainMaterial = new THREE.MeshBasicMaterial({
    map: createCurtainTexture(),
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  ;[-1, 1].forEach((side) => {
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(0.78, height + 0.82, 8, 16), curtainMaterial)
    drape.position.set(screen.position[0] + side * (width / 2 + 0.34), screen.position[1], screen.position[2] + 0.035)
    drape.rotation.z = side * 0.035
    group.add(drape)
  })

  const topSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.62),
    new THREE.MeshBasicMaterial({
      map: createScreenSignTexture(),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  topSign.position.set(screen.position[0], screen.position[1] + height / 2 + 0.55, screen.position[2] + 0.06)
  group.add(topSign)

  const screenMaterial = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide
  })
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(...screen.size), screenMaterial)
  screenMesh.position.fromArray(screen.position)
  group.add(screenMesh)

  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(screen.size[0] * 1.04, screen.size[1] * 1.08),
    new THREE.MeshBasicMaterial({
      color: 0xf4c76f,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  veil.position.set(screen.position[0], screen.position[1], screen.position[2] + 0.018)
  group.add(veil)

  const border = createScreenBorder(screen.size)
  border.position.fromArray(screen.position)
  border.position.z += 0.025
  group.add(border)

  return {
    group,
    update,
    dispose() {
      dispose()
      screenMaterial.dispose()
      curtainMaterial.map?.dispose()
      curtainMaterial.dispose()
    }
  }
}


function createCurtainTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 256, 0)
  gradient.addColorStop(0, 'rgba(26,4,3,0.18)')
  gradient.addColorStop(0.28, 'rgba(118,24,17,0.5)')
  gradient.addColorStop(0.5, 'rgba(190,50,38,0.62)')
  gradient.addColorStop(0.74, 'rgba(92,18,12,0.48)')
  gradient.addColorStop(1, 'rgba(22,3,2,0.18)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 512)

  for (let x = 0; x < 256; x += 12) {
    const fold = 0.12 + (Math.sin(x * 0.17) + 1) * 0.08
    ctx.fillStyle = `rgba(0,0,0,${fold.toFixed(3)})`
    ctx.fillRect(x, 0, 4 + seededUnit(x, 14.7) * 2, 512)
    ctx.fillStyle = `rgba(244,199,111,${(0.055 + seededUnit(x, 42.3) * 0.04).toFixed(3)})`
    ctx.fillRect(x + 7, 0, 1.2, 512)
  }

  ctx.strokeStyle = 'rgba(255,180,116,0.08)'
  ctx.lineWidth = 1
  for (let y = 18; y < 512; y += 22) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(54, y + 4, 150, y - 5, 256, y + 3)
    ctx.stroke()
  }

  drawNoiseGrain(ctx, 256, 512, 420, 0.05)
  drawAgedEdges(ctx, 256, 512, 0.26)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1.2, 1)
  return texture
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

function createScreenSignTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 900, 160)

  ctx.fillStyle = 'rgba(20,8,4,0.78)'
  ctx.fillRect(10, 18, 880, 124)
  ctx.strokeStyle = 'rgba(244,199,111,0.62)'
  ctx.lineWidth = 3
  ctx.strokeRect(18, 26, 864, 108)

  ctx.fillStyle = 'rgba(246,238,224,0.92)'
  ctx.font = '800 52px "Microsoft YaHei", sans-serif'
  ctx.fillText('光影千年', 60, 92)
  ctx.fillStyle = 'rgba(244,199,111,0.72)'
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('PROJECTED HERITAGE THEATER', 390, 94)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}


function createScreenBorder(size) {
  const group = new THREE.Group()
  const [width, height] = size
  const material = new THREE.LineBasicMaterial({
    color: 0xf4c76f,
    transparent: true,
    opacity: 0.32
  })
  const points = [
    new THREE.Vector3(-width / 2, -height / 2, 0),
    new THREE.Vector3(width / 2, -height / 2, 0),
    new THREE.Vector3(width / 2, height / 2, 0),
    new THREE.Vector3(-width / 2, height / 2, 0),
    new THREE.Vector3(-width / 2, -height / 2, 0)
  ]
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material)
  group.add(line)
  return group
}
