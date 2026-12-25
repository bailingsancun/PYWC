import { useRef } from 'react'
import { ScanSearch } from 'lucide-react'
import { cultureChapters } from '../homeContent'
import { gsap, useGSAP } from '../motion'
import { PuppetRig } from './PuppetRig'

export function CultureExploration() {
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

          const chapters = gsap.utils.toArray<HTMLElement>('[data-culture-copy]')
          const markers = gsap.utils.toArray<HTMLElement>('[data-culture-marker]')
          const callouts = gsap.utils.toArray<HTMLElement>('[data-culture-callout]')

          gsap.set(chapters.slice(1), { autoAlpha: 0, y: 28 })
          gsap.set(callouts.slice(1), { autoAlpha: 0, scale: 0.88 })
          gsap.set(markers.slice(1), { opacity: 0.38 })

          const timeline = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
              trigger: root.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          })

          cultureChapters.slice(1).forEach((_, index) => {
            const next = index + 1
            timeline
              .to(chapters[index], { autoAlpha: 0, y: -22, duration: 0.2 }, next)
              .to(callouts[index], { autoAlpha: 0, scale: 0.88, duration: 0.18 }, next)
              .to(chapters[next], { autoAlpha: 1, y: 0, duration: 0.28 }, next + 0.06)
              .to(callouts[next], { autoAlpha: 1, scale: 1, duration: 0.24 }, next + 0.08)
              .to(markers[index], { opacity: 0.38, duration: 0.18 }, next)
              .to(markers[next], { opacity: 1, duration: 0.18 }, next)
          })

          timeline
            .to('[data-culture-puppet]', { scale: 1.04, xPercent: -5, duration: 1 }, 0)
            .to('[data-culture-puppet]', { rotate: -1.2, xPercent: -2, duration: 1 }, 1)
            .to('[data-culture-puppet]', { rotate: 1.3, xPercent: -4, yPercent: -2, duration: 1 }, 2)
            .to('[data-culture-puppet]', { rotate: 0, scale: 1.01, xPercent: -3, yPercent: 0, duration: 1 }, 3)

          gsap.to('[data-culture-progress]', {
            scaleY: 1,
            ease: 'none',
            transformOrigin: 'center top',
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
    <section ref={root} className="culture-scroll" id="explore" aria-labelledby="explore-title">
      <div className="culture-scroll__stage content-boundary">
        <div className="culture-scroll__rail" aria-hidden="true"><span data-culture-progress /></div>

        <div className="culture-scroll__object">
          <p className="culture-scroll__object-label"><ScanSearch size={16} /> 同一件影偶，四种阅读方式</p>
          <div className="culture-scroll__puppet" data-culture-puppet>
            <PuppetRig alt="大都会艺术博物馆收藏的中国武将影偶，页面依次标注它的地域、人物、剧目与工艺信息" />
          </div>
          <div className="culture-scroll__callouts" aria-hidden="true">
            <span className="culture-callout culture-callout--region" data-culture-callout>地域线索<i /></span>
            <span className="culture-callout culture-callout--identity" data-culture-callout>冠饰与身份<i /></span>
            <span className="culture-callout culture-callout--story" data-culture-callout>角色与剧目<i /></span>
            <span className="culture-callout culture-callout--craft" data-culture-callout>镂刻与缀结<i /></span>
          </div>
          <p className="culture-scroll__source">中国武将影偶 · 19 世纪 · The Met 1982.472.1</p>
        </div>

        <div className="culture-scroll__copy">
          <div className="culture-scroll__heading">
            <p className="section-kicker">文化探索</p>
            <h2 id="explore-title">不只看见一件藏品，<br />还看见它身后的关系。</h2>
          </div>

          <div className="culture-scroll__chapters">
            {cultureChapters.map((chapter, index) => (
              <article key={chapter.label} data-culture-copy>
                <p className="culture-scroll__number">{String(index + 1).padStart(2, '0')} / {chapter.label}</p>
                <h3>{chapter.title}</h3>
                <p>{chapter.body}</p>
                <dl>
                  {chapter.metadata.map(([term, value]) => (
                    <div key={term}><dt>{term}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </article>
            ))}
          </div>

          <ol className="culture-scroll__nav" aria-label="文化探索章节">
            {cultureChapters.map((chapter, index) => (
              <li key={chapter.label} data-culture-marker>
                <span>{String(index + 1).padStart(2, '0')}</span>{chapter.label}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
