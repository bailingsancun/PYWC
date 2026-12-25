import { useEffect, useRef } from 'react'
import type { CloudShadowColorScheme } from '../theme'
import type { AmbientSceneDescriptor, AmbientSceneKind } from './ambientSceneModel'

type Point = { x: number; y: number }
type Palette = { primary: string; secondary: string; tertiary: string; outline: string; onSurface: string }
type Frame = {
  context: CanvasRenderingContext2D
  width: number
  height: number
  time: number
  pointer: Point
  palette: Palette
  density: number
  seed: number
  dark: boolean
}

const ARCHIVE_PALETTE_EVENT = 'cloud-shadow:archive-palette'
let latestArchiveAccent: string | null = null

export function AmbientScene({ colors, descriptor, colorMode }: { colors: CloudShadowColorScheme; descriptor: AmbientSceneDescriptor; colorMode: 'light' | 'dark' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches
    const pointer = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 }
    const palette = paletteFromScheme(colors)
    let accent = descriptor.kind === 'detail' ? latestArchiveAccent ?? palette.primary : palette.primary
    let width = 1
    let height = 1
    let frame = 0
    let lastFrame = 0
    let visible = document.visibilityState === 'visible'
    let density = sceneDensity(window.innerWidth)
    const seed = hashString(descriptor.sceneKey)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      density = sceneDensity(width)
      const ratio = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.15 : 1.5)
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      if (reducedMotion) draw(performance.now())
    }

    const draw = (timestamp: number) => {
      context.clearRect(0, 0, width, height)
      drawScene(descriptor.kind, {
        context,
        width,
        height,
        time: reducedMotion ? 8 : timestamp / 1000,
        pointer,
        palette: { ...palette, primary: accent },
        density,
        seed,
        dark: colorMode === 'dark',
      })
    }

    const tick = (timestamp: number) => {
      if (!visible) return
      const interval = coarsePointer ? 1000 / 30 : 1000 / 45
      if (timestamp - lastFrame >= interval) {
        lastFrame = timestamp
        draw(timestamp)
      }
      frame = window.requestAnimationFrame(tick)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (coarsePointer || descriptor.kind !== 'puppets') return
      pointer.x += (event.clientX - pointer.x) * 0.48
      pointer.y += (event.clientY - pointer.y) * 0.48
    }
    const onVisibilityChange = () => {
      visible = document.visibilityState === 'visible'
      window.cancelAnimationFrame(frame)
      if (visible && !reducedMotion) frame = window.requestAnimationFrame(tick)
    }
    const onPalette = (event: Event) => {
      const next = (event as CustomEvent<{ color?: string }>).detail?.color
      if (descriptor.kind === 'detail' && /^#[0-9a-f]{6}$/i.test(next ?? '')) accent = next as string
      if (reducedMotion) draw(performance.now())
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener(ARCHIVE_PALETTE_EVENT, onPalette)
    document.addEventListener('visibilitychange', onVisibilityChange)
    if (!reducedMotion) frame = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener(ARCHIVE_PALETTE_EVENT, onPalette)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [colorMode, colors, descriptor.kind, descriptor.sceneKey])

  return (
    <canvas
      ref={canvasRef}
      className={`ambient-scene ambient-scene--${descriptor.kind}`}
      data-color-mode={colorMode}
      data-palette-primary={colors.primary}
      aria-hidden="true"
    />
  )
}

export function publishArchivePalette(color: string) {
  latestArchiveAccent = color
  window.dispatchEvent(new CustomEvent(ARCHIVE_PALETTE_EVENT, { detail: { color } }))
}

function drawScene(kind: AmbientSceneKind, frame: Frame) {
  drawScenePass(kind, frame)
  // Low-alpha strokes need a second source-over pass on dark surfaces. This
  // preserves the geometry while restoring the contrast lost against black.
  if (frame.dark) drawScenePass(kind, frame)
}

function drawScenePass(kind: AmbientSceneKind, frame: Frame) {
  switch (kind) {
    case 'explore': drawExplore(frame); break
    case 'puppets': drawPuppetCurtain(frame); break
    case 'regions': drawRegionFlow(frame); break
    case 'craft': drawCraftLinkage(frame); break
    case 'detail': drawDetailField(frame); break
    case 'account': drawAccountOrbits(frame); break
    case 'auth': drawAuthWave(frame); break
    case 'legal': drawLegalFibres(frame); break
    case 'not-found': drawBrokenCurve(frame); break
  }
}

function drawExplore({ context: ctx, width: w, height: h, time: t, palette, density }: Frame) {
  ctx.lineWidth = 1
  for (let source = 0; source < 2; source += 1) {
    const cx = w * (source ? 0.82 : 0.16)
    const cy = h * (source ? 0.62 : 0.3)
    for (let ring = 0; ring < Math.round(6 * density); ring += 1) {
      const phase = (t * 18 + ring * 92 + source * 48) % 560
      ctx.beginPath()
      ctx.ellipse(cx, cy, phase * 1.25, phase * 0.58, source ? -0.22 : 0.18, 0, Math.PI * 2)
      ctx.strokeStyle = alpha(source ? palette.secondary : palette.primary, 0.065 * (1 - phase / 620))
      ctx.stroke()
    }
  }
  drawParametric(ctx, w, h, (u) => ({
    x: w * (0.5 + 0.42 * Math.sin(3 * u + t * 0.08)),
    y: h * (0.5 + 0.34 * Math.sin(2 * u + 0.7)),
  }), alpha(palette.tertiary, 0.085), 150)
}

function drawPuppetCurtain({ context: ctx, width: w, height: h, time: t, pointer, palette, density }: Frame) {
  const columns = Math.max(10, Math.round(24 * density))
  ctx.lineWidth = 0.8
  for (let column = 0; column <= columns; column += 1) {
    const baseX = (column / columns) * w
    ctx.beginPath()
    for (let y = -20; y <= h + 20; y += 18) {
      const influence = Math.max(0, 1 - Math.hypot(baseX - pointer.x, y - pointer.y) / 260)
      const x = baseX + Math.sin(y * 0.011 + t * 0.34 + column * 0.55) * (7 + influence * 18)
      y === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.strokeStyle = alpha(column % 4 ? palette.outline : palette.primary, column % 4 ? 0.065 : 0.13)
    ctx.stroke()
  }

  for (let row = 0; row < Math.max(4, Math.round(7 * density)); row += 1) {
    ctx.beginPath()
    for (let x = -20; x <= w + 20; x += 18) {
      const y = h * (0.12 + row * 0.135) + Math.sin(x * 0.007 + row * 0.92 + t * 0.17) * (8 + row * 1.8)
      x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.strokeStyle = alpha(row % 3 ? palette.outline : palette.secondary, row % 3 ? 0.04 : 0.085)
    ctx.stroke()
  }

  ctx.beginPath()
  ctx.ellipse(w * 0.5, h * 0.36, w * 0.34, h * 0.2, -0.08, 0, Math.PI * 2)
  ctx.strokeStyle = alpha(palette.primary, 0.075)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(w * 0.5, h * 0.36, w * 0.27, h * 0.15, -0.08, 0, Math.PI * 2)
  ctx.strokeStyle = alpha(palette.secondary, 0.055)
  ctx.stroke()

  const nodeCount = Math.max(12, Math.round(20 * density))
  const nodes = Array.from({ length: nodeCount }, (_, index) => ({
    x: ((index * 0.618 + 0.08) % 1) * w,
    y: ((index * 0.382 + 0.16) % 1) * h,
  }))
  nodes.forEach(({ x, y }, index) => {
    const next = nodes[(index + 7) % nodes.length]
    const nextDistance = Math.hypot(next.x - x, next.y - y)
    if (nextDistance < w * 0.38) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + next.x) / 2, (y + next.y) / 2 - 18, next.x, next.y)
      ctx.strokeStyle = alpha(palette.secondary, 0.055); ctx.stroke()
    }
    const distance = Math.hypot(x - pointer.x, y - pointer.y)
    if (distance < 280) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(pointer.x, pointer.y)
      ctx.strokeStyle = alpha(palette.primary, 0.16 * (1 - distance / 280)); ctx.stroke()
    }
    if (index % 4 === 0) diamond(ctx, x, y, index % 8 ? 3 : 4.5, alpha(palette.primary, 0.24))
    else dot(ctx, x, y, 1.7, alpha(palette.secondary, 0.2))
  })
}

function drawRegionFlow({ context: ctx, width: w, height: h, time: t, palette, density, seed }: Frame) {
  const tracks = Math.max(8, Math.round(18 * density))
  ctx.lineWidth = 1
  for (let index = 0; index < tracks; index += 1) {
    const offset = index / Math.max(1, tracks - 1)
    const startY = h * (0.16 + offset * 0.7)
    const phase = t * 0.18 + index * 0.4 + seed * 0.0001
    ctx.beginPath()
    for (let step = 0; step <= 72; step += 1) {
      const u = step / 72
      const x = -40 + u * (w + 80)
      const y = startY + Math.sin(u * Math.PI * 2.2 + phase) * (22 + 34 * Math.sin(u * Math.PI)) - Math.sin(u * Math.PI) * h * 0.08
      step ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
    }
    ctx.strokeStyle = alpha(index % 5 ? palette.secondary : palette.primary, index % 5 ? 0.055 : 0.13)
    ctx.stroke()
    const progress = (t * (0.025 + index * 0.0008) + offset + (seed % 17) / 17) % 1
    dot(ctx, progress * w, startY + Math.sin(progress * Math.PI * 2.2 + phase) * 28 - Math.sin(progress * Math.PI) * h * 0.08, index % 4 ? 1.7 : 3.2, alpha(palette.primary, 0.28))
  }
}

function drawCraftLinkage({ context: ctx, width: w, height: h, time: t, palette, density }: Frame) {
  const groups = Math.max(3, Math.round(5 * density))
  for (let group = 0; group < groups; group += 1) {
    const origin = { x: w * (0.12 + group * 0.2), y: h * (0.2 + ((group * 37) % 5) * 0.13) }
    const points = [origin]
    let angle = t * (0.08 + group * 0.008) + group * 1.3
    for (let joint = 0; joint < 4; joint += 1) {
      angle += Math.sin(t * 0.22 + group + joint * 0.8) * 0.18 + (joint % 2 ? -0.72 : 0.92)
      const previous = points[points.length - 1]
      points.push({ x: previous.x + Math.cos(angle) * (56 + joint * 11), y: previous.y + Math.sin(angle) * (56 + joint * 11) })
    }
    ctx.beginPath(); points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y))
    ctx.strokeStyle = alpha(group % 2 ? palette.secondary : palette.primary, 0.11); ctx.lineWidth = 1.2; ctx.stroke()
    points.forEach((point, index) => {
      ctx.beginPath(); ctx.arc(point.x, point.y, index ? 5 : 8, 0, Math.PI * 2)
      ctx.strokeStyle = alpha(palette.onSurface, index ? 0.14 : 0.08); ctx.stroke()
      dot(ctx, point.x, point.y, 1.8, alpha(palette.primary, 0.28))
    })
  }
}

function drawDetailField({ context: ctx, width: w, height: h, time: t, palette }: Frame) {
  const cx = w * 0.76
  const cy = h * 0.42
  for (let index = 0; index < 8; index += 1) {
    const radius = 70 + index * 54 + Math.sin(t * 0.2 + index) * 5
    ctx.beginPath(); ctx.ellipse(cx, cy, radius * 1.35, radius * 0.72, -0.34, 0.3 + index * 0.08, Math.PI * 1.64 + index * 0.08)
    ctx.strokeStyle = alpha(index % 3 ? palette.outline : palette.primary, index % 3 ? 0.06 : 0.14); ctx.lineWidth = 1; ctx.stroke()
  }
  for (let index = 0; index < 18; index += 1) {
    const angle = index * 2.399 + t * 0.018
    const radius = 90 + (index % 6) * 62
    dot(ctx, cx + Math.cos(angle) * radius * 1.32, cy + Math.sin(angle) * radius * 0.7, index % 5 ? 1.4 : 3, alpha(palette.primary, 0.18))
  }
}

function drawAccountOrbits({ context: ctx, width: w, height: h, time: t, palette, density }: Frame) {
  const cx = w * 0.78
  const cy = h * 0.3
  const orbits = Math.max(3, Math.round(5 * density))
  for (let index = 0; index < orbits; index += 1) {
    const rx = 100 + index * 66
    const ry = rx * (0.42 + index * 0.025)
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, -0.26, 0, Math.PI * 2)
    ctx.strokeStyle = alpha(index % 2 ? palette.secondary : palette.outline, 0.085); ctx.stroke()
    const angle = t * (0.055 + index * 0.008) + index * 1.7
    const cos = Math.cos(angle); const sin = Math.sin(angle); const rotation = -0.26
    const x = cx + rx * cos * Math.cos(rotation) - ry * sin * Math.sin(rotation)
    const y = cy + rx * cos * Math.sin(rotation) + ry * sin * Math.cos(rotation)
    dot(ctx, x, y, index === 0 ? 4 : 2.7, alpha(palette.primary, 0.3))
  }
}

function drawAuthWave({ context: ctx, width: w, height: h, time: t, palette }: Frame) {
  for (let line = 0; line < 7; line += 1) {
    ctx.beginPath()
    for (let x = -20; x <= w + 20; x += 16) {
      const u = x / w
      const y = h * (0.18 + line * 0.105) + Math.sin(u * Math.PI * (2.2 + line * 0.12) + t * (0.18 + line * 0.012)) * (12 + line * 2)
      x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.strokeStyle = alpha(line % 3 ? palette.outline : palette.primary, line % 3 ? 0.05 : 0.09); ctx.stroke()
  }
}

function drawLegalFibres({ context: ctx, width: w, height: h, palette, seed }: Frame) {
  for (let line = 0; line < 14; line += 1) {
    const y = h * ((line + 1) / 15)
    ctx.beginPath()
    for (let x = 0; x <= w; x += 24) {
      const offset = Math.sin(x * 0.008 + line * 1.9 + seed * 0.001) * 2.5
      x ? ctx.lineTo(x, y + offset) : ctx.moveTo(x, y + offset)
    }
    ctx.strokeStyle = alpha(line % 4 ? palette.outline : palette.primary, line % 4 ? 0.04 : 0.07); ctx.stroke()
  }
}

function drawBrokenCurve({ context: ctx, width: w, height: h, time: t, palette, density, seed }: Frame) {
  const focus = { x: w * (w < 760 ? 0.72 : 0.74), y: h * (w < 760 ? 0.72 : 0.46) }
  const aperture = Math.min(w, h) * (w < 760 ? 0.13 : 0.16)
  const strandCount = Math.max(7, Math.round(13 * density))

  ctx.lineWidth = 1
  for (let strand = 0; strand < strandCount; strand += 1) {
    const offset = strand - (strandCount - 1) / 2
    const phase = t * (0.1 + strand * 0.003) + strand * 0.62 + seed * 0.00002
    const points: Point[] = []
    for (let step = 0; step <= 140; step += 1) {
      const progress = step / 140
      const x = -30 + progress * (w + 60)
      const envelope = Math.sin(progress * Math.PI)
      const y = h * 0.5 + offset * 23 + Math.sin(progress * Math.PI * 2.15 + phase) * (24 + envelope * 38)
      points.push({ x, y })
    }

    ctx.beginPath()
    let drawing = false
    points.forEach((point) => {
      const distance = Math.hypot(point.x - focus.x, point.y - focus.y)
      if (distance < aperture * (0.78 + (strand % 3) * 0.05)) {
        drawing = false
        return
      }
      if (!drawing) {
        ctx.moveTo(point.x, point.y)
        drawing = true
      } else {
        ctx.lineTo(point.x, point.y)
      }
    })
    ctx.strokeStyle = alpha(strand % 4 ? palette.outline : palette.primary, strand % 4 ? 0.07 : 0.17)
    ctx.stroke()

    const progress = (t * (0.025 + strand * 0.0007) + strand / strandCount) % 1
    const point = points[Math.min(points.length - 1, Math.round(progress * 140))]
    if (Math.hypot(point.x - focus.x, point.y - focus.y) > aperture) {
      dot(ctx, point.x, point.y, strand % 4 ? 1.5 : 3.1, alpha(strand % 3 ? palette.secondary : palette.primary, 0.32))
    }
  }

  for (let ring = 0; ring < 7; ring += 1) {
    const pulse = Math.sin(t * 0.24 + ring * 0.8) * 4
    const radius = aperture + 22 + ring * 29 + pulse
    ctx.beginPath()
    ctx.ellipse(focus.x, focus.y, radius * 1.18, radius * 0.7, -0.22, 0.24 + ring * 0.11, Math.PI * 1.72 + ring * 0.08)
    ctx.strokeStyle = alpha(ring % 3 ? palette.outline : palette.primary, ring % 3 ? 0.075 : 0.18)
    ctx.stroke()
  }

  ctx.save()
  ctx.setLineDash([3, 8])
  ctx.lineDashOffset = -t * 5
  ctx.beginPath()
  ctx.arc(focus.x, focus.y, aperture * 0.82, 0, Math.PI * 2)
  ctx.strokeStyle = alpha(palette.secondary, 0.28)
  ctx.stroke()
  ctx.restore()

  const particleCount = Math.max(18, Math.round(34 * density))
  for (let index = 0; index < particleCount; index += 1) {
    const angle = index * 2.399 + t * (index % 3 ? 0.018 : -0.012)
    const radius = aperture * (1.04 + (index % 7) * 0.2)
    const x = focus.x + Math.cos(angle) * radius * 1.16
    const y = focus.y + Math.sin(angle) * radius * 0.72
    dot(ctx, x, y, index % 6 ? 1.4 : 2.8, alpha(index % 4 ? palette.secondary : palette.primary, 0.25))
  }
}

function drawParametric(ctx: CanvasRenderingContext2D, _w: number, _h: number, point: (u: number) => Point, color: string, steps: number) {
  ctx.beginPath()
  for (let index = 0; index <= steps; index += 1) {
    const current = point((index / steps) * Math.PI * 2)
    index ? ctx.lineTo(current.x, current.y) : ctx.moveTo(current.x, current.y)
  }
  ctx.strokeStyle = color; ctx.stroke()
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill()
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.beginPath(); ctx.moveTo(x, y - radius); ctx.lineTo(x + radius, y); ctx.lineTo(x, y + radius); ctx.lineTo(x - radius, y); ctx.closePath(); ctx.fillStyle = color; ctx.fill()
}

export function paletteFromScheme(colors: CloudShadowColorScheme): Palette {
  return {
    primary: colors.primary,
    secondary: colors.secondary,
    tertiary: colors.tertiary,
    outline: colors.outline,
    onSurface: colors.onSurface,
  }
}

function alpha(color: string, opacity: number) {
  const hex = color.trim().replace('#', '')
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return `rgba(${Number.parseInt(hex.slice(0, 2), 16)}, ${Number.parseInt(hex.slice(2, 4), 16)}, ${Number.parseInt(hex.slice(4, 6), 16)}, ${opacity})`
  }
  return color
}

function hashString(value: string) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function sceneDensity(width: number) {
  return width < 600 ? 0.44 : width < 1024 ? 0.68 : 1
}
