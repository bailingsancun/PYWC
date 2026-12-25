import { useGSAP } from '@gsap/react'
import useMediaQuery from '@mui/material/useMediaQuery'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { type CSSProperties, useRef, useState } from 'react'
import type { CulturalEntity } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { CraftKineticTitle } from '../../components/CraftKineticTitle'
import { nextCraftStep } from './craftProcessMotion'

gsap.registerPlugin(ScrollTrigger, useGSAP)

type CraftDetails = NonNullable<CulturalEntity['details']['craft']>
type CraftStep = NonNullable<CraftDetails['steps']>[number]
type CraftMedia = CulturalEntity['media'][number]

const STEP_ACCENTS = ['#e8a19f', '#e4c98a', '#9acbc0', '#f0d7d2']
const WHEEL_GESTURE_IDLE_MS = 420

export function CraftProcessStage({ entity }: { entity: CulturalEntity }) {
  const enhanced = useMediaQuery('(min-width: 801px) and (prefers-reduced-motion: no-preference)')
  const steps = entity.details.craft?.steps ?? []

  if (enhanced) {
    return <PinnedCraftProcess steps={steps} media={entity.media} />
  }

  return <NaturalCraftProcess steps={steps} media={entity.media} />
}

function PinnedCraftProcess({ steps, media }: { steps: CraftStep[]; media: CraftMedia[] }) {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<ScrollTrigger | null>(null)
  const activeRef = useRef(0)
  const [activeStep, setActiveStep] = useState(0)
  const step = steps[activeStep]
  const activeMedia = media[activeStep]

  useGSAP(() => {
    if (!sectionRef.current || !stageRef.current || steps.length < 2) return
    let wheelGestureActive = false
    let wheelGestureTimer: number | undefined
    let syncingFromWheel = false

    const scrollToStep = (index: number, behavior: ScrollBehavior = 'auto') => {
      const trigger = triggerRef.current
      if (!trigger) return
      const progress = index / (steps.length - 1)
      syncingFromWheel = true
      activeRef.current = index
      setActiveStep(index)
      window.scrollTo({
        top: trigger.start + (trigger.end - trigger.start) * progress,
        behavior,
      })
      requestAnimationFrame(() => {
        syncingFromWheel = false
      })
    }

    const finishWheelGestureSoon = () => {
      if (wheelGestureTimer !== undefined) window.clearTimeout(wheelGestureTimer)
      wheelGestureTimer = window.setTimeout(() => {
        wheelGestureActive = false
      }, WHEEL_GESTURE_IDLE_MS)
    }

    const trigger = ScrollTrigger.create({
      trigger: sectionRef.current,
      start: 'top top+=72',
      end: () => {
        const stepDistance = gsap.utils.clamp(160, 220, window.innerHeight * 0.2)
        return `+=${(steps.length - 1) * stepDistance}`
      },
      pin: stageRef.current,
      pinSpacing: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: ({ progress }) => {
        if (syncingFromWheel || wheelGestureActive) return
        const nextStep = Math.round(progress * (steps.length - 1))
        if (nextStep === activeRef.current) return
        activeRef.current = nextStep
        setActiveStep(nextStep)
      },
    })
    triggerRef.current = trigger

    const handleWheel = (event: WheelEvent) => {
      if (!trigger.isActive || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.deltaY === 0) return

      const direction = Math.sign(event.deltaY)
      const atFirstStep = activeRef.current === 0 && direction < 0
      const atLastStep = activeRef.current === steps.length - 1 && direction > 0
      if (atFirstStep || atLastStep) return

      event.preventDefault()
      finishWheelGestureSoon()
      if (wheelGestureActive) return

      wheelGestureActive = true
      const nextStep = nextCraftStep(activeRef.current, event.deltaY, steps.length)
      scrollToStep(nextStep)
    }
    stageRef.current.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      stageRef.current?.removeEventListener('wheel', handleWheel)
      if (wheelGestureTimer !== undefined) window.clearTimeout(wheelGestureTimer)
      triggerRef.current = null
      trigger.kill()
    }
  }, { scope: sectionRef, dependencies: [steps.length] })

  const selectStep = (index: number) => {
    const trigger = triggerRef.current
    if (!trigger) return
    activeRef.current = index
    setActiveStep(index)
    const progress = steps.length <= 1 ? 0 : index / (steps.length - 1)
    const top = trigger.start + (trigger.end - trigger.start) * progress
    window.scrollTo({ top, behavior: 'smooth' })
  }

  const accent = STEP_ACCENTS[activeStep % STEP_ACCENTS.length]
  const stageStyle = { '--craft-step-accent': accent } as CSSProperties
  const navigationStyle = {
    '--craft-nav-progress': steps.length <= 1 ? 0 : activeStep / (steps.length - 1),
  } as CSSProperties

  return (
    <section ref={sectionRef} className="craft-process-stage" aria-label="八道皮影制作工序">
      <ol className="visually-hidden">
        {steps.map((item, index) => (
          <li key={`${item.order}-${item.name}`}>
            第 {item.order} 步，{item.name}。{item.description ?? '步骤说明尚未核验。'}
            {media[index]?.caption ? `影像说明：${media[index].caption}` : ''}
          </li>
        ))}
      </ol>

      <div ref={stageRef} className="craft-process-stage__viewport" style={stageStyle}>
        <div className="craft-process-stage__inner">
          <header className="craft-process-stage__header">
            <div>
              <p className="page-eyebrow">EIGHT CRAFT BEATS</p>
              <span>滚动，观察材料如何获得轮廓与动作</span>
            </div>
            <nav aria-label="跳转到工序" style={navigationStyle}>
              {steps.map((item, index) => (
                <button
                  key={`${item.order}-${item.name}`}
                  type="button"
                  aria-current={activeStep === index ? 'step' : undefined}
                  onClick={() => selectStep(index)}
                  data-magnetic-target="true"
                  data-passed={index < activeStep || undefined}
                >
                  <i aria-hidden="true" />
                  <span>{String(item.order).padStart(2, '0')}</span>
                  <strong>{item.name}</strong>
                </button>
              ))}
            </nav>
          </header>

          <div className="craft-process-stage__body" aria-hidden="true">
            <div className="craft-process-stage__media">
              <div className="craft-process-stage__media-stack">
                {steps.map((item, index) => (
                  <div
                    className="craft-process-stage__media-layer"
                    data-active={activeStep === index || undefined}
                    key={`${item.order}-${media[index]?.assetId ?? 'missing'}`}
                  >
                    {media[index] ? (
                      <AuthenticatedImage
                        assetId={media[index].assetId}
                        profileCode={media[index].profileCode}
                        alt={media[index].altText}
                      />
                    ) : (
                      <div className="craft-process-stage__media-missing">当前工序影像待补充</div>
                    )}
                  </div>
                ))}
              </div>
              <div className="craft-process-stage__media-meta">
                <span>STEP {String(step?.order ?? activeStep + 1).padStart(2, '0')}</span>
                <p>{activeMedia?.caption ?? activeMedia?.altText ?? '当前工序影像说明待补充'}</p>
              </div>
            </div>

            {step && (
              <>
                <span className="craft-process-stage__number">{String(step.order).padStart(2, '0')}</span>
                <article className="craft-process-stage__copy" key={`${step.order}-${step.name}`}>
                  <p className="page-eyebrow">ACTIVE PROCESS</p>
                  <CraftKineticTitle
                    level={2}
                    mode="reveal"
                    paletteOffset={activeStep}
                    surface="stage"
                    title={step.name}
                  />
                  <p className="craft-process-stage__description">{step.description ?? '步骤说明尚未核验。'}</p>
                </article>
              </>
            )}
          </div>

          <footer className="craft-process-stage__footer">
            <span>{String(activeStep + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
            <div aria-hidden="true"><i style={{ transform: `scaleX(${(activeStep + 1) / steps.length})` }} /></div>
            <strong>{step?.name}</strong>
          </footer>
        </div>
      </div>
    </section>
  )
}

function NaturalCraftProcess({ steps, media }: { steps: CraftStep[]; media: CraftMedia[] }) {
  return (
    <section className="craft-process-flow" aria-label="八道皮影制作工序">
      <div className="craft-process-flow__inner">
        {steps.map((step, index) => (
          <article key={`${step.order}-${step.name}`} id={`craft-step-${step.order}`}>
            <div className="craft-process-flow__media">
              {media[index] ? (
                <AuthenticatedImage
                  assetId={media[index].assetId}
                  profileCode={media[index].profileCode}
                  alt={media[index].altText}
                />
              ) : (
                <div className="craft-process-stage__media-missing">当前工序影像待补充</div>
              )}
              <span>{String(step.order).padStart(2, '0')}</span>
            </div>
            <div className="craft-process-flow__copy">
              <p className="page-eyebrow">STEP {String(step.order).padStart(2, '0')}</p>
              <CraftKineticTitle
                level={2}
                mode="reveal"
                paletteOffset={index}
                surface="stage"
                title={step.name}
              />
              <p>{step.description ?? '步骤说明尚未核验。'}</p>
              <small>{media[index]?.caption ?? media[index]?.altText ?? '当前工序影像说明待补充'}</small>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
