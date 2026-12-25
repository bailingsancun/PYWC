export type VirtualMagneticTarget = {
  borderRadius?: string
  height: number
  id: string
  owner: HTMLElement
  path?: string
  width: number
  x: number
  y: number
}

const SET_VIRTUAL_TARGET_EVENT = 'cloudshadow:magnetic-target:set'
const CLEAR_VIRTUAL_TARGET_EVENT = 'cloudshadow:magnetic-target:clear'

export function setVirtualMagneticTarget(target: VirtualMagneticTarget) {
  window.dispatchEvent(new CustomEvent<VirtualMagneticTarget>(SET_VIRTUAL_TARGET_EVENT, { detail: target }))
}

export function clearVirtualMagneticTarget(owner: HTMLElement) {
  window.dispatchEvent(new CustomEvent<HTMLElement>(CLEAR_VIRTUAL_TARGET_EVENT, { detail: owner }))
}

export function subscribeToVirtualMagneticTargets(
  onSet: (target: VirtualMagneticTarget) => void,
  onClear: (owner: HTMLElement) => void,
) {
  const handleSet = (event: Event) => onSet((event as CustomEvent<VirtualMagneticTarget>).detail)
  const handleClear = (event: Event) => onClear((event as CustomEvent<HTMLElement>).detail)

  window.addEventListener(SET_VIRTUAL_TARGET_EVENT, handleSet)
  window.addEventListener(CLEAR_VIRTUAL_TARGET_EVENT, handleClear)
  return () => {
    window.removeEventListener(SET_VIRTUAL_TARGET_EVENT, handleSet)
    window.removeEventListener(CLEAR_VIRTUAL_TARGET_EVENT, handleClear)
  }
}
