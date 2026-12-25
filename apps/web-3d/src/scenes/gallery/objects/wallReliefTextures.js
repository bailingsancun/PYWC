import * as THREE from 'three'
import { drawNoiseGrain } from './surfaceTextures'

export function createWallReliefTexture(index, material) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const ctx = canvas.getContext('2d')

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const content = normalizeWallReliefContent(index, material)
  drawWallReliefCard(ctx, canvas.width, canvas.height, index, content)

  if (content.imageUrl) {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => {
      drawWallReliefCard(ctx, canvas.width, canvas.height, index, content, image)
      texture.needsUpdate = true
    }
    image.onerror = () => {
      drawWallReliefCard(ctx, canvas.width, canvas.height, index, content, null, true)
      texture.needsUpdate = true
    }
    image.src = content.imageUrl
  }

  return texture
}

function normalizeWallReliefContent(index, material) {
  const serial = String(index + 1).padStart(2, '0')
  return {
    title: material?.name || `SHADOW-${serial}`,
    category: material?.category || 'interactive material',
    imageUrl: material?.resolvedImageUrl || material?.imageFullUrl || material?.imageUrl || '',
    serial
  }
}

function drawWallReliefCard(ctx, width, height, index, content, image, failed = false) {
  ctx.clearRect(0, 0, width, height)

  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, 'rgba(246,238,224,0.1)')
  bg.addColorStop(0.45, 'rgba(20,8,4,0.82)')
  bg.addColorStop(1, 'rgba(3,4,5,0.9)')
  ctx.fillStyle = bg
  drawRoundedRect(ctx, 18, 18, width - 36, height - 36, 22)
  ctx.fill()

  const innerGlow = ctx.createRadialGradient(width * 0.5, height * 0.48, 18, width * 0.5, height * 0.48, 240)
  innerGlow.addColorStop(0, 'rgba(244,199,111,0.2)')
  innerGlow.addColorStop(0.45, 'rgba(244,199,111,0.055)')
  innerGlow.addColorStop(1, 'rgba(244,199,111,0)')
  ctx.fillStyle = innerGlow
  ctx.fillRect(28, 28, width - 56, height - 56)

  ctx.strokeStyle = 'rgba(244,199,111,0.62)'
  ctx.lineWidth = 2.5
  drawRoundedRect(ctx, 26, 26, width - 52, height - 52, 18)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(246,238,224,0.13)'
  ctx.lineWidth = 1
  drawRoundedRect(ctx, 43, 43, width - 86, height - 86, 12)
  ctx.stroke()

  const imageFrame = { x: 78, y: 58, width: 484, height: 210 }
  const imageBg = ctx.createLinearGradient(imageFrame.x, imageFrame.y, imageFrame.x, imageFrame.y + imageFrame.height)
  imageBg.addColorStop(0, 'rgba(6,8,7,0.76)')
  imageBg.addColorStop(0.52, 'rgba(14,11,7,0.74)')
  imageBg.addColorStop(1, 'rgba(2,3,4,0.9)')
  ctx.fillStyle = imageBg
  drawRoundedRect(ctx, imageFrame.x, imageFrame.y, imageFrame.width, imageFrame.height, 16)
  ctx.fill()

  ctx.strokeStyle = 'rgba(93,238,230,0.11)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath()
    ctx.arc(320, 164, 46 + i * 36, Math.PI * 0.14, Math.PI * 1.25 + i * 0.12)
    ctx.stroke()
  }

  if (image) {
    drawContainImage(ctx, image, imageFrame.x + 18, imageFrame.y + 12, imageFrame.width - 36, imageFrame.height - 24)
  } else {
    drawWallReliefPlaceholder(ctx, index, imageFrame, failed)
  }

  const fade = ctx.createLinearGradient(0, 218, 0, 318)
  fade.addColorStop(0, 'rgba(3,4,5,0)')
  fade.addColorStop(0.62, 'rgba(3,4,5,0.48)')
  fade.addColorStop(1, 'rgba(3,4,5,0.78)')
  ctx.fillStyle = fade
  ctx.fillRect(42, 218, width - 84, 106)

  ctx.fillStyle = 'rgba(246,238,224,0.76)'
  ctx.font = '700 28px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(formatWallReliefTitle(content.title), 58, 304)

  ctx.fillStyle = 'rgba(244,199,111,0.62)'
  ctx.font = '700 16px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(`NO.${content.serial}`, 58, 332)

  ctx.fillStyle = 'rgba(93,238,230,0.34)'
  ctx.textAlign = 'right'
  ctx.fillText(String(content.category || 'material').toUpperCase(), 580, 332)
  ctx.textAlign = 'left'

  drawNoiseGrain(ctx, width, height, 280, 0.035)
}

function drawWallReliefPlaceholder(ctx, index, frame, failed) {
  ctx.fillStyle = failed ? 'rgba(217,70,53,0.16)' : 'rgba(3,4,5,0.72)'
  ctx.beginPath()
  ctx.ellipse(
    frame.x + frame.width / 2,
    frame.y + frame.height / 2 + 8,
    128 + (index % 2) * 22,
    72,
    Math.sin(index) * 0.2,
    0,
    Math.PI * 2
  )
  ctx.fill()

  ctx.strokeStyle = failed ? 'rgba(217,70,53,0.28)' : 'rgba(244,199,111,0.22)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(frame.x + frame.width / 2, frame.y + frame.height / 2 + 8, 78, Math.PI * 0.18, Math.PI * 1.18)
  ctx.stroke()
}

function drawContainImage(ctx, image, x, y, width, height) {
  const imageWidth = image.naturalWidth || image.width
  const imageHeight = image.naturalHeight || image.height
  if (!imageWidth || !imageHeight) return
  const scale = Math.min(width / imageWidth, height / imageHeight)
  const drawWidth = imageWidth * scale
  const drawHeight = imageHeight * scale
  const drawX = x + (width - drawWidth) / 2
  const drawY = y + (height - drawHeight) / 2

  ctx.save()
  ctx.shadowColor = 'rgba(244,199,111,0.26)'
  ctx.shadowBlur = 18
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight)
  ctx.restore()
}

function formatWallReliefTitle(title) {
  const value = String(title || '').trim() || 'SHADOW'
  return value.length > 22 ? `${value.slice(0, 19)}...` : value
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

