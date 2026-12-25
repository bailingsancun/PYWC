import { ImageOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { loadAuthenticatedImageBlob } from './authenticatedImageLoader'
import { LoadingOrbit } from './LoadingOrbit'

type Props = {
  assetId: string
  profileCode: string
  alt: string
  className?: string
  lazy?: boolean
  onBlobReady?: (blob: Blob) => void
}

const lazyTargets = new Map<Element, () => void>()
let lazyObserver: IntersectionObserver | null = null

function observeLazyTarget(target: Element, onVisible: () => void) {
  if (typeof IntersectionObserver === 'undefined') {
    onVisible()
    return () => undefined
  }
  lazyObserver ??= new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      const callback = lazyTargets.get(entry.target)
      lazyObserver?.unobserve(entry.target)
      lazyTargets.delete(entry.target)
      callback?.()
    })
  }, { rootMargin: '900px 0px' })
  lazyTargets.set(target, onVisible)
  lazyObserver.observe(target)
  return () => {
    lazyObserver?.unobserve(target)
    lazyTargets.delete(target)
    if (!lazyTargets.size) {
      lazyObserver?.disconnect()
      lazyObserver = null
    }
  }
}

export function AuthenticatedImage({ assetId, profileCode, alt, className, lazy = false, onBlobReady }: Props) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [shouldLoad, setShouldLoad] = useState(!lazy)
  const deferredRef = useRef<HTMLDivElement>(null)
  const onBlobReadyRef = useRef(onBlobReady)

  useEffect(() => {
    onBlobReadyRef.current = onBlobReady
  }, [onBlobReady])

  useEffect(() => {
    if (!lazy) setShouldLoad(true)
  }, [lazy])

  useEffect(() => {
    if (shouldLoad || !deferredRef.current) return
    return observeLazyTarget(deferredRef.current, () => setShouldLoad(true))
  }, [shouldLoad])

  useEffect(() => {
    if (!shouldLoad) return
    let nextUrl: string | null = null
    let disposed = false
    setFailed(false)
    setObjectUrl(null)
    void loadAuthenticatedImageBlob(assetId, profileCode)
      .then((blob) => {
        if (disposed) return
        onBlobReadyRef.current?.(blob)
        nextUrl = URL.createObjectURL(blob)
        setObjectUrl(nextUrl)
      })
      .catch(() => { if (!disposed) setFailed(true) })
    return () => {
      disposed = true
      if (nextUrl) URL.revokeObjectURL(nextUrl)
    }
  }, [assetId, profileCode, shouldLoad])

  if (failed) return <div className={`authenticated-image authenticated-image--empty ${className ?? ''}`} role="img" aria-label={`${alt}（图片暂不可用）`}><ImageOff aria-hidden="true" /><span>影像暂不可用</span></div>
  if (!shouldLoad) return <div ref={deferredRef} className={`authenticated-image authenticated-image--deferred ${className ?? ''}`} aria-hidden="true"><span /></div>
  if (!objectUrl) return <div className={`authenticated-image authenticated-image--loading ${className ?? ''}`} role="status" aria-label="图片加载中"><LoadingOrbit size="compact" /></div>
  return <img className={`authenticated-image ${className ?? ''}`} src={objectUrl} alt={alt} decoding="async" loading={lazy ? 'lazy' : 'eager'} />
}
