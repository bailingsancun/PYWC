import * as THREE from 'three'

export function createGalleryLightRig(scene) {
  const ambient = new THREE.HemisphereLight(0xe4c996, 0x120806, 0.58)
  scene.add(ambient)

  const roomFill = new THREE.DirectionalLight(0xffdfaa, 0.62)
  roomFill.position.set(-3.2, 5.8, 4.8)
  scene.add(roomFill)

  const stageTarget = new THREE.Object3D()
  stageTarget.position.set(0, 0.58, -1.15)
  scene.add(stageTarget)

  const stageSpot = new THREE.SpotLight(0xffc978, 58, 14, Math.PI * 0.22, 0.76, 1.15)
  stageSpot.position.set(0, 5.35, 0.35)
  stageSpot.target = stageTarget
  stageSpot.castShadow = true
  stageSpot.shadow.mapSize.set(1024, 1024)
  stageSpot.shadow.bias = -0.00018
  stageSpot.shadow.camera.near = 0.5
  stageSpot.shadow.camera.far = 16
  scene.add(stageSpot, stageSpot.target)

  const screenTarget = new THREE.Object3D()
  screenTarget.position.set(0, 2.55, -11.1)
  scene.add(screenTarget)

  const screenWash = new THREE.SpotLight(0xf4c76f, 72, 18, Math.PI * 0.28, 0.82, 1.25)
  screenWash.position.set(0, 3.05, -5.2)
  screenWash.target = screenTarget
  scene.add(screenWash, screenWash.target)

  const screenBackLight = new THREE.PointLight(0xf4c76f, 24, 18, 1.62)
  screenBackLight.position.set(0, 3.15, -10.65)
  scene.add(screenBackLight)

  const projectorGlow = new THREE.PointLight(0xffc56f, 14, 8, 1.75)
  projectorGlow.position.set(0, 1.08, 0.78)
  scene.add(projectorGlow)

  const entranceGlow = new THREE.PointLight(0xf4b35e, 7, 12, 1.8)
  entranceGlow.position.set(0, 1.9, 6.9)
  scene.add(entranceGlow)

  const sideGlowA = new THREE.PointLight(0xb95c35, 5.8, 10, 1.9)
  sideGlowA.position.set(-6.35, 2.35, -3.4)
  scene.add(sideGlowA)

  const sideGlowB = new THREE.PointLight(0x73ddd4, 3.2, 8.5, 2)
  sideGlowB.position.set(6.2, 2.15, -4.8)
  scene.add(sideGlowB)

  return {
    update(elapsed) {
      const slowPulse = Math.sin(elapsed * 0.72)
      const filmPulse = Math.sin(elapsed * 2.4 + 0.8)
      stageSpot.intensity = 55 + slowPulse * 4
      screenWash.intensity = 66 + filmPulse * 5
      screenBackLight.intensity = 23 + filmPulse * 2.5
      projectorGlow.intensity = 13 + Math.sin(elapsed * 3.1) * 1.2
      sideGlowA.intensity = 5.2 + slowPulse * 0.7
      sideGlowB.intensity = 2.8 + Math.sin(elapsed * 0.55 + 1.4) * 0.45
    }
  }
}