import * as THREE from 'three'
import { CYAN, GOLD } from './palette'
import {
  createAgedSurfaceTexture,
  createCeilingTexture,
  createFloorTexture,
  createWallTexture
} from './surfaceTextures'

export function createGalleryMaterials() {
  const floorTexture = createFloorTexture()
  floorTexture.wrapS = THREE.RepeatWrapping
  floorTexture.wrapT = THREE.RepeatWrapping
  floorTexture.repeat.set(3.2, 4.8)

  const wallTexture = createWallTexture()
  wallTexture.wrapS = THREE.RepeatWrapping
  wallTexture.wrapT = THREE.RepeatWrapping
  wallTexture.repeat.set(2.2, 1.35)

  const ceilingTexture = createCeilingTexture()
  ceilingTexture.wrapS = THREE.RepeatWrapping
  ceilingTexture.wrapT = THREE.RepeatWrapping
  ceilingTexture.repeat.set(3.2, 4.6)

  const darkWoodTexture = createAgedSurfaceTexture('wood')
  darkWoodTexture.wrapS = THREE.RepeatWrapping
  darkWoodTexture.wrapT = THREE.RepeatWrapping
  darkWoodTexture.repeat.set(1.6, 1.6)

  const lacquerTexture = createAgedSurfaceTexture('lacquer')
  lacquerTexture.wrapS = THREE.RepeatWrapping
  lacquerTexture.wrapT = THREE.RepeatWrapping
  lacquerTexture.repeat.set(1.2, 1.2)

  const projectorTexture = createAgedSurfaceTexture('metal')
  projectorTexture.wrapS = THREE.RepeatWrapping
  projectorTexture.wrapT = THREE.RepeatWrapping
  projectorTexture.repeat.set(1.1, 1.1)

  return {
    floor: new THREE.MeshStandardMaterial({
      map: floorTexture,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.015
    }),
    wall: new THREE.MeshStandardMaterial({
      map: wallTexture,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.006
    }),
    ceiling: new THREE.MeshStandardMaterial({
      map: ceilingTexture,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: darkWoodTexture,
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.08,
      emissive: 0x120806,
      emissiveIntensity: 0.055
    }),
    lacquer: new THREE.MeshStandardMaterial({
      map: lacquerTexture,
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.24,
      emissive: 0x170402,
      emissiveIntensity: 0.12
    }),
    line: new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    warmLine: new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdaf9ff,
      transparent: true,
      opacity: 0.18,
      roughness: 0.42,
      metalness: 0.08,
      transmission: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    projector: new THREE.MeshStandardMaterial({
      map: projectorTexture,
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.48,
      emissive: 0x060403,
      emissiveIntensity: 0.035
    }),
    shadow: new THREE.MeshBasicMaterial({
      color: 0x030405,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  }
}

