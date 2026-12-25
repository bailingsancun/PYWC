import { type ReactNode, type RefCallback, useCallback, useEffect, useRef, useState } from 'react'
import { useAppearance } from './AppearanceContext'
import { pathUsesNativeCursor, resolveMagneticElement } from './magneticTargets'
import { subscribeToVirtualMagneticTargets, type VirtualMagneticTarget } from './magneticTargetEvents'

const CAPABILITY_QUERY = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const TRAIL_LENGTH = 6

type Point = { x: number; y: number }
type ActiveMagneticTarget =
  | { element: HTMLElement; kind: 'element' }
  | { kind: 'virtual'; target: VirtualMagneticTarget }

export function useMagneticTarget<T extends HTMLElement>() {
  return useCallback<RefCallback<T>>((element) => {
    if (element) element.dataset.magneticTarget = 'true'
  }, [])
}

function moveToward(current: Point, target: Point, amount: number) {
  current.x += (target.x - current.x) * amount
  current.y += (target.y - current.y) * amount
}

function distanceBetween(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y)
}

export function MagneticCursorProvider({ children }: { children: ReactNode }) {
  const { appearance } = useAppearance()
  const cursorRef = useRef<HTMLDivElement>(null)
  const fluidRef = useRef<HTMLDivElement>(null)
  const bridgeRef = useRef<HTMLSpanElement>(null)
  const bodyRef = useRef<HTMLSpanElement>(null)
  const shapeRef = useRef<SVGSVGElement>(null)
  const shapePathRef = useRef<SVGPathElement>(null)
  const trailRefs = useRef<Array<HTMLSpanElement | null>>([])
  const frameRef = useRef(0)
  const activeTargetRef = useRef<ActiveMagneticTarget | null>(null)
  const pointerRef = useRef<Point>({ x: -40, y: -40 })
  const fluidPointRef = useRef<Point>({ x: -40, y: -40 })
  const trailPointsRef = useRef<Point[]>(Array.from({ length: TRAIL_LENGTH }, () => ({ x: -40, y: -40 })))
  const lastPointerRef = useRef({ x: -40, y: -40, time: 0 })
  const directionRef = useRef(0)
  const speedRef = useRef(0)
  const visibleRef = useRef(false)
  const [capable, setCapable] = useState(() => window.matchMedia(CAPABILITY_QUERY).matches)

  const enabled = capable && appearance.magneticCursorEnabled

  useEffect(() => {
    const query = window.matchMedia(CAPABILITY_QUERY)
    const onChange = (event: MediaQueryListEvent) => setCapable(event.matches)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const cursor = cursorRef.current
    const fluid = fluidRef.current
    const bridge = bridgeRef.current
    const body = bodyRef.current
    const shape = shapeRef.current
    const shapePath = shapePathRef.current
    if (!enabled || !cursor || !fluid || !bridge || !body || !shape || !shapePath) {
      root.removeAttribute('data-magnetic-cursor')
      root.removeAttribute('data-magnetic-cursor-visible')
      if (activeTargetRef.current?.kind === 'element') {
        activeTargetRef.current.element.removeAttribute('data-magnetic-active')
      }
      activeTargetRef.current = null
      return
    }
    root.dataset.magneticCursor = 'enabled'

    const setTarget = (target: ActiveMagneticTarget | null) => {
      const current = activeTargetRef.current
      const unchanged = current?.kind === 'element' && target?.kind === 'element'
        ? current.element === target.element
        : current?.kind === 'virtual' && target?.kind === 'virtual'
          ? current.target.owner === target.target.owner && current.target.id === target.target.id
          : current === target
      if (unchanged) {
        if (current?.kind === 'virtual' && target?.kind === 'virtual') current.target = target.target
        return
      }
      if (current?.kind === 'element') current.element.removeAttribute('data-magnetic-active')
      activeTargetRef.current = target
      if (target?.kind === 'element') target.element.setAttribute('data-magnetic-active', 'true')
      cursor.dataset.active = String(Boolean(target))
      cursor.dataset.targetKind = target?.kind ?? 'none'
      const outline = target?.kind === 'virtual' ? target.target.path : undefined
      body.dataset.outline = String(Boolean(outline))
      if (outline && target?.kind === 'virtual') {
        shape.setAttribute('viewBox', `0 0 ${target.target.width} ${target.target.height}`)
        shapePath.setAttribute('d', outline)
      } else {
        shape.removeAttribute('viewBox')
        shapePath.removeAttribute('d')
      }
    }

    const hide = () => {
      visibleRef.current = false
      root.removeAttribute('data-magnetic-cursor-visible')
      cursor.dataset.visible = 'false'
      cursor.dataset.pressed = 'false'
      setTarget(null)
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }

    const show = (point: Point) => {
      if (!visibleRef.current) {
        visibleRef.current = true
        fluidPointRef.current = { ...point }
        trailPointsRef.current.forEach((trailPoint) => Object.assign(trailPoint, point))
      }
      cursor.dataset.visible = 'true'
      root.dataset.magneticCursorVisible = 'true'
    }

    const render = () => {
      frameRef.current = 0
      if (!visibleRef.current) return

      const pointer = pointerRef.current
      const target = activeTargetRef.current
      let desiredX = pointer.x
      let desiredY = pointer.y
      let magneticStrength = 0

      if (target?.kind === 'element' && target.element.isConnected) {
        const bounds = target.element.getBoundingClientRect()
        desiredX = bounds.left + bounds.width / 2
        desiredY = bounds.top + bounds.height / 2
        magneticStrength = 1
        body.style.width = `${bounds.width}px`
        body.style.height = `${bounds.height}px`
        const targetRadius = getComputedStyle(target.element).borderRadius
        body.style.setProperty(
          '--cs-cursor-target-radius',
          !targetRadius || targetRadius === '0px' ? `${bounds.height / 2}px` : targetRadius,
        )
      } else if (target?.kind === 'virtual' && target.target.owner.isConnected) {
        const ownerBounds = target.target.owner.getBoundingClientRect()
        desiredX = ownerBounds.left + target.target.x
        desiredY = ownerBounds.top + target.target.y
        magneticStrength = 0.88
        body.style.width = `${target.target.width}px`
        body.style.height = `${target.target.height}px`
        body.style.setProperty('--cs-cursor-target-radius', target.target.borderRadius ?? '50%')
      } else if (target) {
        setTarget(null)
        body.style.width = '27px'
        body.style.height = '27px'
      } else {
        body.style.width = '27px'
        body.style.height = '27px'
      }

      const fluidPoint = fluidPointRef.current
      fluidPoint.x = desiredX
      fluidPoint.y = desiredY
      body.style.transform = `translate3d(${fluidPoint.x}px, ${fluidPoint.y}px, 0) translate(-50%, -50%)`

      const deltaX = fluidPoint.x - pointer.x
      const deltaY = fluidPoint.y - pointer.y
      const bridgeLength = Math.hypot(deltaX, deltaY)
      const bridgeAngle = Math.atan2(deltaY, deltaX) * 180 / Math.PI
      bridge.style.width = `${Math.max(2, bridgeLength)}px`
      bridge.style.opacity = String(Math.min(0.72, magneticStrength * 0.72))
      bridge.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0) translateY(-50%) rotate(${bridgeAngle}deg)`

      let leader = fluidPoint
      trailPointsRef.current.forEach((trailPoint, index) => {
        moveToward(trailPoint, leader, 0.36 - index * 0.027)
        const node = trailRefs.current[index]
        if (node) {
          const speedVisibility = Math.min(1, speedRef.current / 0.45)
          node.style.opacity = String(speedVisibility * (0.36 - index * 0.043))
          node.style.transform = `translate3d(${trailPoint.x}px, ${trailPoint.y}px, 0) translate(-50%, -50%) scale(${1 - index * 0.09})`
        }
        leader = trailPoint
      })

      const stretch = Math.min(0.42, speedRef.current * 0.055)
      fluid.style.setProperty('--cs-cursor-angle', `${directionRef.current}deg`)
      fluid.style.setProperty('--cs-cursor-stretch-x', String(1 + stretch + magneticStrength * 0.1))
      fluid.style.setProperty('--cs-cursor-stretch-y', String(1 - stretch * 0.34 + magneticStrength * 0.04))
      speedRef.current *= 0.82

      const unsettled = distanceBetween(trailPointsRef.current.at(-1) ?? fluidPoint, fluidPoint) > 0.18
        || speedRef.current > 0.04
      if (unsettled) frameRef.current = requestAnimationFrame(render)
    }

    const scheduleRender = () => {
      if (!frameRef.current) frameRef.current = requestAnimationFrame(render)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const path = event.composedPath()
      if (pathUsesNativeCursor(path)) {
        hide()
        return
      }
      const target = resolveMagneticElement(path)
      if (target) {
        setTarget({ element: target, kind: 'element' })
      } else {
        const current = activeTargetRef.current
        const remainsOnVirtualOwner = current?.kind === 'virtual'
          && path.some((entry) => entry instanceof Node && current.target.owner.contains(entry))
        if (!remainsOnVirtualOwner) setTarget(null)
      }

      const now = performance.now()
      const previous = lastPointerRef.current
      const elapsed = Math.max(8, now - previous.time)
      const movementX = event.clientX - previous.x
      const movementY = event.clientY - previous.y
      const travelled = Math.hypot(movementX, movementY)
      speedRef.current = previous.time ? Math.min(8, travelled / elapsed) : 0
      if (travelled > 0.5) directionRef.current = Math.atan2(movementY, movementX) * 180 / Math.PI
      lastPointerRef.current = { x: event.clientX, y: event.clientY, time: now }
      pointerRef.current = { x: event.clientX, y: event.clientY }
      show(pointerRef.current)
      scheduleRender()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && visibleRef.current) cursor.dataset.pressed = 'true'
    }
    const onPointerUp = () => { cursor.dataset.pressed = 'false' }
    const onPointerLeave = () => hide()
    const onKeyDown = () => hide()
    const onVisibility = () => { if (document.visibilityState !== 'visible') hide() }
    const onViewportChange = () => {
      if (activeTargetRef.current?.kind === 'virtual') {
        setTarget(null)
        scheduleRender()
      } else if (activeTargetRef.current) {
        scheduleRender()
      }
    }
    const unsubscribeVirtualTargets = subscribeToVirtualMagneticTargets(
      (target) => {
        setTarget({ kind: 'virtual', target })
        scheduleRender()
      },
      (owner) => {
        if (activeTargetRef.current?.kind === 'virtual' && activeTargetRef.current.target.owner === owner) {
          setTarget(null)
          scheduleRender()
        }
      },
    )

    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('pointerup', onPointerUp, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', hide)
    window.addEventListener('scroll', onViewportChange, { passive: true })
    window.addEventListener('resize', onViewportChange, { passive: true })
    return () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', hide)
      window.removeEventListener('scroll', onViewportChange)
      window.removeEventListener('resize', onViewportChange)
      unsubscribeVirtualTargets()
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      hide()
      root.removeAttribute('data-magnetic-cursor')
    }
  }, [enabled])

  return (
    <>
      {children}
      <div
        ref={cursorRef}
        className="magnetic-cursor"
        data-visible="false"
        data-active="false"
        data-pressed="false"
        data-target-kind="none"
        aria-hidden="true"
      >
        <div ref={fluidRef} className="magnetic-cursor__fluid">
          {Array.from({ length: TRAIL_LENGTH }, (_, index) => (
            <span
              key={index}
              ref={(element) => { trailRefs.current[index] = element }}
              className="magnetic-cursor__trail"
              style={{ '--cs-trail-index': index } as React.CSSProperties}
            />
          ))}
          <span ref={bridgeRef} className="magnetic-cursor__bridge" />
          <span ref={bodyRef} className="magnetic-cursor__body" data-outline="false">
            <span />
            <svg ref={shapeRef} className="magnetic-cursor__outline" aria-hidden="true">
              <path ref={shapePathRef} fillRule="evenodd" />
            </svg>
          </span>
        </div>
      </div>
    </>
  )
}
