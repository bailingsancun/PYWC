import { useRef } from 'react'
import { GitFork, ShieldCheck, Users } from 'lucide-react'
import { gsap, useGSAP } from '../motion'

export function CommunityConvergence() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const media = gsap.matchMedia()
      media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-community-branch]', {
          scaleX: 0,
          transformOrigin: 'left center',
          stagger: 0.1,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 70%', end: 'center 56%', scrub: true },
        })
        gsap.to('[data-community-photo="front"]', {
          yPercent: -10,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.7 },
        })
        gsap.to('[data-community-photo="back"]', {
          yPercent: 8,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.7 },
        })
      })
      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="community-flow" id="community" aria-labelledby="community-title">
      <div className="community-flow__grid content-boundary">
        <div className="community-flow__copy">
          <p className="scene-index scene-index--paper">第六幕 · 作品继续流动</p>
          <p className="section-kicker">创作社区</p>
          <h2 id="community-title">作品被看见，<br />来源也被看见。</h2>
          <p className="community-flow__lead">
            角色、故事、模板和授权关系在这里汇聚。社区不是素材终点，而是下一次理解与创作的起点。
          </p>
          <div className="community-flow__branches" aria-label="社区作品关系">
            <div><Users size={19} aria-hidden="true" /><span>角色与故事</span><i data-community-branch /></div>
            <div><GitFork size={19} aria-hidden="true" /><span>版本与衍生</span><i data-community-branch /></div>
            <div><ShieldCheck size={19} aria-hidden="true" /><span>来源与授权</span><i data-community-branch /></div>
          </div>
        </div>

        <div className="community-flow__media">
          <figure data-community-photo="back">
            <img src="/media/home/behind-scenes.webp" alt="幕后双手持杆操纵两个人物皮影" loading="lazy" />
            <figcaption>幕后 · 操演关系</figcaption>
          </figure>
          <figure data-community-photo="front">
            <img src="/media/home/performer.webp" alt="年轻的皮影操演者举起人物和马形影偶" loading="lazy" />
            <figcaption>台前 · 创作与分享</figcaption>
          </figure>
        </div>
      </div>
      <div className="community-flow__policy content-boundary">
        <p><span>01</span>私人项目默认不公开</p>
        <p><span>02</span>必要署名跟随作品</p>
        <p><span>03</span>衍生绑定原始版本</p>
      </div>
    </section>
  )
}
