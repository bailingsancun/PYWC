import { describe, expect, it } from 'vitest'
import { pathUsesNativeCursor, resolveMagneticElement } from './magneticTargets'

function setBounds(element: HTMLElement, width: number, height: number) {
  element.getBoundingClientRect = () => ({
    bottom: height,
    height,
    left: 0,
    right: width,
    toJSON: () => ({}),
    top: 0,
    width,
    x: 0,
    y: 0,
  })
}

describe('magnetic target resolution', () => {
  it('automatically resolves regular interactive elements', () => {
    const button = document.createElement('button')
    const label = document.createElement('span')
    button.append(label)
    setBounds(button, 44, 44)

    expect(resolveMagneticElement([label, button, document.body])).toBe(button)
  })

  it('lets explicit targets opt in regardless of their size', () => {
    const target = document.createElement('div')
    target.dataset.magneticTarget = 'true'
    setBounds(target, 640, 320)

    expect(resolveMagneticElement([target, document.body])).toBe(target)
  })

  it('rejects disabled and oversized automatic targets', () => {
    const disabledButton = document.createElement('button')
    disabledButton.disabled = true
    setBounds(disabledButton, 44, 44)

    const largeLink = document.createElement('a')
    largeLink.href = '/archive/example'
    setBounds(largeLink, 640, 320)

    expect(resolveMagneticElement([disabledButton, document.body])).toBeUndefined()
    expect(resolveMagneticElement([largeLink, document.body])).toBeUndefined()
  })

  it('keeps form controls and ignored regions on the native cursor', () => {
    const input = document.createElement('input')
    const ignored = document.createElement('section')
    ignored.dataset.magneticIgnore = 'true'
    const button = document.createElement('button')
    ignored.append(button)

    expect(pathUsesNativeCursor([input, document.body])).toBe(true)
    expect(pathUsesNativeCursor([button, ignored, document.body])).toBe(true)
  })
})
