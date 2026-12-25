import * as THREE from 'three'
import { GOLD } from './palette'

export function createDoorLeaf(side, material) {
  const pivot = new THREE.Group()
  pivot.position.set(side * 0.89, -1.24, 0.095)

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.89, 2.88, 0.065),
    material.clone()
  )
  leaf.position.set(side * -0.445, 1.3, 0)
  pivot.add(leaf)

  const ribMaterial = new THREE.MeshBasicMaterial({
    color: 0x9d6c2d,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  })
  for (let i = 0; i < 3; i += 1) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.68, 0.02), ribMaterial)
    rib.position.set(side * -(0.15 + i * 0.2), 1.3, 0.04)
    pivot.add(rib)
  }

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.006, 8, 28),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.78
    })
  )
  handle.position.set(side * -0.22, 1.12, 0.05)
  pivot.add(handle)

  return { pivot }
}

export function createArchedDoorGeometry(width, height, radius) {
  const half = width / 2
  const straightHeight = height - radius
  const shape = new THREE.Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(-half, straightHeight)
  shape.absarc(0, straightHeight, radius, Math.PI, 0, true)
  shape.lineTo(half, 0)
  shape.lineTo(-half, 0)
  return new THREE.ShapeGeometry(shape, 36)
}