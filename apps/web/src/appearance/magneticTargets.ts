const AUTO_MAGNETIC_SELECTOR = [
  'button',
  'a[href]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
].join(', ')

const DISABLED_MAGNETIC_SELECTOR = ':disabled, [aria-disabled="true"]'
const NATIVE_CURSOR_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[role="slider"]',
  '[data-magnetic-ignore]',
].join(', ')

const MAX_AUTO_TARGET_WIDTH = 360
const MAX_AUTO_TARGET_HEIGHT = 120

function htmlElementsFromPath(path: EventTarget[]) {
  return path.filter((entry): entry is HTMLElement => entry instanceof HTMLElement)
}

function isEnabled(element: HTMLElement) {
  return !element.matches(DISABLED_MAGNETIC_SELECTOR)
}

export function pathUsesNativeCursor(path: EventTarget[]) {
  return path.some((entry) => entry instanceof Element && entry.matches(NATIVE_CURSOR_SELECTOR))
}

export function resolveMagneticElement(path: EventTarget[]) {
  const elements = htmlElementsFromPath(path)
  const explicitTarget = elements.find(
    (element) => element.dataset.magneticTarget === 'true' && isEnabled(element),
  )
  if (explicitTarget) return explicitTarget

  const automaticTarget = elements.find(
    (element) => element.matches(AUTO_MAGNETIC_SELECTOR) && isEnabled(element),
  )
  if (!automaticTarget) return undefined

  const bounds = automaticTarget.getBoundingClientRect()
  if (
    bounds.width <= 0
    || bounds.height <= 0
    || bounds.width > MAX_AUTO_TARGET_WIDTH
    || bounds.height > MAX_AUTO_TARGET_HEIGHT
  ) {
    return undefined
  }

  return automaticTarget
}
