import { useRef } from 'react'
import { Captions, Film, Music2, Play } from 'lucide-react'
import { storyBeats } from '../homeContent'
import { gsap, useGSAP } from '../motion'
import { PuppetRig } from './PuppetRig'

export function StoryTimeline() {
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

          const beats = gsap.utils.toArray<HTMLElement>('[data-story-beat]')
          gsap.set(beats.slice(1), { autoAlpha: 0, y: 20 })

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

          storyBeats.slice(1).forEach((_, index) => {
            timeline
              .to(beats[index], { autoAlpha: 0, y: -16, duration: 0.18 }, index + 1)
              .to(beats[index + 1], { autoAlpha: 1, y: 0, duration: 0.24 }, index + 1.04)
          })

          timeline
            .to('[data-story-curtain="left"]', { xPercent: -72, duration: 0.8 }, 0)
            .to('[data-story-curtain="right"]', { xPercent: 72, duration: 0.8 }, 0)
            .fromTo('[data-story-puppet]', { xPercent: -42 }, { xPercent: 54, rotate: 1.8, duration: 3.3 }, 0.25)
            .fromTo('[data-story-shadow]', { xPercent: -12 }, { xPercent: 26, scale: 1.08, duration: 3.3 }, 0.25)
            .to('[data-story-caption]', { autoAlpha: 1, y: 0, duration: 0.32 }, 1.35)
            .to('[data-story-caption]', { autoAlpha: 0, y: -12, duration: 0.24 }, 2.7)

          gsap.to('[data-story-playhead]', {
            left: '100%',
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
    <section ref={root} className="story-scroll" aria-labelledby="story-title">
      <div className="story-scroll__stage">
        <div className="story-scroll__screen">
          <img className="story-scroll__memory" src="/media/home/story-crane-turtle.webp" alt="" aria-hidden="true" loading="lazy" />
          <div className="story-scroll__light" aria-hidden="true" />
          <div className="story-scroll__shadow" data-story-shadow aria-hidden="true"><PuppetRig decorative showRods={false} /></div>
          <div className="story-scroll__puppet" data-story-puppet><PuppetRig alt="中国武将影偶沿幕布进入故事场景" /></div>
          <div className="story-scroll__curtain story-scroll__curtain--left" data-story-curtain="left" aria-hidden="true" />
          <div className="story-scroll__curtain story-scroll__curtain--right" data-story-curtain="right" aria-hidden="true" />
          <p className="story-scroll__caption" data-story-caption>一根操纵杆，从关节延伸为故事的时间。</p>
        </div>

        <div className="story-scroll__copy content-boundary">
          <p className="section-kicker section-kicker--dark">故事视频</p>
          <h2 id="story-title">角色走上幕布，<br />故事才真正开始。</h2>
          <div className="story-scroll__beats">
            {storyBeats.map((beat) => (
              <article key={beat.time} data-story-beat>
                <p>{beat.time} · {beat.label}</p>
                <p>{beat.caption}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="story-scroll__timeline" aria-label="故事视频时间线示意">
          <div className="story-scroll__timeline-head">
            <span><Play size={15} fill="currentColor" aria-hidden="true" /> 00:00:14</span>
            <span>视频草稿 · 本地预览</span>
          </div>
          <div className="story-scroll__track">
            <span><Film size={15} aria-hidden="true" /> 场景与角色</span><div><i /><i /><i /></div>
          </div>
          <div className="story-scroll__track">
            <span><Captions size={15} aria-hidden="true" /> 字幕</span><div><i /><i /></div>
          </div>
          <div className="story-scroll__track">
            <span><Music2 size={15} aria-hidden="true" /> 声音</span><div><i /><i /><i /><i /></div>
          </div>
          <b className="story-scroll__playhead" data-story-playhead aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
