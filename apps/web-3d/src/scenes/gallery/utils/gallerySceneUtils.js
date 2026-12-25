export function configureGalleryShadows({ hall, projector, exhibits, entrance, centralStage }) {
  hall.traverse((child) => {
    if (child.isMesh && usesLightedMaterial(child.material)) {
      child.receiveShadow = true
    }
  })

  ;[projector, exhibits, entrance, centralStage].forEach((object) => {
    object.traverse((child) => {
      if (!child.isMesh || !usesLightedMaterial(child.material)) return
      child.castShadow = true
      child.receiveShadow = true
    })
  })
}

function usesLightedMaterial(material) {
  const materials = Array.isArray(material) ? material : [material]
  return materials.some((item) => item?.isMeshStandardMaterial || item?.isMeshPhysicalMaterial)
}

export function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose()
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      materials.forEach((material) => {
        material.userData.disposed = true
        Object.values(material).forEach((value) => {
          if (value && typeof value.dispose === 'function') value.dispose()
        })
        material.dispose()
      })
    }
  })
}
