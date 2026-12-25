import * as THREE from 'three'
import { getExhibitStatus } from './exhibitStatus'

export function createDoorSignTexture(section) {
  const displayStatus = getExhibitStatus(section)
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 180
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, 'rgba(38,22,12,0.96)')
  gradient.addColorStop(0.5, 'rgba(97,61,27,0.96)')
  gradient.addColorStop(1, 'rgba(30,13,7,0.96)')
  ctx.fillStyle = gradient
  ctx.fillRect(10, 16, 700, 148)

  ctx.strokeStyle = 'rgba(244,199,111,0.76)'
  ctx.lineWidth = 4
  ctx.strokeRect(20, 26, 680, 128)

  ctx.fillStyle = 'rgba(244,199,111,0.95)'
  ctx.font = '700 30px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(section.index, 44, 72)

  ctx.fillStyle = 'rgba(246,238,224,0.96)'
  ctx.font = '800 48px "Microsoft YaHei", sans-serif'
  ctx.fillText(`${section.title}馆`, 118, 76)

  ctx.fillStyle = section.id === 'regions' ? 'rgba(147,239,229,0.78)' : 'rgba(244,199,111,0.72)'
  ctx.font = '700 24px "Microsoft YaHei", sans-serif'
  ctx.fillText(`${displayStatus.signLabel} / ${displayStatus.portalLabel}`, 120, 122)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createShadowSilhouetteTexture(section) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 700
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = 'rgba(3,4,5,0.86)'
  ctx.save()
  ctx.translate(256, 360)
  ctx.rotate((Number(section.index) % 2 ? -1 : 1) * 0.08)
  ctx.beginPath()
  ctx.moveTo(-116, 172)
  ctx.bezierCurveTo(-92, 20, -72, -154, -8, -204)
  ctx.bezierCurveTo(54, -248, 112, -194, 96, -122)
  ctx.bezierCurveTo(168, -92, 178, 32, 102, 88)
  ctx.bezierCurveTo(134, 118, 166, 146, 190, 182)
  ctx.lineTo(84, 178)
  ctx.bezierCurveTo(46, 108, -22, 104, -72, 178)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = 'rgba(244,199,111,0.5)'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(-78, -20)
  ctx.bezierCurveTo(-12, -84, 72, -54, 100, 30)
  ctx.stroke()

  ctx.fillStyle = 'rgba(217,70,53,0.76)'
  ctx.beginPath()
  ctx.arc(42, -136, 16, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = 'rgba(246,238,224,0.34)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(256, 350, 206, -0.1, Math.PI * 1.08)
  ctx.stroke()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createExhibitTexture(section) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 420
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 1024, 420)
  gradient.addColorStop(0, 'rgba(8,28,30,0.88)')
  gradient.addColorStop(0.5, 'rgba(5,7,8,0.96)')
  gradient.addColorStop(1, 'rgba(54,20,10,0.9)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1024, 420)

  ctx.strokeStyle = 'rgba(244,199,111,0.46)'
  ctx.lineWidth = 2
  ctx.strokeRect(44, 44, 936, 332)

  ctx.fillStyle = 'rgba(244,199,111,0.88)'
  ctx.font = '700 34px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(section.index, 74, 104)

  ctx.fillStyle = 'rgba(246,238,224,0.95)'
  ctx.font = '800 74px "Microsoft YaHei", sans-serif'
  ctx.fillText(section.title, 74, 210)

  ctx.fillStyle = 'rgba(93,238,230,0.8)'
  ctx.font = '700 24px Arial, sans-serif'
  ctx.fillText(section.englishTitle.toUpperCase(), 76, 262)

  ctx.fillStyle = 'rgba(246,238,224,0.56)'
  ctx.font = '23px "Microsoft YaHei", sans-serif'
  wrapText(ctx, section.summary, 76, 322, 860, 34)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}


function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  let line = ''
  for (const char of text) {
    const test = line + char
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y)
      line = char
      y += lineHeight
    } else {
      line = test
    }
  }
  ctx.fillText(line, x, y)
}
