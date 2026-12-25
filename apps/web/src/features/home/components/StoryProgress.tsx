import { useRef } from 'react'
import { gsap, useGSAP } from '../motion'

export function StoryProgress() {
  const line = useRef<HTMLSpanElement>(null)

  useGSAP(() => {
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        line.current,
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            start: 0,
            end: 'max',
            scrub: 0.25,
          },
        },
      )
    })
    return () => media.revert()
  })

  return <div className="story-progress" aria-hidden="true"><span ref={line} /></div>
}
