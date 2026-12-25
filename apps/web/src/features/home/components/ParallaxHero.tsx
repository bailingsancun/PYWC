import { useRef } from 'react'
import Button from '@mui/material/Button'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { gsap, useGSAP } from '../motion'
import { PuppetRig } from './PuppetRig'

export function ParallaxHero() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const media = gsap.matchMedia()

      media.add(
        {
          motion: '(prefers-reduced-motion: no-preference)',
          desktop: '(min-width: 768px)',
        },
        (context) => {
          const { motion, desktop } = context.conditions ?? {}
          if (!motion || !desktop) return

          gsap
            .timeline({
              defaults: { ease: 'none' },
              scrollTrigger: {
                trigger: root.current,
                start: 'top top',
                end: 'bottom top',
                scrub: 0.65,
              },
            })
            .to('[data-hero-puppet]', { xPercent: -22, yPercent: 7, rotate: -2.4, scale: 1.07 }, 0)
            .to('[data-hero-shadow]', { xPercent: 24, yPercent: -5, rotate: 2.8, scale: 1.12 }, 0)
            .to('[data-hero-rod]', { xPercent: -9, rotate: -3 }, 0)
            .to('[data-hero-aperture]', { scaleX: 1.28, xPercent: -8 }, 0)
            .to('[data-hero-copy]', { yPercent: -24, autoAlpha: 0 }, 0.12)
            .to('[data-hero-archive]', { y: 0, autoAlpha: 1 }, 0.48)
            .to('[data-hero-cue]', { autoAlpha: 0 }, 0)
        },
      )

      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="parallax-hero" id="top" aria-labelledby="hero-title">
      <div className="parallax-hero__sticky">
        <div className="parallax-hero__paper" aria-hidden="true" />
        <div className="parallax-hero__aperture" data-hero-aperture aria-hidden="true" />
        <div className="parallax-hero__shadow" data-hero-shadow aria-hidden="true">
          <PuppetRig decorative showRods={false} />
        </div>
        <div className="parallax-hero__puppet" data-hero-puppet>
          <PuppetRig alt="大都会艺术博物馆收藏的十九世纪中国武将影偶，作为云上皮影首页的贯穿角色" />
        </div>
        <span className="parallax-hero__rod" data-hero-rod aria-hidden="true" />

        <div className="parallax-hero__content content-boundary" data-hero-copy>
          <p className="scene-index">第一幕 · 一件影偶醒来</p>
          <p className="eyebrow">皮影数字内容、创作与互动体验平台</p>
          <h1 id="hero-title">云上皮影</h1>
          <p className="parallax-hero__latin">CLOUD SHADOW</p>
          <p className="parallax-hero__lead">
            从馆藏出处，到关节骨架，<br />再到你写下的新戏。
          </p>
          <div className="parallax-hero__actions">
            <Button component={Link} to="/explore" variant="contained" endIcon={<ArrowDown size={18} aria-hidden="true" />}>
              开始探索
            </Button>
            <Button className="text-action" variant="text" href="#create" endIcon={<ArrowRight size={18} aria-hidden="true" />}>
              看它如何登场
            </Button>
          </div>
        </div>

        <aside className="parallax-hero__archive" data-hero-archive aria-label="首屏影偶来源">
          <span>馆藏编号</span>
          <strong>1982.472.1</strong>
          <span>The Met · Open Access</span>
        </aside>

        <a className="parallax-hero__cue" data-hero-cue href="#mission">
          <span>沿操纵杆向下</span>
          <ArrowDown size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
