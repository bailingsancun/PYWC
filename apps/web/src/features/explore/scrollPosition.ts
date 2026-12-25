export function scrollWindowToInstantPosition(top: number) {
  const root = document.documentElement
  const previousBehavior = root.style.scrollBehavior
  root.style.scrollBehavior = 'auto'
  window.scrollTo({ top, behavior: 'auto' })
  root.style.scrollBehavior = previousBehavior
}
