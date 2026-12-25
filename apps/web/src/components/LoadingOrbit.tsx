import { type CSSProperties, useCallback, useState } from 'react'
import { LottieMotion } from './LottieMotion'

type LoadingOrbitProps = {
  className?: string
  decorative?: boolean
  label?: string
  size?: 'compact' | 'regular' | 'large'
}

export function LoadingOrbit({
  className = '',
  decorative = true,
  label = '正在加载',
  size = 'regular',
}: LoadingOrbitProps) {
  const [ready, setReady] = useState(false)
  const handleReady = useCallback(() => setReady(true), [])

  return (
    <div
      className={`loading-orbit loading-orbit--${size} ${className}`.trim()}
      data-ready={ready || undefined}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
    >
      <span className="loading-orbit__fallback" aria-hidden="true">
        {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ '--loading-dot': index } as CSSProperties} />)}
      </span>
      <LottieMotion
        ariaLabel=""
        className="loading-orbit__motion"
        decorative
        onReady={handleReady}
        reducedMotionFrame={12}
        speed={1}
        src="/media/lottie/loading-orbit.json"
      />
    </div>
  )
}
