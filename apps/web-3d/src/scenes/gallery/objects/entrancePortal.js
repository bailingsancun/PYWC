import * as THREE from 'three'
import { GOLD } from './palette'
import { createAgedSurfaceTexture } from './surfaceTextures'

export function createEntrancePortal(materials) {
  const group = new THREE.Group()
  const portalZ = 8.72
  const portalTexture = createAgedSurfaceTexture('lacquer')
  portalTexture.wrapS = THREE.RepeatWrapping
  portalTexture.wrapT = THREE.RepeatWrapping
  portalTexture.repeat.set(1.2, 1.2)
  const portalMaterial = new THREE.MeshStandardMaterial({
    map: portalTexture,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.32,
    emissive: 0x221206,
    emissiveIntensity: 0.2
  })
  const accentMaterial = new THREE.MeshBasicMaterial({
    color: GOLD,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })

  ;[-1, 1].forEach((side) => {
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 0.14), portalMaterial)
    column.position.set(side * 2.62, 1.18, portalZ)
    group.add(column)

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.48, 0.03), accentMaterial)
    edge.position.set(side * 2.52, 1.24, portalZ - 0.09)
    group.add(edge)
  })

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.42, 0.14, 0.14), portalMaterial)
  lintel.position.set(0, 2.38, portalZ)
  group.add(lintel)

  const lightLine = new THREE.Mesh(new THREE.BoxGeometry(5.16, 0.018, 0.018), accentMaterial)
  lightLine.position.set(0, 2.18, portalZ - 0.11)
  group.add(lightLine)

  const threshold = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.008, 8, 160), materials.warmLine)
  threshold.position.set(0, 0.03, portalZ - 0.22)
  threshold.rotation.x = Math.PI / 2
  threshold.scale.set(1.55, 0.52, 1)
  group.add(threshold)

  const guide = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 0.42),
    new THREE.MeshBasicMaterial({
      map: createEntranceLabelTexture(),
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  guide.position.set(0, 0.034, portalZ - 0.45)
  guide.rotation.x = -Math.PI / 2
  group.add(guide)

  return group
}


function createEntranceLabelTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 180
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = 'rgba(244,199,111,0.56)'
  ctx.lineWidth = 2
  ctx.strokeRect(20, 20, 600, 140)

  ctx.fillStyle = 'rgba(244,199,111,0.9)'
  ctx.font = '700 28px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('ENTRY SPAWN', 52, 72)

  ctx.fillStyle = 'rgba(246,238,224,0.74)'
  ctx.font = '700 40px "Microsoft YaHei", sans-serif'
  ctx.fillText('数字皮影主展厅', 52, 126)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

