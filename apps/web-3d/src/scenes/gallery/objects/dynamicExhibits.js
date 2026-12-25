import * as THREE from 'three'
import { disposeObject } from '../utils/gallerySceneUtils'

const textureLoader = new THREE.TextureLoader()
textureLoader.setCrossOrigin('anonymous')

// Every backend record is presented by the same physical museum carrier:
// a recessed media field plus a permanent paper label. Keeping every carrier
// below the 2.2 m minimum anchor spacing prevents the four records in a zone
// from overlapping while preserving the authored 24-slot contract.
const carrierProfiles = Object.freeze({
  'image-panel': profile(1.86, 1.34, 'cover'),
  'video-screen': profile(1.92, 1.34, 'cover'),
  'text-plaque': profile(1.72, 1.2, 'contain'),
  'vitrine-item': profile(1.58, 1.36, 'contain'),
  'map-layer': profile(1.92, 1.34, 'contain'),
  'ai-station': profile(1.82, 1.32, 'contain')
})

const exhibitTypeLabels = Object.freeze({
  'image-panel': '\u56fe\u50cf\u6863\u6848',
  'video-screen': '\u5f71\u50cf\u6863\u6848',
  'text-plaque': '\u6587\u5b57\u6863\u6848',
  'vitrine-item': '\u5b9e\u7269\u6863\u6848',
  'map-layer': '\u5730\u57df\u56fe\u8c31',
  'ai-station': '\u4e92\u52a8\u6f14\u793a'
})

export function createDynamicExhibitLayer({ anchors = new Map() } = {}) {
  const group = new THREE.Group()
  group.name = 'dynamic backend exhibit layer'
  const pickTargets = []
  const exhibitMap = new Map()
  const zoneLoaded = new Set()
  const missingSlots = new Set()
  let disposed = false

  function setZoneExhibits(zoneId, exhibits = [], { replace = false } = {}) {
    if (disposed) return []
    if (zoneLoaded.has(zoneId) && !replace) return getInteractionTargets()
    if (replace) removeZoneExhibits(zoneId)
    zoneLoaded.add(zoneId)

    exhibits.forEach((exhibit, index) => {
      const anchor = anchors.get(exhibit.slotId)
      if (!anchor) {
        warnMissingSlot(exhibit.slotId, exhibit.id)
        return
      }

      const item = createExhibitObject(exhibit, anchor, index)
      group.add(item)
      exhibitMap.set(exhibit.id, {
        object: item,
        section: item.userData.section,
        zoneId
      })
    })

    return getInteractionTargets()
  }

  function removeZoneExhibits(zoneId) {
    exhibitMap.forEach((entry, exhibitId) => {
      if (entry.zoneId !== zoneId) return
      entry.object.traverse((child) => {
        releaseVideo(child.userData.video)
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.filter(Boolean).forEach((material) => {
          material.userData.disposed = true
        })
      })
      for (let index = pickTargets.length - 1; index >= 0; index -= 1) {
        if (pickTargets[index].userData.root === entry.object) pickTargets.splice(index, 1)
      }
      group.remove(entry.object)
      disposeObject(entry.object)
      exhibitMap.delete(exhibitId)
    })
  }

  function getInteractionTargets() {
    return Array.from(exhibitMap.values()).map((entry) => entry.section)
  }

  function getState(id) {
    return exhibitMap.get(id)?.section || null
  }

  function setActiveZones(activeZoneIds = new Set()) {
    if (disposed) return
    exhibitMap.forEach((entry) => {
      const active = activeZoneIds.has(entry.zoneId)
      entry.object.traverse((child) => {
        const video = child.userData.video
        if (!video) return
        if (active) video.play?.().catch?.(() => {})
        else video.pause?.()
      })
    })
  }

  function update(_elapsed, activeId) {
    if (disposed) return
    exhibitMap.forEach((entry, id) => {
      const active = id === activeId
      const object = entry.object
      const targetScale = active ? 1.018 : 1
      object.scale.setScalar(THREE.MathUtils.lerp(object.scale.x, targetScale, 0.1))
      object.userData.frameMaterial.emissiveIntensity = THREE.MathUtils.lerp(
        object.userData.frameMaterial.emissiveIntensity,
        active ? 0.16 : 0.015,
        0.12
      )
    })
  }

  function destroy() {
    if (disposed) return
    disposed = true
    group.traverse((child) => releaseVideo(child.userData.video))
    disposeObject(group)
    pickTargets.length = 0
    exhibitMap.clear()
    zoneLoaded.clear()
  }

  function createExhibitObject(exhibit, anchor, index) {
    const item = new THREE.Group()
    item.name = `DYNAMIC_${exhibit.id}`
    item.position.copy(anchor.position)
    item.quaternion.copy(anchor.quaternion)

    const interactionRadius = getPositiveNumber(
      anchor.interactionRadius,
      getPositiveNumber(exhibit.interactionRadius, 2.6)
    )
    const section = {
      ...exhibit,
      position: anchor.position.toArray(),
      radius: interactionRadius,
      interactionRadius,
      interactionType: 'exhibit'
    }
    item.userData.section = section

    const type = exhibit.type || anchor.slotType || 'image-panel'
    const carrier = carrierProfiles[type] || carrierProfiles['image-panel']
    const { width, height } = carrier
    const inset = 0.1
    const labelHeight = Math.min(0.34, height * 0.27)
    const contentGap = 0.055
    const mediaWidth = width - inset * 2
    const mediaHeight = height - inset * 2 - labelHeight - contentGap
    const labelY = -height / 2 + inset + labelHeight / 2
    const mediaY = labelY + labelHeight / 2 + contentGap + mediaHeight / 2
    const frameColor = getFrameColor(exhibit.zoneId, type, index)

    const frameMaterial = new THREE.MeshStandardMaterial({
      color: frameColor,
      roughness: 0.72,
      metalness: 0.08,
      emissive: getAccentColor(exhibit.zoneId),
      emissiveIntensity: 0.015
    })
    const backplate = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, 0.09),
      frameMaterial
    )
    backplate.name = `${item.name}_carrier`
    backplate.position.z = -0.025
    backplate.castShadow = true
    backplate.receiveShadow = true
    item.add(backplate)
    item.userData.frameMaterial = frameMaterial

    const fallbackMap = createMediaFallbackTexture(exhibit)
    const mediaMaterial = new THREE.MeshStandardMaterial({
      map: fallbackMap,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0,
      side: THREE.FrontSide
    })
    const mediaSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(mediaWidth, mediaHeight),
      mediaMaterial
    )
    mediaSurface.name = `${item.name}_media`
    mediaSurface.position.set(0, mediaY, 0.041)
    mediaSurface.userData.section = section
    mediaSurface.userData.interactionType = 'exhibit'
    item.add(mediaSurface)

    if (isVideoExhibit(exhibit)) {
      attachVideoTexture(mediaSurface, exhibit, mediaWidth / mediaHeight, carrier.fit)
    } else if (exhibit.media?.url) {
      textureLoader.load(
        exhibit.media.url,
        (texture) => {
          if (disposed || mediaSurface.material.userData.disposed) {
            texture.dispose()
            return
          }
          texture.colorSpace = THREE.SRGBColorSpace
          texture.anisotropy = 4
          setMediaTexture(mediaSurface, texture, mediaWidth / mediaHeight, resolveExhibitMediaFit(exhibit, carrier.fit))
        },
        undefined,
        () => {
          if (disposed || mediaSurface.material.userData.disposed) return
          replaceMaterialMap(mediaSurface.material, createMediaFallbackTexture(exhibit, { error: true }))
        }
      )
    }

    const plaqueMap = createExhibitPlaqueTexture(exhibit, type)
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(mediaWidth, labelHeight),
      new THREE.MeshStandardMaterial({
        map: plaqueMap,
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0,
        side: THREE.FrontSide
      })
    )
    plaque.name = `${item.name}_label`
    plaque.position.set(0, labelY, 0.042)
    plaque.userData.section = section
    plaque.userData.interactionType = 'exhibit'
    item.add(plaque)

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.34, height + 0.34, 0.58),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    )
    hit.name = `${item.name}_interaction`
    hit.userData.section = section
    hit.userData.interactionType = 'exhibit'
    hit.userData.root = item
    // Raycaster still accepts explicitly supplied invisible meshes, while the
    // renderer skips this interaction-only geometry entirely.
    hit.visible = false
    item.add(hit)
    pickTargets.push(hit)

    return item
  }

  function warnMissingSlot(slotId, exhibitId) {
    const key = `${slotId || 'missing'}:${exhibitId || ''}`
    if (missingSlots.has(key)) return
    missingSlots.add(key)
    console.warn('[CloudShadow] Missing exhibit anchor.', { slotId, exhibitId })
  }

  return {
    group,
    pickTargets,
    setZoneExhibits,
    setActiveZones,
    getInteractionTargets,
    getState,
    update,
    destroy
  }
}

function profile(width, height, fit) {
  return Object.freeze({ width, height, fit })
}

function attachVideoTexture(surface, exhibit, panelAspect = 16 / 9, defaultFit = 'cover') {
  if (!exhibit.media?.url || typeof document === 'undefined') return
  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.src = exhibit.media.url
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.preload = 'metadata'

  const texture = new THREE.VideoTexture(video)
  texture.colorSpace = THREE.SRGBColorSpace
  video.addEventListener('loadedmetadata', () => {
    if (surface.material.userData.disposed) return
    setMediaTexture(surface, texture, panelAspect, resolveExhibitMediaFit(exhibit, defaultFit))
  }, { once: true })
  video.addEventListener('error', () => {
    if (surface.material.userData.disposed) return
    surface.scale.set(1, 1, 1)
    replaceMaterialMap(surface.material, createMediaFallbackTexture(exhibit, { error: true }))
  }, { once: true })
  replaceMaterialMap(surface.material, texture)
  surface.userData.video = video
  video.play?.().catch?.(() => {})
}

export function resolveExhibitMediaFit(exhibit = {}, fallback = 'cover') {
  const explicit = String(
    exhibit.media?.fit ||
    exhibit.media?.objectFit ||
    exhibit.mediaFit ||
    ''
  ).toLowerCase()
  if (explicit === 'cover' || explicit === 'contain') return explicit

  const type = String(exhibit.type || '').toLowerCase()
  if (['vitrine-item', 'map-layer', 'text-plaque', 'ai-station'].includes(type)) return 'contain'
  if (/\.(?:png|svg|webp)(?:$|[?#])/i.test(exhibit.media?.url || '')) return 'contain'
  return fallback
}

function setMediaTexture(surface, texture, panelAspect = 1, fit = 'cover') {
  resetTextureTransform(texture)
  surface.scale.set(1, 1, 1)

  const sourceSize = getTextureSize(texture)
  if (sourceSize) {
    const sourceAspect = sourceSize.width / sourceSize.height
    if (fit === 'contain') {
      if (sourceAspect > panelAspect) surface.scale.y = panelAspect / sourceAspect
      else if (sourceAspect < panelAspect) surface.scale.x = sourceAspect / panelAspect
    } else {
      fitTextureCover(texture, panelAspect, sourceAspect)
    }
  }

  replaceMaterialMap(surface.material, texture)
}

function fitTextureCover(texture, panelAspect = 1, sourceAspect) {
  if (!texture || !Number.isFinite(sourceAspect) || sourceAspect <= 0) return
  if (sourceAspect > panelAspect) {
    texture.repeat.x = panelAspect / sourceAspect
    texture.offset.x = (1 - texture.repeat.x) * 0.5
  } else if (sourceAspect < panelAspect) {
    texture.repeat.y = sourceAspect / panelAspect
    texture.offset.y = (1 - texture.repeat.y) * 0.5
  }
  texture.needsUpdate = true
}

function resetTextureTransform(texture) {
  if (!texture) return
  texture.repeat.set(1, 1)
  texture.offset.set(0, 0)
  texture.center.set(0, 0)
  texture.rotation = 0
}

function getTextureSize(texture) {
  const width = Number(texture?.image?.videoWidth || texture?.image?.naturalWidth || texture?.image?.width)
  const height = Number(texture?.image?.videoHeight || texture?.image?.naturalHeight || texture?.image?.height)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  return { width, height }
}

function replaceMaterialMap(material, texture) {
  if (!material || material.userData.disposed) {
    texture?.dispose?.()
    return
  }
  if (material.map && material.map !== texture) material.map.dispose?.()
  material.map = texture
  material.needsUpdate = true
}

function releaseVideo(video) {
  if (!video) return
  video.pause?.()
  video.removeAttribute?.('src')
  video.load?.()
}

function createMediaFallbackTexture(exhibit, { error = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  const accent = getCanvasAccent(exhibit.zoneId)

  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#1c1e1d')
  gradient.addColorStop(0.65, '#121412')
  gradient.addColorStop(1, '#242019')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = `${accent}55`
  ctx.lineWidth = 2
  ctx.strokeRect(42, 42, canvas.width - 84, canvas.height - 84)

  ctx.fillStyle = accent
  ctx.fillRect(58, 58, 70, 5)
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.letterSpacing = '3px'
  ctx.fillText('MEDIA ARCHIVE', 58, 102)

  ctx.fillStyle = '#eee5d6'
  ctx.font = '700 48px system-ui, sans-serif'
  drawWrappedText(ctx, exhibit.title || '\u5c55\u9879\u6863\u6848', 58, 408, canvas.width - 116, 58, 2)

  ctx.fillStyle = error ? '#d99068' : '#a99a83'
  ctx.font = '500 22px system-ui, sans-serif'
  ctx.fillText(
    error ? '\u5f71\u50cf\u8d44\u6599\u6682\u4e0d\u53ef\u7528 \u00b7 \u8bf7\u9605\u8bfb\u4e0b\u65b9\u94ed\u724c' : '\u5f85\u63a5\u5165\u5f71\u50cf\u8d44\u6599 \u00b7 \u6587\u5b57\u6863\u6848\u53ef\u7528',
    58,
    548
  )

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createExhibitPlaqueTexture(exhibit, type) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const accent = getCanvasAccent(exhibit.zoneId)

  ctx.fillStyle = '#eee8dc'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 12, canvas.height)

  ctx.fillStyle = '#8d6b42'
  ctx.font = '700 24px ui-monospace, monospace'
  ctx.fillText(String(exhibit.index || '').padStart(2, '0'), 46, 50)

  ctx.fillStyle = '#211e19'
  ctx.font = '700 48px system-ui, sans-serif'
  drawWrappedText(ctx, exhibit.title || '\u672a\u547d\u540d\u5c55\u9879', 46, 112, 780, 55, 2)

  ctx.fillStyle = '#766b5c'
  ctx.font = '500 21px system-ui, sans-serif'
  const descriptor = exhibit.collectionTitle || exhibit.englishTitle || exhibitTypeLabels[type] || exhibitTypeLabels['image-panel']
  ctx.fillText(truncateCanvasText(ctx, descriptor, 760), 46, 224)

  ctx.fillStyle = '#85613b'
  ctx.font = '600 18px ui-monospace, monospace'
  const itemCount = Array.isArray(exhibit.items) ? exhibit.items.length : 1
  const slotLabel = itemCount > 1
    ? `${String(itemCount).padStart(2, '0')} ITEMS`
    : (exhibitTypeLabels[type] || exhibitTypeLabels['image-panel'])
  ctx.textAlign = 'right'
  ctx.fillText(truncateCanvasText(ctx, slotLabel, 168), 978, 224)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const content = String(text || '')
  const containsCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(content)
  const words = containsCjk ? Array.from(content) : content.split(/\s+/)
  const separator = containsCjk ? '' : ' '
  const lines = []
  let line = ''

  for (const word of words) {
    const test = line ? `${line}${separator}${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = word
      if (lines.length === maxLines) break
    } else {
      line = test
    }
  }
  if (line && lines.length < maxLines) lines.push(line)

  lines.slice(0, maxLines).forEach((value, index) => {
    const isLast = index === maxLines - 1 && words.join(separator) !== lines.join(separator)
    ctx.fillText(isLast ? truncateCanvasText(ctx, `${value}\u2026`, maxWidth) : value, x, y + index * lineHeight)
  })
}

function truncateCanvasText(ctx, text, maxWidth) {
  const value = String(text || '')
  if (ctx.measureText(value).width <= maxWidth) return value
  let result = value
  while (result.length > 1 && ctx.measureText(`${result}\u2026`).width > maxWidth) result = result.slice(0, -1)
  return `${result}\u2026`
}

function isVideoExhibit(exhibit) {
  const mediaKind = String(exhibit.media?.kind || '').toLowerCase()
  if (mediaKind) return mediaKind.includes('video')
  return exhibit.type === 'video-screen' && /\.(mp4|webm|ogg)(?:$|[?#])/i.test(exhibit.media?.url || '')
}

function getFrameColor(zoneId, type, index = 0) {
  if (zoneId === 'origin' || zoneId === 'heritage') return index % 2 ? 0x31281f : 0x3a3025
  if (type === 'ai-station') return 0x243236
  if (type === 'map-layer') return 0x283432
  return index % 2 ? 0x292b29 : 0x33322e
}

function getAccentColor(zoneId) {
  if (zoneId === 'ai-lab') return 0x7cb6b2
  if (zoneId === 'regions') return 0x8aaca4
  return 0xc8a06a
}

function getCanvasAccent(zoneId) {
  if (zoneId === 'ai-lab') return '#79aaa8'
  if (zoneId === 'regions') return '#7f9f98'
  return '#b78a51'
}

function getPositiveNumber(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : fallback
}
