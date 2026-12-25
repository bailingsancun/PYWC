import * as THREE from 'three'
import { getExhibitStatus } from './exhibitStatus'
import { CYAN, GOLD } from './palette'

const STREAM_CHARS = '01CLOUDSHADOWSTAGEFIELDPROJECTIONPUPPETARCHIVE'
const PORTAL_FRAME_RATE = 1 / 24

export function createDigitalRainPortal(section) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 1440
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace

  const primaryColor = Number(section.index) % 2 ? CYAN : GOLD
  const secondaryColor = Number(section.index) % 2 ? GOLD : CYAN
  const primary = colorToRgb(primaryColor)
  const secondary = colorToRgb(secondaryColor)
  const displayStatus = getExhibitStatus(section)
  const motif = getPortalMotif(section)
  const densityScale = THREE.MathUtils.clamp(displayStatus.portalIntensity ?? 0.7, 0.58, 1)
  const sectionSeed = getSectionSeed(section)
  const layers = [
    createRainLayer(Math.round(48 * densityScale), 16, 1.05, 0.26, canvas, primary, sectionSeed + 11),
    createRainLayer(Math.round(70 * densityScale), 20, 1.72, 0.52, canvas, secondary, sectionSeed + 37),
    createRainLayer(Math.round(36 * densityScale), 28, 2.35, 0.78, canvas, primary, sectionSeed + 73)
  ]
  let lastElapsed = 0
  let lastDrawElapsed = -Infinity

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.76, 3.38),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  mesh.visible = false

  function update(elapsed, intensity = 1, open = 1, active = false) {
    if (elapsed !== 0 && elapsed - lastDrawElapsed < PORTAL_FRAME_RATE) return
    const delta = Math.min(Math.max(elapsed - lastElapsed, 0.016), 0.06)
    lastElapsed = elapsed
    lastDrawElapsed = elapsed
    const gatePower = THREE.MathUtils.clamp(open, 0, 1)
    const pulse = 0.5 + Math.sin(elapsed * 2.2) * 0.5

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = 'rgba(2,4,5,0.34)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    layers.forEach((layer) => {
      ctx.font = `${layer.fontSize}px "Cascadia Mono", Consolas, monospace`
      layer.drops.forEach((drop) => {
        drop.y += drop.speed * delta * 60 * (0.7 + gatePower * 0.45)
        if (drop.y > canvas.height + 110) {
          drop.resetCount += 1
          drop.y = -seededUnit(drop.index + drop.resetCount * 131, drop.seedSalt + 41.73) * canvas.height * 0.58
        }
        const charFrame = Math.floor(elapsed * 18 + drop.seed * 11 + drop.y / Math.max(layer.fontSize, 1))
        const charIndex = Math.abs(charFrame + drop.index * 7) % motif.streamChars.length
        const char = motif.streamChars[charIndex]
        const vertical = THREE.MathUtils.clamp(drop.y / canvas.height, 0, 1)
        const alpha = (0.16 + vertical * 0.68) * layer.alpha * intensity * (0.5 + gatePower * 0.5)
        ctx.fillStyle = `rgba(${layer.rgb},${alpha.toFixed(3)})`
        ctx.shadowColor = `rgba(${layer.rgb},0.72)`
        ctx.shadowBlur = layer.blur
        ctx.fillText(char, drop.x, drop.y)
        ctx.shadowBlur = 0

        for (let i = 1; i <= 3; i += 1) {
          ctx.fillStyle = `rgba(${layer.rgb},${(alpha / (i * 4)).toFixed(3)})`
          ctx.fillText(char, drop.x, drop.y - i * layer.fontSize * 0.86)
        }
      })
    })
    ctx.restore()

    drawCalibrationField(ctx, canvas, primary, secondary, elapsed, intensity, gatePower, active, pulse)
    drawPortalMotif(ctx, canvas, section, motif, primary, secondary, elapsed, intensity, gatePower, active)
    drawPortalStatus(ctx, canvas, section, primary, secondary, displayStatus, active, pulse)
    texture.needsUpdate = true
  }

  update(0, 1, 1, false)
  return { mesh, update }
}

function drawCalibrationField(ctx, canvas, primary, secondary, elapsed, intensity, open, active, pulse) {
  const centerX = canvas.width / 2
  const centerY = canvas.height / 2
  const ringAlpha = (0.28 + pulse * 0.26 + (active ? 0.18 : 0)) * intensity * open

  const fade = ctx.createLinearGradient(0, 0, 0, canvas.height)
  fade.addColorStop(0, 'rgba(0,0,0,0.68)')
  fade.addColorStop(0.36, 'rgba(0,0,0,0.08)')
  fade.addColorStop(1, `rgba(${primary},0.12)`)
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.translate(centerX, centerY)
  ctx.rotate(Math.sin(elapsed * 0.35) * 0.06)

  ;[168, 236, 312].forEach((radius, index) => {
    ctx.beginPath()
    ctx.strokeStyle = `rgba(${index % 2 ? secondary : primary},${(ringAlpha / (index + 1)).toFixed(3)})`
    ctx.lineWidth = index === 0 ? 5 : 2
    ctx.setLineDash(index === 2 ? [18, 18] : [54, 28])
    ctx.lineDashOffset = -elapsed * (22 + index * 18)
    ctx.ellipse(0, 0, radius * 0.88, radius, -0.12, 0, Math.PI * 2)
    ctx.stroke()
  })
  ctx.setLineDash([])

  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + elapsed * 0.12
    const inner = 108
    const outer = 354
    ctx.beginPath()
    ctx.strokeStyle = `rgba(${i % 2 ? secondary : primary},${(0.11 + active * 0.06).toFixed(3)})`
    ctx.lineWidth = 2
    ctx.moveTo(Math.cos(angle) * inner * 0.82, Math.sin(angle) * inner)
    ctx.lineTo(Math.cos(angle) * outer * 0.82, Math.sin(angle) * outer)
    ctx.stroke()
  }

  const scanY = ((elapsed * 165) % (canvas.height + 220)) - canvas.height / 2 - 110
  const scan = ctx.createLinearGradient(0, scanY - 120, 0, scanY + 120)
  scan.addColorStop(0, 'rgba(255,255,255,0)')
  scan.addColorStop(0.5, `rgba(${secondary},${(0.2 + active * 0.1).toFixed(3)})`)
  scan.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = scan
  ctx.fillRect(-canvas.width / 2, scanY - 120, canvas.width, 240)
  ctx.restore()
}

function drawPortalMotif(ctx, canvas, section, motif, primary, secondary, elapsed, intensity, open, active) {
  const centerX = canvas.width / 2
  const centerY = canvas.height / 2 + 76
  const alpha = (0.16 + (active ? 0.14 : 0.04)) * intensity * open

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.translate(centerX, centerY)
  ctx.strokeStyle = `rgba(${motif.accent === 'secondary' ? secondary : primary},${alpha.toFixed(3)})`
  ctx.fillStyle = `rgba(${motif.accent === 'secondary' ? secondary : primary},${(alpha * 0.62).toFixed(3)})`
  ctx.lineWidth = active ? 4 : 3
  ctx.shadowColor = `rgba(${secondary},0.28)`
  ctx.shadowBlur = active ? 22 : 12

  if (motif.type === 'origin') {
    ctx.beginPath()
    ctx.moveTo(-170, -132)
    ctx.bezierCurveTo(-82, -96, -86, 38, -18, 72)
    ctx.bezierCurveTo(48, 104, 104, 46, 166, 118)
    ctx.stroke()
    ;[-146, -58, 18, 98, 160].forEach((x, index) => {
      const y = -108 + index * 58 + Math.sin(elapsed * 1.1 + index) * 7
      ctx.beginPath()
      ctx.arc(x, y, 14 + index * 2, 0, Math.PI * 2)
      ctx.stroke()
    })
  } else if (motif.type === 'regions') {
    const points = [
      [-132, -96],
      [-36, -130],
      [92, -86],
      [146, 10],
      [54, 106],
      [-118, 88],
      [-166, -4]
    ]
    ctx.beginPath()
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.closePath()
    ctx.stroke()
    points.forEach(([x, y], index) => {
      ctx.beginPath()
      ctx.arc(x, y, active ? 10 + Math.sin(elapsed * 1.8 + index) * 2 : 8, 0, Math.PI * 2)
      ctx.fill()
    })
  } else if (motif.type === 'craft') {
    for (let i = -4; i <= 4; i += 1) {
      ctx.beginPath()
      ctx.moveTo(-190, i * 34)
      ctx.lineTo(190, i * 34 - 90)
      ctx.stroke()
    }
    ctx.strokeRect(-142, -96, 284, 196)
    ctx.beginPath()
    ctx.arc(0, 0, 72 + Math.sin(elapsed * 1.2) * 5, 0, Math.PI * 2)
    ctx.stroke()
  } else if (motif.type === 'characters') {
    for (let i = 0; i < 5; i += 1) {
      const x = -136 + i * 68
      const y = Math.sin(elapsed * 1.2 + i) * 12
      ctx.beginPath()
      ctx.ellipse(x, y - 42, 20, 30, Math.sin(i) * 0.18, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(x - 28, y + 76)
      ctx.bezierCurveTo(x - 18, y - 12, x + 18, y - 12, x + 28, y + 76)
      ctx.closePath()
      ctx.stroke()
    }
  } else if (motif.type === 'heritage') {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        const x = -170 + col * 84
        const y = -116 + row * 70
        ctx.strokeRect(x, y, 58, 42)
        if ((row + col) % 2 === 0) {
          ctx.beginPath()
          ctx.moveTo(x + 8, y + 14)
          ctx.lineTo(x + 50, y + 14)
          ctx.stroke()
        }
      }
    }
  } else if (motif.type === 'ai-lab') {
    for (let x = -180; x <= 180; x += 60) {
      for (let y = -132; y <= 132; y += 44) {
        const pulse = 0.65 + Math.sin(elapsed * 2 + x * 0.02 + y * 0.03) * 0.35
        ctx.globalAlpha = THREE.MathUtils.clamp(alpha * pulse * 4.2, 0, 0.9)
        ctx.strokeRect(x - 11, y - 11, 22, 22)
      }
    }
    ctx.globalAlpha = 1
    ctx.rotate(elapsed * 0.14)
    ctx.strokeRect(-96, -96, 192, 192)
  } else {
    ctx.beginPath()
    ctx.arc(0, 0, 132, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.restore()
}

function drawPortalStatus(ctx, canvas, section, primary, secondary, displayStatus, active, pulse) {
  const centerX = canvas.width / 2
  const centerY = canvas.height / 2
  const status = displayStatus.portalLabel || 'HALL STANDBY'
  const subtitle = section.englishTitle || section.id || 'CLOUD SHADOW'
  const title = String(section.title || section.shortTitle || section.id || '').slice(0, 12)

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = `rgba(${primary},${(0.82 + pulse * 0.16).toFixed(3)})`
  ctx.shadowColor = `rgba(${primary},0.52)`
  ctx.shadowBlur = active ? 30 : 18
  ctx.font = '700 38px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(status, centerX, centerY - 54)
  ctx.shadowBlur = 0

  ctx.fillStyle = 'rgba(246,238,224,0.86)'
  ctx.font = '800 34px "Microsoft YaHei", sans-serif'
  ctx.fillText(title, centerX, centerY + 10)

  ctx.fillStyle = `rgba(${secondary},0.68)`
  ctx.font = '700 24px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(subtitle.toUpperCase().slice(0, 24), centerX, centerY + 60)
  ctx.restore()
}

function getPortalMotif(section = {}) {
  const id = section.id || ''
  const configs = {
    origin: {
      type: 'origin',
      streamChars: '01ORIGINSHADOWSTAGEHISTORY',
      accent: 'primary'
    },
    regions: {
      type: 'regions',
      streamChars: '01REGIONMAPSCHOOLNODE',
      accent: 'secondary'
    },
    craft: {
      type: 'craft',
      streamChars: '01CARVELEATHERCOLORCRAFT',
      accent: 'primary'
    },
    characters: {
      type: 'characters',
      streamChars: '01ROLEPUPPETMASKFIGURE',
      accent: 'secondary'
    },
    heritage: {
      type: 'heritage',
      streamChars: '01ARCHIVEHERITAGELINEAGE',
      accent: 'primary'
    },
    'ai-lab': {
      type: 'ai-lab',
      streamChars: '01AIGENERATEPROMPTMESH',
      accent: 'secondary'
    }
  }

  return configs[id] || {
    type: 'default',
    streamChars: STREAM_CHARS,
    accent: 'primary'
  }
}

function createRainLayer(count, fontSize, speed, alpha, canvas, rgb, sectionSeed = 1) {
  const seedSalt = sectionSeed + fontSize * 0.37 + speed * 1.91
  return {
    fontSize,
    alpha,
    rgb,
    blur: fontSize > 18 ? 12 : 7,
    drops: Array.from({ length: count }, (_, index) => ({
      index,
      x: (index / count) * canvas.width + seededUnit(index, seedSalt + 17.21) * 16,
      y: -seededUnit(index, seedSalt + 43.67) * canvas.height,
      speed: speed * (0.72 + seededUnit(index, seedSalt + 79.13) * 0.72),
      seed: seededUnit(index, seedSalt + 103.91),
      seedSalt,
      resetCount: 0
    }))
  }
}

function getSectionSeed(section = {}) {
  const source = `${section.id || ''}:${section.index || ''}:${section.title || ''}`
  let seed = 0
  for (let i = 0; i < source.length; i += 1) {
    seed += source.charCodeAt(i) * (i + 3)
  }
  return seed || 1
}

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * (salt + 1)) * 43758.5453
  return value - Math.floor(value)
}

function colorToRgb(hex) {
  const color = new THREE.Color(hex)
  return `${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)}`
}
