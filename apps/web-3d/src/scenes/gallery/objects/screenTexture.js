import * as THREE from 'three'

export function createScreenTexture(videoUrl, { onStatusChange } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')
  const backgroundCanvas = document.createElement('canvas')
  backgroundCanvas.width = canvas.width
  backgroundCanvas.height = canvas.height
  const backgroundCtx = backgroundCanvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  let video = null
  let lastBackgroundElapsed = Number.NEGATIVE_INFINITY
  let videoStatus = videoUrl ? 'loading' : 'disabled'
  let statusDirty = true

  function setVideoStatus(status) {
    if (videoStatus === status) return
    videoStatus = status
    statusDirty = true
    onStatusChange?.({
      status,
      url: videoUrl || '',
      hasVideo: Boolean(video)
    })
  }

  if (videoUrl) {
    video = document.createElement('video')
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'
    video.src = videoUrl
    const markReady = () => {
      if (isVideoDrawable(video)) setVideoStatus('ready')
    }
    video.addEventListener('loadedmetadata', markReady)
    video.addEventListener('loadeddata', markReady)
    video.addEventListener('canplay', markReady)
    video.addEventListener('playing', () => setVideoStatus('ready'))
    video.addEventListener('waiting', () => {
      if (videoStatus !== 'ready') setVideoStatus('loading')
    })
    video.addEventListener('stalled', () => {
      if (videoStatus !== 'ready') setVideoStatus('loading')
    })
    video.addEventListener('error', () => setVideoStatus('error'))
    video.play().catch(() => {
      if (isVideoDrawable(video)) {
        setVideoStatus('ready')
      } else {
        setVideoStatus('error')
      }
    })
  } else {
    onStatusChange?.({ status: videoStatus, url: '', hasVideo: false })
  }

  return {
    texture,
    update(elapsed = 0) {
      const shouldRefreshBackground = elapsed - lastBackgroundElapsed >= 1 / 24
      if (shouldRefreshBackground) {
        drawProjectionFrame(backgroundCtx, backgroundCanvas, elapsed)
        lastBackgroundElapsed = elapsed
      }
      ctx.drawImage(backgroundCanvas, 0, 0)
      const videoDrawn = drawVideoFrame(ctx, canvas, video)
      if (!videoDrawn) {
        drawVideoStatusOverlay(ctx, canvas, videoStatus, videoUrl)
      }
      texture.needsUpdate = shouldRefreshBackground || videoDrawn || statusDirty
      statusDirty = false
    },
    dispose() {
      if (video) {
        video.pause()
        video.removeAttribute('src')
        video.load?.()
        video = null
      }
      setVideoStatus('disposed')
      texture.dispose()
    }
  }
}

function drawVideoFrame(ctx, canvas, video) {
  if (!isVideoDrawable(video)) return false

  try {
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight)
    if (!Number.isFinite(scale) || scale <= 0) return false
    const width = video.videoWidth * scale
    const height = video.videoHeight * scale
    const x = (canvas.width - width) / 2
    const y = (canvas.height - height) / 2
    ctx.globalAlpha = 0.74
    ctx.drawImage(video, x, y, width, height)
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(244,199,111,0.16)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return true
  } catch {
    ctx.globalAlpha = 1
    return false
  }
}

function isVideoDrawable(video) {
  return Boolean(
    video &&
    !video.error &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.videoHeight > 0
  )
}

function drawVideoStatusOverlay(ctx, canvas, status, videoUrl) {
  const width = canvas.width
  const height = canvas.height
  const messages = {
    loading: ['后端视频信号同步中', 'BACKEND VIDEO SIGNAL'],
    error: ['后端视频暂不可用，已启用备用投影', 'FALLBACK PROJECTION FIELD'],
    disabled: ['主屏视频已关闭，使用备用投影', 'VIDEO SOURCE OFF'],
    disposed: ['投影信号已释放', 'SCREEN RELEASED']
  }
  const message = messages[status] || messages.loading

  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.34)'
  ctx.fillRect(46, height - 162, width - 92, 104)
  ctx.strokeStyle = status === 'error' ? 'rgba(255,138,101,0.72)' : 'rgba(244,199,111,0.58)'
  ctx.lineWidth = 3
  ctx.strokeRect(58, height - 150, width - 116, 80)
  ctx.fillStyle = status === 'error' ? 'rgba(255,216,196,0.92)' : 'rgba(246,238,224,0.88)'
  ctx.font = '800 32px "Microsoft YaHei", sans-serif'
  ctx.fillText(message[0], 82, height - 104)
  ctx.fillStyle = 'rgba(151,239,229,0.72)'
  ctx.font = '700 20px "Cascadia Mono", Consolas, monospace'
  ctx.fillText(message[1], 84, height - 80)
  if (videoUrl && status === 'loading') {
    ctx.fillStyle = 'rgba(246,238,224,0.38)'
    ctx.font = '18px "Cascadia Mono", Consolas, monospace'
    ctx.fillText(String(videoUrl).slice(0, 92), 84, height - 48)
  }
  ctx.restore()
}

function drawProjectionFrame(ctx, canvas, elapsed) {
  const width = canvas.width
  const height = canvas.height
  const pulse = (Math.sin(elapsed * 0.9) + 1) / 2
  const gradient = ctx.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#130b05')
  gradient.addColorStop(0.5, '#2b1608')
  gradient.addColorStop(1, '#070a0a')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = `rgba(244,199,111,${0.12 + pulse * 0.08})`
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = 'rgba(255,238,196,0.045)'
  ctx.lineWidth = 1
  for (let x = 12; x < width; x += 18) {
    ctx.beginPath()
    ctx.moveTo(x + Math.sin(elapsed + x) * 1.4, 0)
    ctx.lineTo(x + Math.sin(elapsed * 0.7 + x) * 3, height)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(40,18,8,0.08)'
  for (let y = 10; y < height; y += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y + Math.sin(elapsed * 0.4 + y) * 1.8)
    ctx.lineTo(width, y + Math.cos(elapsed * 0.5 + y) * 2)
    ctx.stroke()
  }

  ctx.save()
  ctx.translate(width * 0.5, height * 0.54)
  ctx.scale(1 + pulse * 0.02, 1)
  ctx.fillStyle = 'rgba(3,5,6,0.68)'
  ctx.beginPath()
  ctx.moveTo(-240, 125)
  ctx.bezierCurveTo(-160, -160, -40, -220, 64, -154)
  ctx.bezierCurveTo(142, -104, 224, 18, 250, 128)
  ctx.lineTo(140, 128)
  ctx.bezierCurveTo(82, 36, 24, 10, -54, 36)
  ctx.bezierCurveTo(-124, 58, -164, 92, -196, 128)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = 'rgba(246,238,224,0.13)'
  ctx.lineWidth = 2
  for (let i = 0; i < 16; i += 1) {
    const y = (i / 16) * height + (elapsed * 18) % 42
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y + Math.sin(i + elapsed) * 9)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(246,238,224,0.055)'
  ctx.lineWidth = 1
  for (let x = 0; x < width; x += 26) {
    ctx.beginPath()
    ctx.moveTo(x + Math.sin(elapsed + x) * 1.5, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(244,199,111,0.1)'
  for (let i = 0; i < 110; i += 1) {
    const x = (Math.sin(i * 17.13 + elapsed * 0.8) * 0.5 + 0.5) * width
    const y = (Math.cos(i * 9.71 + elapsed * 1.2) * 0.5 + 0.5) * height
    ctx.fillRect(x, y, 1.2, 1.2)
  }

  const edge = ctx.createRadialGradient(width * 0.5, height * 0.48, width * 0.22, width * 0.5, height * 0.48, width * 0.72)
  edge.addColorStop(0, 'rgba(0,0,0,0)')
  edge.addColorStop(0.72, 'rgba(0,0,0,0.1)')
  edge.addColorStop(1, 'rgba(0,0,0,0.42)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = 'rgba(246,238,224,0.62)'
  ctx.font = '700 42px "Microsoft YaHei", sans-serif'
  ctx.fillText('光影千年', 72, 104)
  ctx.font = '22px "Microsoft YaHei", sans-serif'
  ctx.fillText('SHADOW PLAY DIGITAL HERITAGE', 74, 142)
}
