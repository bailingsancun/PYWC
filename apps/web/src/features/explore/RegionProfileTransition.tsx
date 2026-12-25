import Chip from '@mui/material/Chip'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { CulturalEntity } from '../../api/request'
import { preloadEntityMedia } from '../../components/authenticatedImageLoader'
import { OrbitalPuppetGallery } from './OrbitalPuppetGallery'

type TransitionPhase = 'idle' | 'shattering' | 'waiting' | 'assembling'

type Props = {
  displayedEntity: CulturalEntity
  error: Error | null
  onDisplay: (entity: CulturalEntity) => void
  targetEntity?: CulturalEntity
  targetId?: string
}

type ParticleStyle = CSSProperties & {
  '--particle-delay': string
  '--particle-dx': string
  '--particle-dy': string
  '--particle-height': string
  '--particle-left': string
  '--particle-rotation': string
  '--particle-top': string
  '--particle-width': string
}

const particles = Array.from({ length: 192 }, (_, index) => ({
  style: {
    '--particle-delay': `${((index * 7) % 24) * 4}ms`,
    '--particle-dx': `${((index * 89 + index * index * 5) % 300) - 150}px`,
    '--particle-dy': `${((index * 67 + index * index * 11) % 340) - 170}px`,
    '--particle-height': `${4 + (index * 11) % 9}px`,
    '--particle-left': `${2 + (index * 47 + index * index * 13) % 96}%`,
    '--particle-rotation': `${((index * 53) % 180) - 90}deg`,
    '--particle-top': `${2 + (index * 71 + index * index * 7) % 96}%`,
    '--particle-width': `${4 + (index * 7) % 10}px`,
  } as ParticleStyle,
}))

const DESKTOP_SHATTER_MS = 820
const DESKTOP_ASSEMBLE_MS = 760
const SIMPLE_TRANSITION_MS = 190

export function RegionProfileTransition({ displayedEntity, error, onDisplay, targetEntity, targetId }: Props) {
  const pendingRef = useRef<{
    entity?: CulturalEntity
    id: string
    phase: TransitionPhase
    version: number
  } | null>(null)
  const timersRef = useRef<number[]>([])
  const versionRef = useRef(0)
  const assembleRef = useRef<(entity: CulturalEntity, version: number) => void>(() => undefined)
  const [animationVersion, setAnimationVersion] = useState(0)
  const [phase, setPhase] = useState<TransitionPhase>('idle')
  const [failureMessage, setFailureMessage] = useState('')
  const [simplifiedMotion, setSimplifiedMotion] = useState(
    () => window.matchMedia('(max-width: 800px), (prefers-reduced-motion: reduce)').matches,
  )

  const clearTimers = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }

  const schedule = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    timersRef.current.push(timer)
  }

  useEffect(() => {
    const query = window.matchMedia('(max-width: 800px), (prefers-reduced-motion: reduce)')
    const update = (event: MediaQueryListEvent) => setSimplifiedMotion(event.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  assembleRef.current = (entity, version) => {
    const pending = pendingRef.current
    if (!pending || pending.version !== version || pending.id !== entity.id || pending.phase === 'assembling') return
    pending.phase = 'assembling'
    setPhase('assembling')
    onDisplay(entity)
    schedule(() => {
      if (pendingRef.current?.version !== version) return
      pendingRef.current = null
      setPhase('idle')
    }, simplifiedMotion ? SIMPLE_TRANSITION_MS : DESKTOP_ASSEMBLE_MS)
  }

  useEffect(() => {
    if (!targetId || targetId === displayedEntity.id) return
    clearTimers()
    const version = ++versionRef.current
    const pending: NonNullable<typeof pendingRef.current> = {
      id: targetId,
      phase: 'shattering',
      version,
    }
    pendingRef.current = pending
    setAnimationVersion(version)
    setFailureMessage('')
    setPhase('shattering')

    schedule(() => {
      if (pendingRef.current?.version !== version) return
      pending.phase = 'waiting'
      setPhase('waiting')
      if (pending.entity) assembleRef.current(pending.entity, version)
    }, simplifiedMotion ? SIMPLE_TRANSITION_MS : DESKTOP_SHATTER_MS)
  }, [displayedEntity.id, simplifiedMotion, targetId])

  useEffect(() => {
    const pending = pendingRef.current
    if (!targetEntity || !pending || pending.id !== targetEntity.id) return
    const { version } = pending
    let cancelled = false
    void preloadEntityMedia(targetEntity).then(() => {
      if (cancelled || pendingRef.current?.version !== version) return
      pending.entity = targetEntity
      if (pending.phase === 'waiting') assembleRef.current(targetEntity, version)
    })
    return () => { cancelled = true }
  }, [targetEntity])

  useEffect(() => {
    const pending = pendingRef.current
    if (!error || !pending || pending.id !== targetId) return
    clearTimers()
    pendingRef.current = null
    setFailureMessage('地域档案载入失败，已保留当前内容。')
    setPhase('idle')
  }, [error, targetId])

  useEffect(() => () => clearTimers(), [])

  const profile = displayedEntity.details.tradition
  const status = phase === 'idle'
    ? failureMessage
    : phase === 'assembling'
      ? '正在重组地域档案'
      : '正在切换地域档案'

  return (
    <div
      className="region-profile-transition"
      data-phase={phase}
      data-transition-version={animationVersion}
      aria-busy={phase !== 'idle'}
    >
      <article key={displayedEntity.id}>
        <header className="region-profile__heading">
          <div>
            <p className="page-eyebrow">LOCAL TRADITION</p>
            <h2>{displayedEntity.name}</h2>
          </div>
          <Chip label={profile?.schoolName ?? displayedEntity.schoolName ?? '影系待核验'} />
        </header>
        <p className="region-profile__summary">{displayedEntity.summary ?? '地域摘要待核验。'}</p>
        <OrbitalPuppetGallery entity={displayedEntity} />
      </article>
      <div key={animationVersion} className="region-profile-transition__particles" aria-hidden="true">
        {particles.map((particle, index) => <span key={index} style={particle.style} />)}
      </div>
      <p className={failureMessage && phase === 'idle' ? 'region-profile-transition__error' : 'visually-hidden'} aria-live="polite">
        {status}
      </p>
    </div>
  )
}
