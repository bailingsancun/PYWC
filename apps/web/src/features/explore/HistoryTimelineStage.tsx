import { useGSAP } from '@gsap/react'
import useMediaQuery from '@mui/material/useMediaQuery'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight } from 'lucide-react'
import { type CSSProperties, useRef } from 'react'
import { Link } from 'react-router-dom'
import type { CulturalEntitySummary } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { KineticPageTitle } from '../../components/KineticPageTitle'
import { HistoryAtmosphere } from './HistoryAtmosphere'

gsap.registerPlugin(ScrollTrigger, useGSAP)

type HistoryEvent = CulturalEntitySummary

export function HistoryTimelineStage({ events }: { events: HistoryEvent[] }) {
  const enhanced = useMediaQuery('(min-width: 801px) and (prefers-reduced-motion: no-preference)', { noSsr: true })

  if (enhanced) return <PinnedHistoryPanorama events={events} />
  return <NaturalHistoryTimeline events={events} />
}

function PinnedHistoryPanorama({ events }: { events: HistoryEvent[] }) {
  const sectionRef = useRef<HTMLElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!sectionRef.current || !viewport || !track) return

    const distance = () => Math.max(0, track.scrollWidth - viewport.clientWidth)
    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: sectionRef.current,
        start: 'top top+=72',
        end: () => `+=${Math.max(4600, distance() * 1.08)}`,
        pin: viewport,
        pinSpacing: true,
        scrub: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: ({ progress }) => {
          viewport.style.setProperty('--history-panorama-progress', String(progress))
        },
      },
    })

    const mediaTweens = gsap.utils.toArray<HTMLElement>('.history-panorama__media', track).map((media) => (
      gsap.fromTo(media, { xPercent: -9 }, {
        xPercent: 9,
        ease: 'none',
        scrollTrigger: {
          trigger: media.closest('.history-panorama__event'),
          containerAnimation: tween,
          start: 'left right',
          end: 'right left',
          scrub: true,
        },
      })
    ))

    return () => {
      mediaTweens.forEach((mediaTween) => {
        mediaTween.scrollTrigger?.kill()
        mediaTween.kill()
      })
      tween.scrollTrigger?.kill()
      tween.kill()
    }
  }, { scope: sectionRef, dependencies: [events.length] })

  const trackStyle = { '--history-event-count': events.length } as CSSProperties

  return (
    <section className="history-panorama" ref={sectionRef} aria-label="皮影历史时间轴">
      <HistoryAccessibleOutline events={events} />
      <div className="history-panorama__viewport" ref={viewportRef}>
        <HistoryAtmosphere />
        <div className="history-panorama__topline">
          <span>HISTORY / 05</span>
          <span>{String(events.length).padStart(2, '0')} ARCHIVE RECORDS</span>
        </div>

        <div className="history-panorama__track" ref={trackRef} style={trackStyle}>
          <HistoryIntro heroEvent={events[0]} />
          <aside className="history-panorama__thesis">
            <p className="page-eyebrow">A CHRONICLE IN LIGHT</p>
            <strong>皮影的发展并非一条没有断点的直线。</strong>
            <p>传说、文献记录、区域传播、停演与复兴共同组成今天能够看到的历史轮廓。每张图片只承担章节视觉，不替代事件证据。</p>
          </aside>

          {events.map((event, index) => (
            <article className="history-panorama__event" data-lane={index % 2 === 0 ? 'upper' : 'lower'} key={event.id}>
              <span className="history-panorama__record" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <div className="history-panorama__media" aria-hidden="true">
                {event.media[0] ? (
                  <AuthenticatedImage assetId={event.media[0].assetId} profileCode={event.media[0].profileCode} alt="" lazy />
                ) : <span>影像待补充</span>}
              </div>
              <div className="history-panorama__event-copy">
                <p className="history-panorama__date">{event.periodCode ?? '年代待考'}</p>
                <p className="page-eyebrow">RECORD {String(index + 1).padStart(2, '0')}</p>
                <h2>{event.name}</h2>
                <p>{event.summary ?? '该节点暂无已核验摘要。'}</p>
                <Link to={`/archive/${event.id}`} data-magnetic-target="true" aria-label={`查阅${event.name}的档案与来源`}>档案与来源 <ArrowRight size={17} /></Link>
              </div>
              <i className="history-panorama__node" aria-hidden="true" />
            </article>
          ))}

          <div className="history-panorama__closing" aria-hidden="true">
            <span>未完待续</span>
          </div>
        </div>

        <div className="history-panorama__orbit" aria-hidden="true">
          <svg className="history-panorama__orbit-path" viewBox="0 0 760 380" preserveAspectRatio="none">
            <path className="history-panorama__orbit-path-base" d="M2 378 A378 378 0 0 1 758 378" />
            <path className="history-panorama__orbit-path-flow" d="M2 378 A378 378 0 0 1 758 378" />
          </svg>
          <span className="history-panorama__orbit-marker"><ArrowRight /></span>
        </div>
        <div className="history-panorama__progress" aria-hidden="true"><i /></div>
      </div>
    </section>
  )
}

function HistoryIntro({ heroEvent }: { heroEvent?: HistoryEvent }) {
  return (
    <header className="history-panorama__intro">
      <div className="history-panorama__intro-figure" aria-hidden="true">
        {heroEvent?.media[0] && (
          <AuthenticatedImage assetId={heroEvent.media[0].assetId} profileCode={heroEvent.media[0].profileCode} alt="" />
        )}
        <span>SHADOW<br />PUPPETRY</span>
      </div>
      <div className="history-panorama__intro-copy">
        <p className="page-eyebrow">HISTORY OF CHINESE SHADOW PUPPETRY</p>
        <KineticPageTitle speed={1.35} title="一幕光影，千年流转" />
        <p>从起源传说到非遗名录，八段记录沿时间展开。向下滚动，年代将在同一条横向脉络中依次经过幕前。</p>
      </div>
    </header>
  )
}

function NaturalHistoryTimeline({ events }: { events: HistoryEvent[] }) {
  return (
    <>
      <header className="history-mobile-intro">
        <p className="page-eyebrow">HISTORY / 05</p>
        <KineticPageTitle speed={1.35} title="一幕光影，千年流转" />
        <p>从起源传说到非遗名录，八段记录沿时间展开。图片承担时代氛围，事实仍以节点中的来源与审核状态为准。</p>
      </header>
      <section className="history-flow" aria-label="皮影历史时间轴">
        {events.map((event, index) => (
          <article key={event.id}>
            <div className="history-flow__media">
              {event.media[0] ? <AuthenticatedImage assetId={event.media[0].assetId} profileCode={event.media[0].profileCode} alt={event.media[0].altText} lazy /> : <div className="history-flow__missing">本阶段影像资料待补充</div>}
              <span>{String(index + 1).padStart(2, '0')}</span>
            </div>
            <div className="history-flow__copy">
              <p className="history-flow__date">{event.periodCode ?? '年代待考'}</p>
              <p className="page-eyebrow">RECORD {String(index + 1).padStart(2, '0')}</p>
              <h2>{event.name}</h2>
              <p>{event.summary ?? '该节点暂无已核验摘要。'}</p>
              <small>{event.media[0]?.caption ?? '本阶段暂无可靠影像，保留资料缺口。'}</small>
              <Link to={`/archive/${event.id}`} data-magnetic-target="true">查阅档案与来源 <ArrowRight size={18} /></Link>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}

function HistoryAccessibleOutline({ events }: { events: HistoryEvent[] }) {
  return (
    <ol className="visually-hidden">
      {events.map((event) => (
        <li key={event.id}>
          {event.periodCode ?? '年代待考'}，{event.name}。{event.summary ?? '该节点暂无已核验摘要。'}
          {event.media[0]?.caption ? `影像说明：${event.media[0].caption}` : '本阶段暂无可靠影像。'}
        </li>
      ))}
    </ol>
  )
}
