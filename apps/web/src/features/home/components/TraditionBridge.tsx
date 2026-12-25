import { useRef } from 'react'
import { Layers3, ShieldCheck, Sparkles } from 'lucide-react'
import { gsap, useGSAP } from '../motion'

const principles = [
  { icon: ShieldCheck, title: '可信地阅读', body: '事实、来源、收藏与许可始终同行。' },
  { icon: Sparkles, title: '自由地创作', body: '从影像出发，整理为可继续使用的角色。' },
  { icon: Layers3, title: '在多端继续', body: '一份内容与资产，进入不同体验场景。' },
]

export function TraditionBridge() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const media = gsap.matchMedia()
      media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.to('[data-bridge-image="one"]', {
          yPercent: -17,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.8 },
        })
        gsap.to('[data-bridge-image="two"]', {
          yPercent: 13,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.8 },
        })
        gsap.from('[data-bridge-line]', {
          scaleX: 0,
          transformOrigin: 'left center',
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 72%', end: 'center center', scrub: true },
        })
      })
      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="tradition-bridge" id="mission" aria-labelledby="mission-title">
      <div className="tradition-bridge__intro content-boundary">
        <p className="scene-index scene-index--paper">第二幕 · 从一张幕布穿过</p>
        <p className="section-kicker">我们的出发点</p>
        <h2 id="mission-title">不是把传统放进屏幕，<br />而是让它重新发生联系。</h2>
        <span className="tradition-bridge__line" data-bridge-line aria-hidden="true" />
      </div>

      <div className="tradition-bridge__collage content-boundary">
        <figure className="tradition-bridge__image tradition-bridge__image--one" data-bridge-image="one">
          <img
            src="/media/home/met-official.webp"
            alt="大都会艺术博物馆收藏的中国诙谐官员影偶"
            loading="lazy"
          />
          <figcaption>传统藏品 · 可追溯来源</figcaption>
        </figure>
        <div className="tradition-bridge__statement">
          <p>云上皮影以文化内容为底座，把阅读、创作、展示和互动连接起来。</p>
          <p>每一条事实有来处，每一份创作有归属，每一种体验都能回到清晰可读的内容。</p>
        </div>
        <figure className="tradition-bridge__image tradition-bridge__image--two" data-bridge-image="two">
          <img
            src="/media/home/behind-scenes.webp"
            alt="幕后双手持杆操纵两个人物皮影"
            loading="lazy"
          />
          <figcaption>当代操演 · 手与影仍在场</figcaption>
        </figure>
      </div>

      <div className="tradition-bridge__principles content-boundary">
        {principles.map(({ icon: Icon, title, body }, index) => (
          <article key={title}>
            <span>0{index + 1}</span>
            <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
