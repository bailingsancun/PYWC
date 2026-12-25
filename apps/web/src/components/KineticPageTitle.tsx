import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react'
import { LottieMotion } from './LottieMotion'

type KineticPageTitleProps = {
  className?: string
  speed?: number
  title: string
}

const punctuation = new Set(['，', '。', '、', '；', '：', '！', '？', ',', '.', ':', ';'])

function glyphAdvance(character: string) {
  if (character === ' ') return 40
  if (punctuation.has(character)) return 68
  return /[\u0000-\u00ff]/.test(character) ? 64 : 114
}

const easeOut = {
  i: { x: [0.34], y: [0.94] },
  o: { x: [0.2], y: [0.75] },
}

export function createKineticTitleAnimation(title: string) {
  const characters = Array.from(title)
  const positions: number[] = []
  let cursor = 30
  characters.forEach((character) => {
    positions.push(cursor)
    cursor += glyphAdvance(character)
  })
  const width = Math.max(520, cursor + 30)
  const layers = characters.map((character, index) => {
    const start = 10 + index * 3
    const peak = start + 8
    const settle = start + 22
    const returnStart = 146 + (characters.length - index - 1) * 3
    const returnPeak = returnStart + 8
    const returnSettle = returnStart + 22
    const x = positions[index]
    const lift = punctuation.has(character) ? 4 : index % 2 === 0 ? 9 : 7
    const rotation = punctuation.has(character) ? 0.35 : index % 2 === 0 ? -0.75 : 0.65

    return {
      ddd: 0,
      ind: index + 1,
      ty: 5,
      nm: `Title glyph ${index + 1}`,
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [rotation], ...easeOut },
            { t: start, s: [rotation], e: [rotation], ...easeOut },
            { t: peak, s: [rotation], e: [0], ...easeOut },
            { t: settle, s: [0], e: [0], ...easeOut },
            { t: returnStart, s: [0], e: [-rotation * 0.72], ...easeOut },
            { t: returnPeak, s: [-rotation * 0.72], e: [0], ...easeOut },
            { t: returnSettle, s: [0], e: [0], ...easeOut },
            { t: 240, s: [0] },
          ],
        },
        p: {
          a: 1,
          k: [
            { t: 0, s: [x, 126, 0], e: [x, 126 - lift, 0], ...easeOut },
            { t: start, s: [x, 126 - lift, 0], e: [x, 126 - lift, 0], ...easeOut },
            { t: peak, s: [x, 126 - lift, 0], e: [x, 126, 0], ...easeOut },
            { t: settle, s: [x, 126, 0], e: [x, 126, 0], ...easeOut },
            { t: returnStart, s: [x, 126, 0], e: [x, 126 + lift * 0.55, 0], ...easeOut },
            { t: returnPeak, s: [x, 126 + lift * 0.55, 0], e: [x, 126, 0], ...easeOut },
            { t: returnSettle, s: [x, 126, 0], e: [x, 126, 0], ...easeOut },
            { t: 240, s: [x, 126, 0] },
          ],
        },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [100, 100, 100], e: [100, 104, 100], ...easeOut },
            { t: start, s: [100, 104, 100], e: [100, 104, 100], ...easeOut },
            { t: peak, s: [100, 104, 100], e: [100, 100, 100], ...easeOut },
            { t: settle, s: [100, 100, 100], e: [100, 100, 100], ...easeOut },
            { t: returnStart, s: [100, 100, 100], e: [100, 98, 100], ...easeOut },
            { t: returnPeak, s: [100, 98, 100], e: [100, 100, 100], ...easeOut },
            { t: returnSettle, s: [100, 100, 100], e: [100, 100, 100], ...easeOut },
            { t: 240, s: [100, 100, 100] },
          ],
        },
      },
      t: {
        d: { k: [{ s: { s: 92, f: 'CloudShadowDisplay', t: character, j: 0, tr: 0, lh: 108, ls: 0, fc: [0.14, 0.1, 0.1] }, t: 0 }] },
        p: {},
        m: { g: 1, a: { a: 0, k: [0, 0] } },
        a: [],
      },
      ip: 0,
      op: 240,
      st: 0,
      bm: 0,
    }
  })

  layers.push({
    ddd: 0,
    ind: characters.length + 1,
    ty: 4,
    nm: 'Ink light finish',
    sr: 1,
    ks: {
      o: { a: 1, k: [{ t: 0, s: [0], e: [0], ...easeOut }, { t: 126, s: [0], e: [48], ...easeOut }, { t: 148, s: [48], e: [0], ...easeOut }, { t: 196, s: [0], e: [0], ...easeOut }, { t: 240, s: [0] }] },
      r: { a: 0, k: 0 },
      p: { a: 0, k: [width / 2, 158, 0] },
      a: { a: 0, k: [0, 0, 0] },
      s: { a: 0, k: [100, 100, 100] },
    },
    shapes: [{
      ty: 'gr',
      it: [
        { ty: 'sh', ks: { a: 0, k: { i: [[0, 0], [-width * 0.13, 5], [-width * 0.12, -4]], o: [[width * 0.12, -4], [width * 0.13, 5], [0, 0]], v: [[-width * 0.46, 2], [0, -2], [width * 0.46, 1]], c: false } } },
        { ty: 'st', c: { a: 0, k: [0.69, 0.25, 0.23, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 2.2 }, lc: 2, lj: 2 },
        { ty: 'tm', s: { a: 1, k: [{ t: 126, s: [0], e: [0], ...easeOut }, { t: 166, s: [0], e: [100], ...easeOut }, { t: 196, s: [100] }] }, e: { a: 1, k: [{ t: 126, s: [0], e: [100], ...easeOut }, { t: 166, s: [100], e: [100], ...easeOut }, { t: 196, s: [100] }] }, o: { a: 0, k: 0 }, m: 1 },
      ],
    }],
    ip: 0,
    op: 240,
    st: 0,
  } as never)

  return {
    v: '5.13.0',
    fr: 30,
    ip: 0,
    op: 240,
    w: width,
    h: 180,
    nm: `Cloud Shadow title - ${title}`,
    ddd: 0,
    fonts: { list: [{ fName: 'CloudShadowDisplay', fFamily: 'ZCOOL XiaoWei', fStyle: 'Regular', ascent: 75 }] },
    assets: [],
    layers,
    markers: [],
  }
}

export function KineticPageTitle({ className, speed = 1, title }: KineticPageTitleProps) {
  const [ready, setReady] = useState(false)
  const animation = useMemo(() => createKineticTitleAnimation(title), [title])
  const glyphCount = Array.from(title).length
  const handleReady = useCallback(() => setReady(true), [])
  const hasRenderedGlyphs = useCallback((host: HTMLDivElement) => (
    Array.from(host.querySelectorAll('svg text'))
      .filter((glyph) => glyph.getBoundingClientRect().width > 0)
      .length >= glyphCount
  ), [glyphCount])

  useEffect(() => setReady(false), [title])

  return (
    <div
      className={`kinetic-page-title${className ? ` ${className}` : ''}`}
      data-ready={ready || undefined}
      style={{ aspectRatio: `${animation.w} / ${animation.h}` }}
    >
      <h1>
        {Array.from(title).map((character, index) => (
          <span
            className="kinetic-page-title__glyph"
            key={`${character}-${index}`}
            style={{ '--kinetic-title-glyph': index } as CSSProperties}
          >
            {character}
          </span>
        ))}
      </h1>
      <LottieMotion
        animationData={animation as unknown as Record<string, unknown>}
        ariaLabel={`${title}标题动画`}
        className="kinetic-page-title__motion"
        decorative
        onReady={handleReady}
        readyWhen={hasRenderedGlyphs}
        reducedMotionFrame={96}
        speed={speed}
      />
    </div>
  )
}
