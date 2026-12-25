import { LottieMotion } from '../../components/LottieMotion'

type AuthWordmarkMotionProps = {
  className?: string
}

export function AuthWordmarkMotion({ className = '' }: AuthWordmarkMotionProps) {
  return (
    <div
      className={`auth-wordmark ${className}`.trim()}
      role="img"
      aria-label="CLOUD SHADOW 字标随一道微光轻盈舒展"
    >
      <LottieMotion
        className="auth-wordmark__motion"
        src="/media/lottie/auth-wordmark.json"
        ariaLabel=""
        decorative
        reducedMotionFrame={96}
        speed={1}
      />
    </div>
  )
}
