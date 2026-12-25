import * as THREE from 'three'
import { GOLD } from './palette'

export function createProjector(position, materials) {
  const group = new THREE.Group()
  group.position.fromArray(position)
  const reels = []

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.72), materials.projector)
  body.position.y = 0.82
  group.add(body)

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.56, 32), materials.projector)
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0.86, -0.62)
  group.add(lens)

  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 32),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending
    })
  )
  glass.position.set(0, 0.86, -0.92)
  group.add(glass)

  const lensGlow = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 0.55, 42, 1, true),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  lensGlow.rotation.x = -Math.PI / 2
  lensGlow.position.set(0, 0.86, -1.08)
  group.add(lensGlow)

  ;[-0.38, 0.38].forEach((x) => {
    const reel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.026, 12, 72), materials.warmLine)
    reel.position.set(x, 1.28, 0.12)
    reel.rotation.x = Math.PI / 2
    group.add(reel)
    reels.push(reel)

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 16), materials.projector)
    axle.position.set(x, 1.28, 0.12)
    axle.rotation.x = Math.PI / 2
    group.add(axle)
  })

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 16), materials.projector)
  stand.position.y = 0.36
  group.add(stand)

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.1, 40), materials.projector)
  base.position.y = 0.05
  group.add(base)

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.18),
    new THREE.MeshBasicMaterial({
      map: createProjectorLabelTexture(),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    })
  )
  label.position.set(0, 0.96, -0.365)
  group.add(label)

  group.userData.update = (elapsed) => {
    reels.forEach((reel, index) => {
      reel.rotation.z = elapsed * (index ? -0.9 : 0.82)
    })
    glass.material.opacity = 0.62 + Math.sin(elapsed * 3.4) * 0.08
    lensGlow.material.opacity = 0.14 + Math.sin(elapsed * 2.1) * 0.035
  }

  return group
}


function createProjectorLabelTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 120
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 360, 120)
  ctx.fillStyle = 'rgba(246,238,224,0.82)'
  ctx.font = '700 34px "Cascadia Mono", Consolas, monospace'
  ctx.fillText('FILM 01', 32, 50)
  ctx.fillStyle = 'rgba(244,199,111,0.66)'
  ctx.font = '700 24px "Microsoft YaHei", sans-serif'
  ctx.fillText('影窗放映', 34, 88)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

