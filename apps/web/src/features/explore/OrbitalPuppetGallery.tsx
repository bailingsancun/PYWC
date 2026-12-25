import IconButton from '@mui/material/IconButton'
import { ChevronLeft, ChevronRight, Images, Pause, Play } from 'lucide-react'
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import type { CulturalEntity } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'

type OrbitStyle = CSSProperties & {
  '--orbit-x': string
  '--orbit-y': string
  '--orbit-scale': number
  '--orbit-opacity': number
  '--orbit-depth': number
}

function relativeIndex(index: number, activeIndex: number, count: number) {
  let delta = (index - activeIndex + count) % count
  if (delta > count / 2) delta -= count
  return delta
}

function orbitStyle(index: number, activeIndex: number, count: number): OrbitStyle {
  const delta = relativeIndex(index, activeIndex, count)
  const angle = Math.PI / 2 + delta * ((Math.PI * 2) / count)
  const rotation = -32 * (Math.PI / 180)
  const ellipseX = Math.cos(angle) * 38
  const ellipseY = Math.sin(angle) * 25
  const rotatedX = ellipseX * Math.cos(rotation) - ellipseY * Math.sin(rotation)
  const rotatedY = ellipseX * Math.sin(rotation) + ellipseY * Math.cos(rotation)
  const activeX = -25 * Math.sin(rotation)
  const activeY = 25 * Math.cos(rotation)
  const depth = (Math.sin(angle) + 1) / 2
  const active = delta === 0

  return {
    '--orbit-x': `${rotatedX - activeX}%`,
    '--orbit-y': `${rotatedY - activeY}%`,
    '--orbit-scale': active ? 1 : 0.34 + depth * 0.42,
    '--orbit-opacity': active ? 1 : 0.18 + depth * 0.58,
    '--orbit-depth': active ? 20 : Math.round(depth * 10),
  }
}

export function OrbitalPuppetGallery({ entity }: { entity: CulturalEntity }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [autoplayCapable, setAutoplayCapable] = useState(() => window.matchMedia('(min-width: 801px) and (prefers-reduced-motion: no-preference)').matches)
  const [autoplayEnabled, setAutoplayEnabled] = useState(() => window.matchMedia('(min-width: 801px) and (prefers-reduced-motion: no-preference)').matches)
  const [focused, setFocused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible')
  const [rotationEpoch, setRotationEpoch] = useState(0)
  const media = entity.media
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ pointerId: number; startX: number } | null>(null)
  const suppressClickRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  useEffect(() => setActiveIndex(0), [entity.id])
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current) }, [])
  useEffect(() => {
    const query = window.matchMedia('(min-width: 801px) and (prefers-reduced-motion: no-preference)')
    const update = (event: MediaQueryListEvent) => {
      setAutoplayCapable(event.matches)
      setAutoplayEnabled(event.matches)
    }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  const autoRunning = autoplayCapable && autoplayEnabled && !focused && !hovered && pageVisible && media.length > 1
  useEffect(() => {
    if (!autoRunning) return
    const timer = window.setTimeout(() => {
      setActiveIndex((index) => (index + 1) % media.length)
    }, 4400)
    return () => window.clearTimeout(timer)
  }, [activeIndex, autoRunning, media.length, rotationEpoch])

  if (!media.length) {
    return <div className="orbital-gallery orbital-gallery--empty"><Images aria-hidden="true" /><span>影像资料待补</span></div>
  }

  const active = media[activeIndex] ?? media[0]
  const move = (direction: number) => {
    setActiveIndex((index) => (index + direction + media.length) % media.length)
    setRotationEpoch((epoch) => epoch + 1)
  }
  const select = (index: number) => {
    setActiveIndex(index)
    setRotationEpoch((epoch) => epoch + 1)
  }

  const updateParallax = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current
    if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = stage.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 10
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 8
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      stage.style.setProperty('--orbit-parallax-x', `${x.toFixed(2)}px`)
      stage.style.setProperty('--orbit-parallax-y', `${y.toFixed(2)}px`)
    })
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return
    if ((event.target as HTMLElement).closest('button')) return
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const distance = event.clientX - drag.startX
    dragRef.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
    if (Math.abs(distance) < 42) return
    suppressClickRef.current = true
    move(distance < 0 ? 1 : -1)
    window.setTimeout(() => { suppressClickRef.current = false }, 0)
  }

  const resetParallax = () => {
    const stage = stageRef.current
    if (!stage) return
    stage.style.setProperty('--orbit-parallax-x', '0px')
    stage.style.setProperty('--orbit-parallax-y', '0px')
  }

  return (
    <section className="orbital-gallery" aria-label={`${entity.name}影像转轮`}>
      <div
        ref={stageRef}
        className="orbital-gallery__stage"
        role="group"
        aria-label="拖动或使用方向键切换影像"
        aria-roledescription="轮播图"
        data-auto-playing={autoRunning || undefined}
        tabIndex={0}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1) }
          if (event.key === 'ArrowRight') { event.preventDefault(); move(1) }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={updateParallax}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragRef.current = null }}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setHovered(false)
          resetParallax()
        }}
      >
        <div className="orbital-gallery__plane" aria-hidden="true">
          <i className="orbital-gallery__ring" />
        </div>
        <div className="orbital-gallery__orbit">
          {media.map((item, index) => {
            const selected = index === activeIndex
            return (
              <button
                key={`${item.assetId}-${index}`}
                type="button"
                className="orbital-gallery__item"
                data-active={selected || undefined}
                style={orbitStyle(index, activeIndex, media.length)}
                aria-label={`查看第 ${index + 1} 张影像`}
                aria-current={selected ? 'true' : undefined}
                onClick={() => { if (!suppressClickRef.current) select(index) }}
              >
                <AuthenticatedImage assetId={item.assetId} profileCode={item.profileCode} alt={selected ? item.altText : ''} />
              </button>
            )
          })}
        </div>
        <div className="orbital-gallery__controls">
          <IconButton onClick={() => move(-1)} aria-label="上一张影像" title="上一张影像"><ChevronLeft /></IconButton>
          <span>{String(activeIndex + 1).padStart(2, '0')} / {String(media.length).padStart(2, '0')}</span>
          <IconButton onClick={() => move(1)} aria-label="下一张影像" title="下一张影像"><ChevronRight /></IconButton>
          {autoplayCapable && (
            <IconButton
              onClick={() => {
                setAutoplayEnabled((enabled) => !enabled)
                setRotationEpoch((epoch) => epoch + 1)
              }}
              aria-label={autoplayEnabled ? '暂停自动轮播' : '继续自动轮播'}
              title={autoplayEnabled ? '暂停自动轮播' : '继续自动轮播'}
            >
              {autoplayEnabled ? <Pause /> : <Play />}
            </IconButton>
          )}
        </div>
      </div>
      <div className="orbital-gallery__steps" aria-label="选择影像">
        {media.map((item, index) => (
          <button
            key={`${item.assetId}-step`}
            type="button"
            aria-label={`查看第 ${index + 1} 张影像`}
            aria-current={index === activeIndex ? 'true' : undefined}
            onClick={() => select(index)}
          >
            <span>{String(index + 1).padStart(2, '0')}</span>
          </button>
        ))}
      </div>
      <p className="orbital-gallery__caption" aria-live={autoRunning ? 'off' : 'polite'}>{active.caption ?? `${entity.name}影像 ${activeIndex + 1}`}</p>
    </section>
  )
}
