import * as THREE from 'three'

function seededUnit(index, salt = 1) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}

export function drawNoiseGrain(ctx, width, height, count, alpha) {
  for (let i = 0; i < count; i += 1) {
    const light = seededUnit(i, 13.71) > 0.5
    ctx.fillStyle = light
      ? `rgba(255,244,210,${(seededUnit(i, 31.42) * alpha).toFixed(3)})`
      : `rgba(12,6,3,${(seededUnit(i, 47.18) * alpha).toFixed(3)})`
    const size = 0.7 + seededUnit(i, 59.87) * 1.4
    ctx.fillRect(seededUnit(i, 73.11) * width, seededUnit(i, 91.36) * height, size, size)
  }
}

function drawWoodGrain(ctx, x, y, width, height, tone = 1) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, width, height)
  ctx.clip()

  for (let i = 0; i < 28; i += 1) {
    const yy = y + (i / 28) * height + Math.sin(i * 1.37 + x * 0.05) * 10
    ctx.strokeStyle = `rgba(255,221,154,${(0.055 * tone + seededUnit(i + x, 14.2) * 0.045).toFixed(3)})`
    ctx.lineWidth = 0.7 + seededUnit(i + x, 28.3) * 1.1
    ctx.beginPath()
    ctx.moveTo(x + 8, yy)
    ctx.bezierCurveTo(
      x + width * 0.24,
      yy + Math.sin(i * 2.1) * 18,
      x + width * 0.68,
      yy - Math.cos(i * 1.7) * 16,
      x + width - 8,
      yy + Math.sin(i * 1.1) * 12
    )
    ctx.stroke()
  }

  for (let i = 0; i < 3; i += 1) {
    const seedBase = i + x * 0.37 + y * 0.13
    const knotX = x + 22 + seededUnit(seedBase, 41.5) * (width - 44)
    const knotY = y + 58 + seededUnit(seedBase, 67.9) * (height - 116)
    ctx.strokeStyle = `rgba(32,13,5,${(0.24 + seededUnit(seedBase, 81.4) * 0.16).toFixed(3)})`
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.ellipse(knotX, knotY, 10 + seededUnit(seedBase, 92.5) * 20, 4 + seededUnit(seedBase, 23.7) * 8, seededUnit(seedBase, 35.1) * Math.PI, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = `rgba(14,6,3,${(0.1 + seededUnit(seedBase, 51.8) * 0.08).toFixed(3)})`
    ctx.beginPath()
    ctx.ellipse(knotX, knotY, 5 + seededUnit(seedBase, 74.4) * 10, 2 + seededUnit(seedBase, 86.2) * 4, seededUnit(seedBase, 18.6) * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

export function drawAgedEdges(ctx, width, height, strength = 0.22) {
  const top = ctx.createLinearGradient(0, 0, 0, height)
  top.addColorStop(0, `rgba(12,5,2,${strength})`)
  top.addColorStop(0.16, 'rgba(12,5,2,0)')
  top.addColorStop(0.84, 'rgba(12,5,2,0)')
  top.addColorStop(1, `rgba(12,5,2,${strength * 0.88})`)
  ctx.fillStyle = top
  ctx.fillRect(0, 0, width, height)

  const side = ctx.createLinearGradient(0, 0, width, 0)
  side.addColorStop(0, `rgba(12,5,2,${strength * 0.7})`)
  side.addColorStop(0.12, 'rgba(12,5,2,0)')
  side.addColorStop(0.88, 'rgba(12,5,2,0)')
  side.addColorStop(1, `rgba(12,5,2,${strength * 0.7})`)
  ctx.fillStyle = side
  ctx.fillRect(0, 0, width, height)
}

export function createAgedSurfaceTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')

  const palettes = {
    wood: ['#241207', '#3e2110', '#6b3f1d', '#1a0b04'],
    lacquer: ['#190403', '#3a0805', '#5e160d', '#140202'],
    metal: ['#11100e', '#24231f', '#3c3932', '#080706']
  }
  const [dark, mid, light, edge] = palettes[type] ?? palettes.wood
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, dark)
  gradient.addColorStop(0.36, mid)
  gradient.addColorStop(0.62, light)
  gradient.addColorStop(1, edge)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  if (type === 'metal') {
    ctx.strokeStyle = 'rgba(255,230,180,0.08)'
    for (let y = 16; y < canvas.height; y += 15) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(canvas.width, y + Math.sin(y) * 4)
      ctx.stroke()
    }
  } else {
    drawWoodGrain(ctx, 0, 0, canvas.width, canvas.height, type === 'lacquer' ? 0.38 : 0.68)
  }

  ctx.strokeStyle = type === 'lacquer' ? 'rgba(244,199,111,0.16)' : 'rgba(246,211,150,0.1)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 28; i += 1) {
    const x = seededUnit(i, 21.3) * canvas.width
    const y = seededUnit(i, 68.7) * canvas.height
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 24 + seededUnit(i, 44.8) * 120, y + Math.sin(i) * 12)
    ctx.stroke()
  }

  drawNoiseGrain(ctx, canvas.width, canvas.height, 800, type === 'metal' ? 0.04 : 0.055)
  drawAgedEdges(ctx, canvas.width, canvas.height, type === 'lacquer' ? 0.28 : 0.22)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createFloorTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#4e2f18'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const plankWidth = 128
  for (let x = 0; x < 1024; x += plankWidth) {
    const tone = 0.88 + seededUnit(x, 11.4) * 0.28
    const plank = ctx.createLinearGradient(x, 0, x + plankWidth, 0)
    plank.addColorStop(0, tone > 1 ? '#3b1f0f' : '#2c170b')
    plank.addColorStop(0.22, tone > 1 ? '#7a4822' : '#5e3619')
    plank.addColorStop(0.58, tone > 1 ? '#643819' : '#4f2c14')
    plank.addColorStop(1, '#261207')
    ctx.fillStyle = plank
    ctx.fillRect(x, 0, plankWidth, 1024)

    drawWoodGrain(ctx, x + 4, 0, plankWidth - 8, 1024, tone)

    ctx.fillStyle = 'rgba(14,6,3,0.68)'
    ctx.fillRect(x, 0, 4, 1024)
    ctx.fillStyle = 'rgba(246,211,150,0.045)'
    ctx.fillRect(x + plankWidth - 4, 0, 1.5, 1024)
  }

  ctx.strokeStyle = 'rgba(20,8,3,0.58)'
  ctx.lineWidth = 3
  for (let y = 0; y <= 1024; y += 256) {
    ctx.beginPath()
    ctx.moveTo(0, y + Math.sin(y) * 2)
    ctx.lineTo(1024, y + 6 + Math.sin(y * 0.02) * 5)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(246,211,150,0.055)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, y + 4)
    ctx.lineTo(1024, y + 10)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(20,8,3,0.58)'
    ctx.lineWidth = 3
  }

  ctx.fillStyle = 'rgba(246,211,150,0.055)'
  for (let i = 0; i < 80; i += 1) {
    const x = 28 + seededUnit(i, 15.9) * 970
    const y = 28 + seededUnit(i, 63.2) * 970
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(seededUnit(i, 81.7) * Math.PI)
    ctx.fillRect(0, 0, 28 + seededUnit(i, 27.3) * 80, 0.8 + seededUnit(i, 49.5) * 1.8)
    ctx.restore()
  }

  drawGalleryFloorIndexMarks(ctx)

  drawNoiseGrain(ctx, 1024, 1024, 1800, 0.055)
  drawAgedEdges(ctx, 1024, 1024, 0.24)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createWallTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, 1024)
  gradient.addColorStop(0, '#bfa57a')
  gradient.addColorStop(0.36, '#927655')
  gradient.addColorStop(0.72, '#6a4d36')
  gradient.addColorStop(1, '#3f2a1c')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1024, 1024)

  ctx.strokeStyle = 'rgba(255,242,210,0.12)'
  ctx.lineWidth = 1
  for (let x = 12; x < 1024; x += 14) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + Math.sin(x * 0.07) * 7, 1024)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(48,24,11,0.2)'
  ctx.lineWidth = 1.5
  for (let y = 96; y < 1024; y += 138) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(260, y + 12, 720, y - 10, 1024, y + Math.sin(y) * 9)
    ctx.stroke()
  }

  for (let i = 0; i < 18; i += 1) {
    const x = seededUnit(i, 22.4) * 1024
    const y = seededUnit(i, 77.8) * 1024
    const radius = 55 + seededUnit(i, 39.6) * 150
    const stain = ctx.createRadialGradient(x, y, 0, x, y, radius)
    stain.addColorStop(0, `rgba(42,22,10,${(0.1 + seededUnit(i, 55.1) * 0.08).toFixed(3)})`)
    stain.addColorStop(1, 'rgba(42,22,10,0)')
    ctx.fillStyle = stain
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  drawGalleryWallArchiveMarks(ctx)

  ctx.strokeStyle = 'rgba(244,199,111,0.08)'
  ctx.lineWidth = 2
  for (let i = 0; i < 9; i += 1) {
    const y = 94 + i * 104
    ctx.beginPath()
    ctx.moveTo(86, y)
    ctx.bezierCurveTo(250, y - 34, 420, y + 30, 580, y)
    ctx.bezierCurveTo(710, y - 22, 828, y + 18, 946, y - 8)
    ctx.stroke()
  }

  drawNoiseGrain(ctx, 1024, 1024, 2400, 0.045)
  drawAgedEdges(ctx, 1024, 1024, 0.2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function drawGalleryFloorIndexMarks(ctx) {
  ctx.save()
  ctx.translate(512, 512)
  ctx.strokeStyle = 'rgba(244,199,111,0.16)'
  ctx.lineWidth = 5
  ctx.strokeRect(-292, -292, 584, 584)
  ctx.strokeStyle = 'rgba(147,239,229,0.1)'
  ctx.lineWidth = 2
  ctx.strokeRect(-230, -230, 460, 460)

  ;[104, 184, 268, 344].forEach((radius, index) => {
    ctx.strokeStyle = index % 2 ? 'rgba(147,239,229,0.1)' : 'rgba(244,199,111,0.12)'
    ctx.beginPath()
    ctx.ellipse(0, 0, radius * 1.18, radius * 0.76, 0, 0, Math.PI * 2)
    ctx.stroke()
  })

  ctx.strokeStyle = 'rgba(255,244,210,0.08)'
  ctx.lineWidth = 2
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * 70, Math.sin(angle) * 44)
    ctx.lineTo(Math.cos(angle) * 394, Math.sin(angle) * 254)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(244,199,111,0.13)'
  ctx.font = '700 30px sans-serif'
  ;['REGIONS', 'CRAFT', 'CHARACTERS', 'ORIGIN'].forEach((label, index) => {
    const angle = -Math.PI / 2 + index * Math.PI / 2
    ctx.save()
    ctx.translate(Math.cos(angle) * 238, Math.sin(angle) * 158)
    ctx.rotate(angle + Math.PI / 2)
    ctx.fillText(label, -78, 0)
    ctx.restore()
  })
  ctx.restore()
}

function drawGalleryWallArchiveMarks(ctx) {
  ctx.save()
  ctx.strokeStyle = 'rgba(244,199,111,0.11)'
  ctx.lineWidth = 3
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const x = 88 + column * 214
      const y = 98 + row * 238
      const width = 124 + ((row + column) % 2) * 24
      const height = 136 + ((row + column) % 3) * 18
      ctx.strokeRect(x, y, width, height)
      ctx.fillStyle = 'rgba(64,38,22,0.12)'
      ctx.fillRect(x + 14, y + height - 22, width - 28, 8)
    }
  }

  ctx.strokeStyle = 'rgba(147,239,229,0.08)'
  ctx.lineWidth = 2
  for (let y = 64; y < 960; y += 128) {
    ctx.beginPath()
    ctx.moveTo(54, y)
    ctx.bezierCurveTo(250, y - 28, 620, y + 28, 970, y - 8)
    ctx.stroke()
  }
  ctx.restore()
}

export function createCeilingTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#2f1b0e'
  ctx.fillRect(0, 0, 1024, 1024)

  for (let x = 0; x < 1024; x += 112) {
    const strip = ctx.createLinearGradient(x, 0, x + 112, 0)
    strip.addColorStop(0, '#1c0d05')
    strip.addColorStop(0.28, '#4e2b14')
    strip.addColorStop(0.56, '#6b3d1d')
    strip.addColorStop(1, '#241107')
    ctx.fillStyle = strip
    ctx.fillRect(x, 0, 112, 1024)
    drawWoodGrain(ctx, x + 5, 0, 102, 1024, 0.7)
    ctx.fillStyle = 'rgba(8,3,1,0.68)'
    ctx.fillRect(x, 0, 6, 1024)
    ctx.fillStyle = 'rgba(244,199,111,0.035)'
    ctx.fillRect(x + 106, 0, 2, 1024)
  }

  ctx.strokeStyle = 'rgba(246,211,150,0.12)'
  ctx.lineWidth = 1
  for (let i = 0; i < 34; i += 1) {
    const y = i * 31
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(250, y + 10, 760, y - 8, 1024, y + 4)
    ctx.stroke()
  }

  const lampSweep = ctx.createRadialGradient(512, 430, 20, 512, 430, 470)
  lampSweep.addColorStop(0, 'rgba(244,199,111,0.12)')
  lampSweep.addColorStop(0.5, 'rgba(244,199,111,0.035)')
  lampSweep.addColorStop(1, 'rgba(244,199,111,0)')
  ctx.fillStyle = lampSweep
  ctx.fillRect(0, 0, 1024, 1024)

  drawNoiseGrain(ctx, 1024, 1024, 1200, 0.035)
  drawAgedEdges(ctx, 1024, 1024, 0.28)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
