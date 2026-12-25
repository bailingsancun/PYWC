import { useRef } from 'react'
import Button from '@mui/material/Button'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { gsap, useGSAP } from '../motion'

export function ClosingCta() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const media = gsap.matchMedia()
      media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '[data-closing-image]',
          { yPercent: -8, scale: 1.08 },
          {
            yPercent: 8,
            scale: 1,
            ease: 'none',
            scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.7 },
          },
        )
        gsap.from('[data-closing-copy]', {
          y: 56,
          autoAlpha: 0,
          ease: 'power2.out',
          scrollTrigger: { trigger: root.current, start: 'top 68%', end: 'top 42%', scrub: 0.5 },
        })
      })
      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="closing-cta" aria-labelledby="closing-title">
      <img
        data-closing-image
        src="/media/home/live-stage.webp"
        alt="幕布上正在演出的中国皮影人物，操纵杆和角色动作清晰可见"
        loading="lazy"
      />
      <div className="closing-cta__veil" aria-hidden="true" />
      <div className="closing-cta__copy content-boundary" data-closing-copy>
        <p className="scene-index">尾声 · 下一幕由你写下</p>
        <p className="section-kicker section-kicker--dark">云上皮影</p>
        <h2 id="closing-title">从一件影偶开始，<br />进入属于你的光影世界。</h2>
        <div>
          <Button component={Link} to="/explore" variant="contained" endIcon={<ArrowRight size={18} aria-hidden="true" />} data-magnetic-target="true">
            开始探索
          </Button>
          <Button className="stage-button" variant="outlined" href="#create" endIcon={<Sparkles size={18} aria-hidden="true" />} data-magnetic-target="true">
            进入创作
          </Button>
        </div>
      </div>
    </section>
  )
}
