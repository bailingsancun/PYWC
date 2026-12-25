import { useRef, useState } from 'react'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import { ArrowRight, X } from 'lucide-react'
import { ecosystemProducts, type EcosystemProduct } from '../homeContent'
import { gsap, useGSAP } from '../motion'

export function EcosystemReveal() {
  const root = useRef<HTMLElement>(null)
  const [selected, setSelected] = useState<EcosystemProduct | null>(null)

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

          const track = root.current?.querySelector<HTMLElement>('[data-ecosystem-track]')
          const viewport = root.current?.querySelector<HTMLElement>('[data-ecosystem-viewport]')
          if (!track || !viewport) return

          const cards = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-ecosystem-card]') ?? [])
          const cardImages = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-ecosystem-image]') ?? [])
          const progress = root.current?.querySelector<HTMLElement>('[data-ecosystem-progress]')
          const rotations = [-7, 5, -4, 6, -5]
          const verticalOffsets = [42, -28, 54, -16, 34]
          const centeredTrackX = (card: HTMLElement) => {
            const currentX = Number(gsap.getProperty(track, 'x')) || 0
            const trackLeft = track.getBoundingClientRect().left - currentX
            const viewportCenter = viewport.getBoundingClientRect().left + viewport.clientWidth / 2
            const cardCenter = trackLeft + card.offsetLeft + card.offsetWidth / 2
            return viewportCenter - cardCenter
          }

          const firstCard = cards[0]
          const lastCard = cards.at(-1)
          if (!firstCard || !lastCard) return

          gsap.set(cards, {
            rotate: (index) => rotations[index] ?? 0,
            y: (index) => verticalOffsets[index] ?? 0,
            transformOrigin: '50% 54%',
          })

          const horizontalTween = gsap.fromTo(
            track,
            { x: () => centeredTrackX(firstCard) },
            {
              x: () => centeredTrackX(lastCard),
              ease: 'none',
              scrollTrigger: {
                trigger: root.current,
                start: 'top top',
                end: 'bottom bottom',
                scrub: 0.7,
                invalidateOnRefresh: true,
              },
            },
          )

          cards.forEach((card, index) => {
            gsap.fromTo(
              card,
              { filter: 'blur(3px)', opacity: 0.5, scale: 0.88 },
              {
                filter: 'blur(0px)',
                opacity: 1,
                scale: 1.03,
                rotate: (rotations[index] ?? 0) * 0.35,
                scrollTrigger: {
                  trigger: card,
                  containerAnimation: horizontalTween,
                  start: 'center center+=260',
                  end: 'center center+=80',
                  scrub: true,
                },
              },
            )
            gsap.to(card, {
              filter: 'blur(3px)',
              opacity: 0.5,
              scale: 0.88,
              rotate: (rotations[index] ?? 0) * -0.25,
              scrollTrigger: {
                trigger: card,
                containerAnimation: horizontalTween,
                start: 'center center-=80',
                end: 'center center-=260',
                scrub: true,
              },
            })
          })

          gsap.fromTo(cardImages, { xPercent: -9 }, {
            xPercent: 9,
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          })

          if (progress) {
            gsap.fromTo(
              progress,
              { scaleX: 0, transformOrigin: 'left center' },
              {
                scaleX: 1,
                ease: 'none',
                scrollTrigger: {
                  trigger: root.current,
                  start: 'top top',
                  end: 'bottom bottom',
                  scrub: true,
                },
              },
            )
          }

          gsap.to('[data-ecosystem-backdrop]', {
            xPercent: -14,
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          })

          gsap.fromTo(
            '[data-ecosystem-rod]',
            { scaleX: 0, transformOrigin: 'left center' },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: root.current,
                start: 'top top',
                end: 'bottom bottom',
                scrub: true,
              },
            },
          )
        },
      )
      return () => media.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="ecosystem-flow" id="ecosystem" aria-labelledby="ecosystem-title">
      <div className="ecosystem-flow__viewport" data-ecosystem-viewport>
        <div className="ecosystem-flow__backdrop" data-ecosystem-backdrop aria-hidden="true">
          <span>一件影偶</span><span>多种舞台</span>
        </div>
        <div className="ecosystem-flow__heading content-boundary">
          <div>
            <p className="scene-index scene-index--paper">第七幕 · 一根操纵杆，抵达不同场景</p>
            <p className="section-kicker">多端生态</p>
            <h2 id="ecosystem-title">同一件影偶，<br />在不同幕布继续演出。</h2>
          </div>
          <p>从阅读、展陈到游戏和移动操演，内容关系保持相通，体验随着屏幕改变。</p>
        </div>

        <div className="ecosystem-flow__track-wrap content-boundary">
          <div className="ecosystem-flow__rod" data-ecosystem-rod aria-hidden="true" />
          <div className="ecosystem-flow__track" data-ecosystem-track>
            {ecosystemProducts.map((product) => {
              const Icon = product.icon
              return (
                <button
                  className="ecosystem-card"
                  key={product.title}
                  type="button"
                  data-ecosystem-card
                  onClick={() => setSelected(product)}
                  aria-label={`查看${product.title}介绍`}
                >
                  <span className="ecosystem-card__signal">{product.signal}</span>
                  <span className="ecosystem-card__media">
                    <img src={product.image} alt={product.imageAlt} loading="lazy" data-ecosystem-image />
                  </span>
                  <span className="ecosystem-card__meta">
                    <span className="ecosystem-card__icon"><Icon size={22} strokeWidth={1.5} aria-hidden="true" /></span>
                    <span><span className="ecosystem-card__eyebrow">{product.eyebrow}</span><strong>{product.title}</strong></span>
                  </span>
                  <span className="ecosystem-card__hint">悬停查看 · 点击展开 <ArrowRight size={14} aria-hidden="true" /></span>
                  <span className="ecosystem-card__body">{product.body}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="ecosystem-flow__scroll-note content-boundary" aria-hidden="true">
          <span>沿操纵杆横向浏览</span><i data-ecosystem-progress />
        </div>
      </div>

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        aria-labelledby="ecosystem-dialog-title"
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle id="ecosystem-dialog-title" sx={{ pr: 7, fontFamily: 'var(--cs-sys-font-display)' }}>
          {selected?.title}
          <Tooltip title="关闭介绍">
            <IconButton
              aria-label="关闭介绍"
              onClick={() => setSelected(null)}
              sx={{ position: 'absolute', right: 16, top: 12 }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </Tooltip>
        </DialogTitle>
        <DialogContent dividers>
          <p className="ecosystem-dialog__eyebrow">{selected?.signal} · {selected?.eyebrow}</p>
          <p className="ecosystem-dialog__body">{selected?.body}</p>
          <p className="ecosystem-dialog__note">当前为产品体验边界示意，真实内容与账号资产将在后续服务接入后同步。</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelected(null)} variant="contained">知道了</Button>
        </DialogActions>
      </Dialog>
    </section>
  )
}
