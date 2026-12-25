import * as THREE from 'three'

export function createCentralStage(materials) {
  const group = new THREE.Group()

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.58, 0.28, 72), materials.projector)
  base.position.y = 0.12
  group.add(base)

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.08, 0.16, 72), materials.darkWood ?? materials.projector)
  upper.position.y = 0.34
  group.add(upper)

  const wornEdgeMaterial = materials.warmLine.clone()
  wornEdgeMaterial.opacity = 0.18
  ;[
    [1.58, 0.265],
    [1.08, 0.435],
    [0.88, 0.425]
  ].forEach(([radius, y]) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.008, 8, 144), wornEdgeMaterial)
    rim.position.y = y
    rim.rotation.x = Math.PI / 2
    group.add(rim)
  })

  const rings = []
  ;[1.3, 0.96, 0.62].forEach((radius, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.01, 8, 180), index === 1 ? materials.line : materials.warmLine)
    ring.position.y = 0.44 + index * 0.08
    ring.rotation.x = Math.PI / 2
    group.add(ring)
    rings.push(ring)
  })

  const symbol = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.34, 0.012, 128, 8, 2, 3),
    new THREE.MeshBasicMaterial({
      color: 0xd8ffff,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  )
  symbol.position.y = 0.78
  group.add(symbol)

  const puppet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 1.32),
    new THREE.MeshBasicMaterial({
      map: createCentralPuppetTexture(),
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  puppet.position.y = 1.18
  group.add(puppet)

  const backPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 1.56),
    new THREE.MeshPhysicalMaterial({
      color: 0xf6eee0,
      transparent: true,
      opacity: 0.18,
      roughness: 0.76,
      transmission: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  backPlate.position.y = 1.14
  backPlate.position.z = -0.02
  group.add(backPlate)

  const rods = []
  ;[-1, 1].forEach((side) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 12), materials.warmLine)
    rod.position.set(side * 0.34, 0.74, 0.02)
    rod.rotation.z = side * 0.28
    group.add(rod)
    rods.push(rod)
  })

  group.userData.update = (elapsed) => {
    group.rotation.y = elapsed * 0.045
    puppet.rotation.y = Math.sin(elapsed * 0.75) * 0.16
    puppet.position.y = 1.18 + Math.sin(elapsed * 1.1) * 0.035
    backPlate.rotation.y = puppet.rotation.y * 0.55
    symbol.rotation.y = elapsed * 0.28
    rings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (index % 2 ? -0.22 : 0.18)
    })
    rods.forEach((rod, index) => {
      rod.rotation.z = (index ? -1 : 1) * (0.28 + Math.sin(elapsed * 0.9) * 0.03)
    })
  }

  return group
}

function createCentralPuppetTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 520
  canvas.height = 760
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = 'rgba(3,4,5,0.92)'
  ctx.beginPath()
  ctx.moveTo(260, 92)
  ctx.bezierCurveTo(176, 128, 172, 246, 222, 282)
  ctx.bezierCurveTo(126, 320, 130, 492, 226, 544)
  ctx.lineTo(174, 676)
  ctx.lineTo(340, 676)
  ctx.lineTo(294, 544)
  ctx.bezierCurveTo(402, 488, 404, 316, 300, 282)
  ctx.bezierCurveTo(348, 230, 342, 128, 260, 92)
  ctx.fill()

  ctx.strokeStyle = 'rgba(244,199,111,0.72)'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(198, 340)
  ctx.bezierCurveTo(246, 288, 308, 288, 356, 340)
  ctx.stroke()

  ctx.fillStyle = 'rgba(217,70,53,0.78)'
  ctx.beginPath()
  ctx.arc(286, 190, 18, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = 'rgba(246,238,224,0.38)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(260, 378, 156, Math.PI * 0.1, Math.PI * 0.92)
  ctx.stroke()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}