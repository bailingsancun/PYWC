import * as THREE from 'three'
import { createWallReliefTexture } from './wallReliefTextures'

export function createHallShell(materials, { wallMaterials = [] } = {}) {
  const group = new THREE.Group()
  const wallPanels = []

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 24.2, 16, 24), materials.floor)
  floor.rotation.x = -Math.PI / 2
  floor.position.z = -2
  group.add(floor)

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16.4, 5.8, 0.24), materials.wall)
  backWall.position.set(0, 2.9, -12.16)
  group.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.8, 24.2), materials.wall)
  leftWall.position.set(-8.08, 2.9, -2)
  group.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.8, 24.2), materials.wall)
  rightWall.position.x = 7.9
  rightWall.position.y = 2.9
  rightWall.position.z = -2
  group.add(rightWall)

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 24.2, 16, 24), materials.ceiling)
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 5.72, -2)
  group.add(ceiling)

  const seamMaterial = new THREE.MeshBasicMaterial({
    color: 0x2b1609,
    transparent: true,
    opacity: 0.38,
    depthWrite: false
  })
  for (let i = 0; i < 13; i += 1) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 24.05), seamMaterial)
    seam.position.set(-7.2 + i * 1.2, 0.018, -2)
    group.add(seam)
  }

  const baseboardMaterial = materials.darkWood
  ;[
    [0, 0.28, -12.02, 16.2, 0.3, 0.18],
    [-7.92, 0.28, -2, 0.18, 0.3, 23.8],
    [7.92, 0.28, -2, 0.18, 0.3, 23.8]
  ].forEach(([x, y, z, width, height, depth]) => {
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), baseboardMaterial)
    baseboard.position.set(x, y, z)
    group.add(baseboard)
  })

  const corniceMaterial = materials.darkWood
  ;[
    [0, 5.52, -12.02, 16.2, 0.18, 0.22],
    [-7.92, 5.52, -2, 0.22, 0.18, 23.8],
    [7.92, 5.52, -2, 0.22, 0.18, 23.8]
  ].forEach(([x, y, z, width, height, depth]) => {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), corniceMaterial)
    cornice.position.set(x, y, z)
    group.add(cornice)
  })

  for (let i = 0; i < 7; i += 1) {
    const z = 7.4 - i * 3.15
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.28, 0.2), materials.darkWood)
    beam.position.set(0, 5.46, z)
    group.add(beam)
  }

  for (let i = 0; i < 6; i += 1) {
    const x = -6.8 + i * 2.72
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 23.8), materials.darkWood)
    beam.position.set(x, 5.5, -2)
    group.add(beam)
  }

  const aisleRailMaterial = new THREE.MeshBasicMaterial({
    color: 0x8a5b24,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  })
  ;[-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 17.5), aisleRailMaterial)
    rail.position.set(side * 2.38, 0.08, -1.2)
    group.add(rail)

    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 17.6), materials.darkWood)
    lowWall.position.set(side * 6.86, 0.36, -2.2)
    group.add(lowWall)
  })

  ;[-1, 1].forEach((side) => {
    for (let i = 0; i < 4; i += 1) {
      const cardIndex = i + (side > 0 ? 4 : 0)
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 1.28),
        new THREE.MeshBasicMaterial({
          map: createWallReliefTexture(cardIndex, wallMaterials[cardIndex]),
          transparent: true,
          opacity: wallMaterials[cardIndex] ? 0.46 : 0.18,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      )
      panel.position.set(side * 7.78, 2.25, 5.1 - i * 4.15)
      panel.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      wallPanels.push({ panel, index: cardIndex })
      group.add(panel)
    }
  })

  group.userData.setWallMaterials = (items = []) => {
    wallPanels.forEach(({ panel, index }) => {
      const previousMap = panel.material.map
      panel.material.map = createWallReliefTexture(index, items[index])
      panel.material.opacity = items[index] ? 0.46 : 0.18
      panel.material.needsUpdate = true
      previousMap?.dispose?.()
    })
  }

  return group
}

