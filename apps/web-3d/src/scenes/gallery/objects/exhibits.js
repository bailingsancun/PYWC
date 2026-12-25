import * as THREE from 'three'
import { CYAN, GOLD } from './palette'
import { createArchedDoorGeometry, createDoorLeaf } from './exhibitDoor'
import { createDigitalRainPortal } from './digitalRainPortal'
import { getExhibitStatus } from './exhibitStatus'
import { createDoorSignTexture, createExhibitTexture } from './exhibitTextures'

export function createExhibits(layout, materials) {
  const group = new THREE.Group()
  const pickTargets = []
  const sectionMap = new Map()

  layout.forEach((section) => {
    const displayStatus = getExhibitStatus(section)
    const exhibitState = {
      ...section,
      displayStatus,
      doorOpen: false,
      statusText: displayStatus.signLabel
    }
    const item = new THREE.Group()
    item.position.fromArray(exhibitState.position)
    item.rotation.y = exhibitState.rotationY
    item.userData.section = exhibitState
    item.userData.openProgress = 0

    const gateMaterial = exhibitState.index % 2
      ? materials.darkWood
      : materials.lacquer
    const glowColor = exhibitState.index % 2 ? CYAN : GOLD
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })

    const threshold = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.12, 0.34), gateMaterial)
    threshold.position.set(0, -1.18, 0.02)
    item.add(threshold)

    const floorHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1.22, 72),
      glowMaterial.clone()
    )
    floorHalo.position.y = -1.1
    floorHalo.position.z = 0.04
    floorHalo.rotation.x = -Math.PI / 2
    item.add(floorHalo)

    const calibration = createDoorCalibration(glowColor)
    item.add(calibration)

    const doorfrontDevice = createDoorfrontDevice(exhibitState, glowColor)
    item.add(doorfrontDevice)

    const portal = createDigitalRainPortal(exhibitState)
    portal.mesh.position.set(0, 0.34, -0.055)
    item.add(portal.mesh)

    const preview = createPortalPreview(exhibitState, glowColor)
    item.add(preview)

    const glowEdges = []
    ;[-1, 1].forEach((side) => {
      const column = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.35, 0.25), gateMaterial)
      column.position.set(side * 1.08, 0.43, 0)
      item.add(column)

      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 3.18, 0.035), glowMaterial.clone())
      edge.position.set(side * 0.94, 0.45, 0.13)
      item.add(edge)
      glowEdges.push(edge)
    })

    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.08, 14, 96, Math.PI), gateMaterial)
    arch.position.set(0, 2.02, 0)
    arch.rotation.z = 0
    item.add(arch)

    const archGlow = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.012, 8, 96, Math.PI), glowMaterial.clone())
    archGlow.position.set(0, 2.02, 0.13)
    item.add(archGlow)

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 0.36),
      new THREE.MeshBasicMaterial({
        map: createDoorSignTexture(exhibitState),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide
      })
    )
    sign.position.set(0, 2.62, 0.12)
    item.add(sign)

    const closedPlate = new THREE.Mesh(
      createArchedDoorGeometry(1.84, 3.28, 0.92),
      new THREE.MeshStandardMaterial({
        color: 0x180d07,
        roughness: 0.72,
        metalness: 0.12,
        emissive: 0x080302,
        emissiveIntensity: 0.05,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92
      })
    )
    closedPlate.position.set(0, -1.26, 0.035)
    item.add(closedPlate)

    const doorLeaves = new THREE.Group()
    const leftDoor = createDoorLeaf(-1, gateMaterial)
    const rightDoor = createDoorLeaf(1, gateMaterial)
    doorLeaves.add(leftDoor.pivot, rightDoor.pivot)
    item.add(doorLeaves)

    const backGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 3.34),
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    )
    backGlow.position.set(0, 0.34, -0.03)
    item.add(backGlow)

    item.userData.leftDoor = leftDoor.pivot
    item.userData.rightDoor = rightDoor.pivot
    item.userData.closedPlate = closedPlate
    item.userData.portal = portal
    item.userData.backGlow = backGlow
    item.userData.floorHalo = floorHalo
    item.userData.sign = sign
    item.userData.archGlow = archGlow
    item.userData.calibration = calibration
    item.userData.doorfrontDevice = doorfrontDevice
    item.userData.preview = preview
    item.userData.glowEdges = glowEdges

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 3.8, 0.42),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    )
    hit.position.y = 0.45
    hit.userData.section = exhibitState
    hit.userData.interactionType = 'door'
    hit.userData.root = item
    item.add(hit)
    pickTargets.push(hit)

    const portalHit = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 3.28),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
    portalHit.position.set(0, 0.34, -0.12)
    portalHit.userData.section = exhibitState
    portalHit.userData.interactionType = 'portal'
    portalHit.userData.root = item
    item.add(portalHit)
    pickTargets.push(portalHit)

    sectionMap.set(exhibitState.id, {
      item,
      section: exhibitState
    })
    group.add(item)
  })

  return {
    group,
    pickTargets,
    toggle(sectionId) {
      const entry = sectionMap.get(sectionId)
      if (!entry) return null
      entry.section.doorOpen = !entry.section.doorOpen
      return entry.section
    },
    getState(sectionId) {
      return sectionMap.get(sectionId)?.section ?? null
    },
    update(elapsed, activeId) {
      group.children.forEach((item, index) => {
        const active = item.userData.section.id === activeId
        const status = item.userData.section.displayStatus || getExhibitStatus(item.userData.section)
        const statusGlow = status.glowScale ?? 0.68
        const statusDoorOpacity = status.doorOpacity ?? 0.68
        const statusPortalIntensity = status.portalIntensity ?? 0.62
        const targetOpen = item.userData.section.doorOpen ? 1 : 0
        item.userData.openProgress = THREE.MathUtils.lerp(item.userData.openProgress, targetOpen, 0.08)
        const open = item.userData.openProgress

        item.position.y = Math.sin(elapsed * 0.75 + index) * 0.018
        item.scale.setScalar(THREE.MathUtils.lerp(item.scale.x, active ? 1.025 + statusGlow * 0.022 : 1, 0.08))
        item.userData.leftDoor.rotation.y = -open * Math.PI * 0.58
        item.userData.rightDoor.rotation.y = open * Math.PI * 0.58
        item.userData.closedPlate.material.opacity = THREE.MathUtils.lerp(0.92 * statusDoorOpacity, 0, open)
        item.userData.closedPlate.visible = open < 0.94
        item.userData.portal.mesh.visible = open > 0.02
        item.userData.portal.mesh.material.opacity = THREE.MathUtils.lerp(0, 0.96 * statusPortalIntensity, open)
        if (open > 0.02) {
          item.userData.portal.update(elapsed, (active ? 1 : 0.72) * statusPortalIntensity, open, active)
        }
        item.userData.backGlow.material.opacity = THREE.MathUtils.lerp(
          item.userData.backGlow.material.opacity,
          active ? (0.11 + statusGlow * 0.09) + open * 0.14 : 0.035 + statusGlow * 0.035 + open * 0.1,
          0.08
        )
        item.userData.floorHalo.material.opacity = THREE.MathUtils.lerp(
          item.userData.floorHalo.material.opacity,
          active ? (0.16 + statusGlow * 0.18) + open * 0.12 : 0.055 + statusGlow * 0.085 + open * 0.07,
          0.08
        )
        item.userData.floorHalo.scale.setScalar(
          THREE.MathUtils.lerp(item.userData.floorHalo.scale.x, active ? 1.04 + statusGlow * 0.12 : 1 + open * 0.08, 0.08)
        )
        item.userData.sign.material.opacity = THREE.MathUtils.lerp(
          item.userData.sign.material.opacity,
          active ? 1 : 0.84,
          0.08
        )
        item.userData.archGlow.material.opacity = THREE.MathUtils.lerp(
          item.userData.archGlow.material.opacity,
          active ? (0.2 + statusGlow * 0.2) + Math.sin(elapsed * 3.2 + index) * 0.08 + open * 0.18 : 0.06 + statusGlow * 0.08 + open * 0.1,
          0.08
        )
        item.userData.archGlow.scale.setScalar(
          THREE.MathUtils.lerp(item.userData.archGlow.scale.x, active ? 1.04 : 1, 0.08)
        )
        item.userData.glowEdges.forEach((edge, edgeIndex) => {
          edge.material.opacity = THREE.MathUtils.lerp(
            edge.material.opacity,
            active ? 0.16 + statusGlow * 0.16 + edgeIndex * 0.04 + open * 0.18 : 0.045 + statusGlow * 0.055 + open * 0.09,
            0.08
          )
          edge.scale.y = THREE.MathUtils.lerp(
            edge.scale.y,
            active ? 1.04 + Math.sin(elapsed * 2.6 + edgeIndex) * 0.03 : 1,
            0.08
          )
        })
        item.userData.calibration.userData.update?.(elapsed, active, open, statusGlow)
        item.userData.doorfrontDevice.userData.update?.(elapsed, active, open, statusGlow)
        item.userData.preview.userData.update?.(elapsed, active, open, statusGlow)
      })
    }
  }
}

function createPortalPreview(section, glowColor) {
  const group = new THREE.Group()
  group.position.set(0, 0.32, -0.22)
  group.visible = false

  const preview = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.64),
    new THREE.MeshBasicMaterial({
      map: createExhibitTexture(section),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  preview.position.y = 0.24
  group.add(preview)

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 0.82),
    new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  )
  glow.position.set(0, 0.24, -0.018)
  group.add(glow)

  const railMaterial = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const rails = []
  ;[-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 1.02), railMaterial.clone())
    rail.position.set(side * 0.92, 0.24, 0.018)
    group.add(rail)
    rails.push(rail)
  })

  const ticks = []
  for (let i = 0; i < 5; i += 1) {
    const tick = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.018),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? CYAN : GOLD,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    )
    tick.position.set(-0.52 + i * 0.26, -0.34, 0.026)
    group.add(tick)
    ticks.push(tick)
  }

  group.userData.update = (elapsed, active, open, statusGlow = 0.68) => {
    const visibility = THREE.MathUtils.smoothstep(open, 0.08, 0.92)
    group.visible = visibility > 0.01
    const activeGlow = active ? 1 : 0
    const pulse = 0.5 + Math.sin(elapsed * 2.1) * 0.5
    preview.material.opacity = THREE.MathUtils.lerp(
      preview.material.opacity,
      visibility * (0.5 + statusGlow * 0.28 + activeGlow * 0.16),
      0.08
    )
    preview.position.y = THREE.MathUtils.lerp(preview.position.y, 0.2 + visibility * 0.16, 0.08)
    preview.scale.setScalar(THREE.MathUtils.lerp(preview.scale.x, 0.88 + visibility * 0.18 + activeGlow * 0.04, 0.08))
    glow.material.opacity = THREE.MathUtils.lerp(
      glow.material.opacity,
      visibility * (0.04 + statusGlow * 0.08 + activeGlow * 0.08 + pulse * 0.035),
      0.08
    )
    rails.forEach((rail, index) => {
      rail.material.opacity = THREE.MathUtils.lerp(
        rail.material.opacity,
        visibility * (0.08 + statusGlow * 0.14 + activeGlow * 0.12),
        0.08
      )
      rail.scale.y = THREE.MathUtils.lerp(rail.scale.y, 0.72 + visibility * 0.36 + pulse * 0.06, 0.08)
      rail.position.x = (index ? 1 : -1) * (0.8 + visibility * 0.12)
    })
    ticks.forEach((tick, index) => {
      const offset = THREE.MathUtils.smoothstep(visibility, 0.12 + index * 0.05, 0.5 + index * 0.05)
      tick.material.opacity = THREE.MathUtils.lerp(
        tick.material.opacity,
        offset * (0.12 + activeGlow * 0.18 + statusGlow * 0.1),
        0.08
      )
      tick.scale.x = THREE.MathUtils.lerp(tick.scale.x, 0.62 + offset * 0.48, 0.08)
    })
  }

  return group
}

function createDoorfrontDevice(section, glowColor) {
  const group = new THREE.Group()
  group.position.set(0, -1.04, 0.34)
  const motif = getDoorfrontMotif(section.id)
  const accent = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const cool = accent.clone()
  cool.color.setHex(CYAN)
  const warm = accent.clone()
  warm.color.setHex(GOLD)

  if (motif === 'origin') {
    const timeline = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.025), warm.clone())
    timeline.rotation.x = -Math.PI / 2
    group.add(timeline)
    ;[-0.52, 0, 0.52].forEach((x, index) => {
      const node = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.115, 40), index % 2 ? cool.clone() : warm.clone())
      node.position.set(x, 0.012, 0)
      node.rotation.x = -Math.PI / 2
      group.add(node)
    })
  } else if (motif === 'regions') {
    ;[0.38, 0.62, 0.86].forEach((radius, index) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.012, 80), index % 2 ? cool.clone() : warm.clone())
      ring.rotation.x = -Math.PI / 2
      group.add(ring)
    })
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), i % 2 ? cool.clone() : warm.clone())
      dot.position.set(Math.cos(angle) * 0.72, 0.018, Math.sin(angle) * 0.72)
      dot.rotation.x = -Math.PI / 2
      group.add(dot)
    }
  } else if (motif === 'craft') {
    for (let i = -2; i <= 2; i += 1) {
      const cut = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.018), i % 2 ? cool.clone() : warm.clone())
      cut.position.set(0, 0.012, i * 0.14)
      cut.rotation.x = -Math.PI / 2
      cut.rotation.z = -0.46
      group.add(cut)
    }
  } else if (motif === 'characters') {
    ;[-0.42, 0, 0.42].forEach((x, index) => {
      const silhouette = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.5), index % 2 ? cool.clone() : warm.clone())
      silhouette.position.set(x, 0.28, 0)
      silhouette.rotation.y = Math.sin(index) * 0.16
      group.add(silhouette)
    })
  } else if (motif === 'heritage') {
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), (row + col) % 2 ? cool.clone() : warm.clone())
        tile.position.set(-0.34 + col * 0.34, 0.018, -0.12 + row * 0.24)
        tile.rotation.x = -Math.PI / 2
        group.add(tile)
      }
    }
  } else {
    for (let x = -2; x <= 2; x += 1) {
      for (let z = -1; z <= 1; z += 1) {
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.08), (x + z) % 2 ? cool.clone() : warm.clone())
        cell.position.set(x * 0.18, 0.018, z * 0.18)
        group.add(cell)
      }
    }
  }

  group.userData.update = (elapsed, active, open, statusGlow = 0.68) => {
    const wake = active ? 1 : 0
    const targetScale = 1 + wake * 0.12 + open * 0.08
    group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, targetScale, 0.08))
    group.children.forEach((child, index) => {
      child.material.opacity = THREE.MathUtils.lerp(
        child.material.opacity,
        (0.05 + statusGlow * 0.08 + wake * 0.22 + open * 0.1) + Math.sin(elapsed * 1.6 + index) * 0.025,
        0.08
      )
      child.rotation.z += (index % 2 ? -1 : 1) * (0.001 + wake * 0.002)
    })
  }

  return group
}

function getDoorfrontMotif(sectionId = '') {
  if (sectionId === 'origin') return 'origin'
  if (sectionId === 'regions') return 'regions'
  if (sectionId === 'craft') return 'craft'
  if (sectionId === 'characters') return 'characters'
  if (sectionId === 'heritage') return 'heritage'
  return 'ai-lab'
}

function createDoorCalibration(glowColor) {
  const group = new THREE.Group()
  const baseMaterial = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  })

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.34, 1.38, 96), baseMaterial.clone())
  outerRing.position.set(0, -1.095, 0.045)
  outerRing.rotation.x = -Math.PI / 2
  outerRing.userData.baseOpacity = 0.34
  group.add(outerRing)

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.49, 72), baseMaterial.clone())
  innerRing.position.set(0, -1.092, 0.045)
  innerRing.rotation.x = -Math.PI / 2
  innerRing.userData.baseOpacity = 0.24
  group.add(innerRing)

  ;[-0.72, 0, 0.72].forEach((x, index) => {
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 2.38), baseMaterial.clone())
    guide.position.set(x, -1.088, 0.045)
    guide.rotation.x = -Math.PI / 2
    guide.userData.baseOpacity = index === 1 ? 0.18 : 0.12
    group.add(guide)
  })

  ;[-1, 1].forEach((side) => {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.86), baseMaterial.clone())
    tick.position.set(side * 1.02, 0.38, 0.16)
    tick.userData.baseOpacity = 0.16
    group.add(tick)
  })

  group.userData.update = (elapsed, active, open, statusGlow = 0.68) => {
    const wake = active ? 1 : 0
    const openGlow = THREE.MathUtils.clamp(open, 0, 1)
    const pulse = 0.5 + Math.sin(elapsed * 3.1) * 0.5
    group.children.forEach((child, index) => {
      const baseOpacity = child.userData.baseOpacity ?? 0.18
      child.material.opacity = THREE.MathUtils.lerp(
        child.material.opacity,
        baseOpacity * statusGlow * (0.24 + openGlow * 0.46 + wake * (0.55 + pulse * 0.32)),
        0.08
      )
      if (index < 2) {
        child.rotation.z += (index === 0 ? 1 : -1) * (0.002 + wake * 0.003)
        child.scale.setScalar(
          THREE.MathUtils.lerp(child.scale.x, 1 + openGlow * 0.1 + wake * pulse * 0.05, 0.08)
        )
      } else if (index < 5) {
        child.scale.y = THREE.MathUtils.lerp(child.scale.y, 0.82 + openGlow * 0.2 + wake * 0.18, 0.08)
      } else {
        child.scale.y = THREE.MathUtils.lerp(child.scale.y, 0.8 + openGlow * 0.24 + wake * pulse * 0.18, 0.08)
      }
    })
  }

  return group
}
