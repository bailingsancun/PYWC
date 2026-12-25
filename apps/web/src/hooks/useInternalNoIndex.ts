import { useEffect } from 'react'

export function useInternalNoIndex(active: boolean) {
  useEffect(() => {
    if (!active) return
    let element = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    const created = !element
    const previous = element?.content
    if (!element) {
      element = document.createElement('meta')
      element.name = 'robots'
      document.head.appendChild(element)
    }
    element.content = 'noindex, nofollow'
    return () => {
      if (created) element?.remove()
      else if (element && previous !== undefined) element.content = previous
    }
  }, [active])
}
