import * as THREE from 'three'
import { GOLD } from './palette'
import { createDustField } from './atmosphere'

export function createProjectionBeam() {
  const group = new THREE.Group()
  const geometry = new THREE.ConeGeometry(3.55, 10.3, 64, 1, true)
  const material = new THREE.MeshBasicMaterial({
    color: 0xf4c76f,
    transparent: true,
    opacity: 0.028,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  const beam = new THREE.Mesh(geometry, material)
  beam.rotation.x = -Math.PI / 2
  beam.position.set(0, 2.25, -4.05)
  beam.scale.x = 0.86
  beam.scale.z = 0.46
  group.add(beam)

  const dust = createDustField(260, 3.2, 7.5, GOLD)
  dust.position.set(0, 2.45, -4.8)
  group.add(dust)

  return {
    group,
    update(elapsed) {
      dust.rotation.z = elapsed * 0.035
      dust.material.opacity = 0.14 + Math.sin(elapsed * 0.8) * 0.025
    }
  }
}