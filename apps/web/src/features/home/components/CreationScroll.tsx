import { useRef } from 'react'
import { ScanLine } from 'lucide-react'
import { creationSteps } from '../homeContent'
import { gsap, useGSAP } from '../motion'
import { PuppetRig } from './PuppetRig'

export function CreationScroll() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const media = gsap.matchMedia()

      media.add(
        {
          motion: '(prefers-reduced-motion: no-preference)',
          desktop: '(min-width: 900px)',
        },
        (context) => {
          const { motion, desktop } = context.conditions ?? {}
          if (!motion || !desktop) return

          const steps = gsap.utils.toArray<HTMLElement>('[data-creation-step]')
          const nodes = gsap.utils.toArray<HTMLElement>('[data-rig-node]')
          const rods = gsap.utils.toArray<HTMLElement>('[data-puppet-rod]')
          const canvas = root.current?.querySelector<HTMLElement>('.creation-scroll__canvas')

          gsap.set(steps.slice(1), { autoAlpha: 0, y: 26 })
          gsap.set(nodes, { scale: 0, autoAlpha: 0 })
          gsap.set('[data-creation-candidates]', { autoAlpha: 0, scale: 0.94 })
          gsap.set('[data-creation-scan-status]', { autoAlpha: 0, y: 8 })

          const timeline = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
              trigger: root.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.65,
              invalidateOnRefresh: true,
            },
          })

          const phaseTimes = [0, 1.36, 2.22, 3.18, 4.08]
          creationSteps.slice(1).forEach((_, index) => {
            const next = index + 1
            timeline
              .to(steps[index], { autoAlpha: 0, y: -20, duration: 0.2 }, phaseTimes[next])
              .to(steps[next], { autoAlpha: 1, y: 0, duration: 0.26 }, phaseTimes[next] + 0.05)
          })

          timeline
            .to('[data-creation-scan]', {
              y: () => Math.max(0, (canvas?.clientHeight ?? 0) * 0.78),
              duration: 1.12,
            }, 0.08)
            .to('[data-creation-scan-status]', { autoAlpha: 1, y: 0, duration: 0.18 }, 1.28)
            .to('[data-creation-scan-status]', { color: '#e4c98a', duration: 0.18 }, 1.46)
            .to('[data-creation-candidates]', { autoAlpha: 0.32, scale: 1, duration: 0.32 }, 1.52)
            .to('[data-creation-candidates]', { autoAlpha: 0, scale: 1.04, duration: 0.26 }, 2.04)
            .to('[data-puppet-part="head"]', { x: 2, y: -52, rotate: -3, duration: 0.65 }, 2.22)
            .to('[data-puppet-part="left-arm"]', { x: -76, y: 18, rotate: -9, duration: 0.65 }, 2.22)
            .to('[data-puppet-part="right-arm"]', { x: 78, y: -4, rotate: 9, duration: 0.65 }, 2.22)
            .to('[data-puppet-part="body"]', { y: 28, duration: 0.65 }, 2.22)
            .to(rods, { autoAlpha: 0.22, duration: 0.3 }, 2.22)
            .to(nodes, { scale: 1, autoAlpha: 1, stagger: 0.06, duration: 0.38 }, 3.02)
            .to('[data-creation-bones]', { autoAlpha: 1, duration: 0.42 }, 3.1)
            .to('[data-puppet-part]', { x: 0, y: 0, rotate: 0, duration: 0.62 }, 3.72)
            .to(rods, { autoAlpha: 1, duration: 0.3 }, 3.9)
            .to('[data-puppet-part="left-arm"]', { rotate: -5, transformOrigin: '38% 42%', duration: 0.34 }, 4.18)
            .to('[data-puppet-part="right-arm"]', { rotate: 6, transformOrigin: '66% 40%', duration: 0.34 }, 4.18)
            .to('[data-puppet-figure]', { x: 18, rotate: 1.5, transformOrigin: '50% 78%', duration: 0.34 }, 4.18)
            .to('[data-puppet-figure]', { x: -5, rotate: -0.8, duration: 0.32 }, 4.52)
            .to('[data-puppet-figure]', { x: 0, rotate: 0, duration: 0.22 }, 4.84)

          gsap.to('[data-creation-progress]', {
            scaleX: 1,
            transformOrigin: 'left center',
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          })
        },
      )

      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="creation-scroll" id="create" aria-labelledby="create-title">
      <div className="creation-scroll__stage content-boundary">
        <div className="creation-scroll__intro">
          <p className="section-kicker section-kicker--dark">角色创作</p>
          <h2 id="create-title">不是生成一张图，<br />而是整理一个能登场的角色。</h2>
          <p><ScanLine size={16} aria-hidden="true" /> 本地流程示意 · 暂未连接 AI 或骨骼数据</p>
        </div>

        <div className="creation-scroll__canvas">
          <div className="creation-scroll__grid" aria-hidden="true" />
          <div className="creation-scroll__scan" data-creation-scan aria-hidden="true" />
          <span className="creation-scroll__scan-status" data-creation-scan-status aria-hidden="true">扫描完成 · 可拆分</span>
          <div className="creation-scroll__candidates" data-creation-candidates aria-hidden="true">
            <span /><span /><span />
          </div>
          <svg className="creation-scroll__bones" data-creation-bones viewBox="0 0 100 100" aria-hidden="true">
            <path d="M50 18 L50 55 L34 36 M50 33 L73 35 M50 55 L38 83 M50 55 L67 80" />
          </svg>
          <div className="creation-scroll__puppet" data-puppet-figure>
            <PuppetRig mode="articulated" alt="中国武将影偶被拆分为头部、身体和双臂，并标示基础连接点" />
          </div>
          <p className="creation-scroll__source">参考来源 · The Met Open Access · 1982.472.1</p>
        </div>

        <div className="creation-scroll__steps">
          {creationSteps.map((step) => (
            <article key={step.number} data-creation-step>
              <p>{step.number} / 05</p>
              <span>{step.short}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>

        <div className="creation-scroll__rail" role="list" aria-label="角色创作步骤">
          <span data-creation-progress aria-hidden="true" />
          {creationSteps.map((step) => <p role="listitem" key={step.number}>{step.short}</p>)}
        </div>
      </div>
    </section>
  )
}
