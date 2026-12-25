export function resizeHallViewport(renderer, camera, container) {
  const rect = container?.getBoundingClientRect?.() || {}
  const width = Math.max(Math.round(rect.width || container?.clientWidth || window.innerWidth || 1), 1)
  const height = Math.max(Math.round(rect.height || container?.clientHeight || window.innerHeight || 1), 1)

  renderer.setSize(width, height)

  if (camera) {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  return { width, height }
}
