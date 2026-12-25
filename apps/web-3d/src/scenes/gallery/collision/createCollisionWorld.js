import * as THREE from 'three'

export function createCollisionWorld({ bounds, obstacles = [], boxes = [] }) {
  const working = new THREE.Vector3()

  function resolve(position, radius = 0) {
    const safeRadius = Number.isFinite(radius) ? Math.max(0, radius) : 0
    working.copy(position)
    working.x = THREE.MathUtils.clamp(working.x, bounds.minX + safeRadius, bounds.maxX - safeRadius)
    working.z = THREE.MathUtils.clamp(working.z, bounds.minZ + safeRadius, bounds.maxZ - safeRadius)

    obstacles.forEach((obstacle) => {
      const dx = working.x - obstacle.x
      const dz = working.z - obstacle.z
      const distance = Math.hypot(dx, dz)
      const obstacleRadius = (Number.isFinite(obstacle.radius) ? obstacle.radius : 0) + safeRadius

      if (distance > 0.0001 && distance < obstacleRadius) {
        const push = (obstacleRadius - distance) / distance
        working.x += dx * push
        working.z += dz * push
      }
    })

    boxes.forEach((box) => {
      const minX = finiteOr(box.minX, finiteOr(box.x, 0) - finiteOr(box.width, 0) / 2) - safeRadius
      const maxX = finiteOr(box.maxX, finiteOr(box.x, 0) + finiteOr(box.width, 0) / 2) + safeRadius
      const minZ = finiteOr(box.minZ, finiteOr(box.z, 0) - finiteOr(box.depth, 0) / 2) - safeRadius
      const maxZ = finiteOr(box.maxZ, finiteOr(box.z, 0) + finiteOr(box.depth, 0) / 2) + safeRadius

      if (working.x <= minX || working.x >= maxX || working.z <= minZ || working.z >= maxZ) return

      const pushLeft = Math.abs(working.x - minX)
      const pushRight = Math.abs(maxX - working.x)
      const pushTop = Math.abs(working.z - minZ)
      const pushBottom = Math.abs(maxZ - working.z)
      const push = Math.min(pushLeft, pushRight, pushTop, pushBottom)

      if (push === pushLeft) working.x = minX
      else if (push === pushRight) working.x = maxX
      else if (push === pushTop) working.z = minZ
      else working.z = maxZ
    })

    return working.clone()
  }

  return {
    resolve
  }
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}
