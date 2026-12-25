import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(scriptDir, '..', '..')
const targetUrl = process.argv[2] || 'https://localhost:5190/gallery'
const outputDir = resolve(
  process.argv[3] || join(projectDir, 'qa-screenshots', 'r5-production', 'runtime-cdp-mobile-touch')
)
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const debugPort = Number(process.env.CDP_PORT || 9243)
const viewport = Object.freeze({ width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
const profileDir = join(tmpdir(), `cloud-shadow-touch-cdp-${process.pid}-${Date.now()}`)
const edgeLog = join(outputDir, 'edge-headless.log')

mkdirSync(outputDir, { recursive: true })

const edge = spawn(edgePath, [
  '--headless=new',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-features=Translate,MediaRouter,OptimizationHints',
  '--disable-sync',
  '--enable-webgl',
  '--ignore-certificate-errors',
  '--no-first-run',
  '--no-default-browser-check',
  '--remote-allow-origins=*',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDir}`,
  'about:blank'
], {
  cwd: projectDir,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe']
})

let edgeOutput = ''
edge.stdout.on('data', (chunk) => { edgeOutput += chunk.toString() })
edge.stderr.on('data', (chunk) => { edgeOutput += chunk.toString() })

const delay = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms))

async function fetchJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`)
  return response.json()
}

async function waitForDebugger() {
  const endpoint = `http://127.0.0.1:${debugPort}/json/list`
  let lastError
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const entries = await fetchJson(endpoint)
      const page = entries.find((entry) => entry.type === 'page')
      if (page?.webSocketDebuggerUrl) return page
    } catch (error) {
      lastError = error
    }
    await delay(125)
  }
  throw lastError || new Error('Timed out waiting for the Edge DevTools endpoint')
}

class CdpClient {
  constructor(url) {
    this.url = url
    this.nextId = 1
    this.pending = new Map()
    this.handlers = new Map()
  }

  async open() {
    this.socket = new WebSocket(this.url)
    this.socket.addEventListener('message', (event) => this.handleMessage(event.data))
    await new Promise((resolveOpen, rejectOpen) => {
      this.socket.addEventListener('open', resolveOpen, { once: true })
      this.socket.addEventListener('error', rejectOpen, { once: true })
    })
  }

  on(method, handler) {
    const entries = this.handlers.get(method) || []
    entries.push(handler)
    this.handlers.set(method, entries)
  }

  call(method, params = {}) {
    const id = this.nextId
    this.nextId += 1
    const promise = new Promise((resolveCall, rejectCall) => {
      this.pending.set(id, { resolve: resolveCall, reject: rejectCall, method })
    })
    this.socket.send(JSON.stringify({ id, method, params }))
    return promise
  }

  handleMessage(raw) {
    const message = JSON.parse(raw)
    if (message.id) {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`))
      else pending.resolve(message.result)
      return
    }
    const handlers = this.handlers.get(message.method) || []
    handlers.forEach((handler) => handler(message.params || {}))
  }

  close() {
    this.socket?.close()
  }
}

function remoteValue(argument = {}) {
  if (Object.prototype.hasOwnProperty.call(argument, 'value')) return argument.value
  return argument.unserializableValue || argument.description || argument.type
}

async function evaluate(cdp, expression, { awaitPromise = true, returnByValue = true } = {}) {
  const result = await cdp.call('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue,
    userGesture: true
  })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
  }
  return result.result?.value
}

async function waitForReady(cdp) {
  const started = Date.now()
  while (Date.now() - started < 30000) {
    const state = await evaluate(cdp, `(() => ({
      readyState: document.readyState,
      hud: Boolean(document.querySelector('.gallery-hud')),
      loading: Boolean(document.querySelector('.loading-layer')),
      touchControls: Boolean(document.querySelector('.gallery-touch-controls')),
      canvases: document.querySelectorAll('canvas').length,
      glbs: performance.getEntriesByType('resource').filter((entry) => entry.name.includes('.glb')).length
    }))()`)
    if (
      state.readyState === 'complete' &&
      state.hud &&
      !state.loading &&
      state.touchControls &&
      state.canvases >= 1 &&
      state.glbs >= 3
    ) {
      await delay(1000)
      return state
    }
    await delay(250)
  }
  throw new Error('Mobile gallery did not become touch-ready within 30 seconds')
}

async function waitFor(cdp, expression, timeoutMs = 5000, intervalMs = 100) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await evaluate(cdp, expression)) return true
    await delay(intervalMs)
  }
  return false
}

async function installTouchProbe(cdp) {
  return evaluate(cdp, `(() => {
    const root = document.querySelector('.gallery-page')
    let instance = root?.__vueParentComponent || null
    let galleryApi = null
    let inspected = 0
    while (instance && inspected < 12) {
      const candidates = [
        instance.setupState?.gallery,
        instance.setupState?.gallery?.value,
        instance.ctx?.gallery,
        instance.ctx?.gallery?.value
      ]
      galleryApi = candidates.find((value) => value && typeof value.setMoveInput === 'function') || null
      if (galleryApi) break
      instance = instance.parent
      inspected += 1
    }
    if (!galleryApi) return { installed: false, inspected }
    if (window.__cloudShadowTouchQa?.installed) return window.__cloudShadowTouchQa

    const probe = {
      installed: true,
      moveCalls: [],
      lookCalls: [],
      interactCalls: [],
      resetCalls: 0,
      clearCalls: 0
    }
    const wrap = (name, before, after) => {
      const original = galleryApi[name]
      if (typeof original !== 'function') return
      galleryApi[name] = (...args) => {
        before?.(args)
        const result = original(...args)
        after?.(args, result)
        return result
      }
    }
    wrap('setMoveInput', (args) => {
      probe.moveCalls.push({
        forward: Number(args[0]?.forward || 0),
        right: Number(args[0]?.right || 0),
        at: performance.now()
      })
    })
    wrap('lookBy', (args) => {
      probe.lookCalls.push({ deltaX: Number(args[0] || 0), deltaY: Number(args[1] || 0), at: performance.now() })
    })
    wrap('interact', null, (_args, result) => {
      probe.interactCalls.push({ result: Boolean(result), at: performance.now() })
    })
    wrap('resetInput', () => { probe.resetCalls += 1 })
    wrap('clearInteractionState', () => { probe.clearCalls += 1 })
    window.__cloudShadowTouchQa = probe
    window.__cloudShadowTouchQaApi = galleryApi
    return { installed: true, inspected, methods: Object.keys(galleryApi).sort() }
  })()`)
}

async function elementRect(cdp, selector) {
  const rect = await evaluate(cdp, `(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return null
    const bounds = element.getBoundingClientRect()
    return {
      left: bounds.left,
      top: bounds.top,
      right: bounds.right,
      bottom: bounds.bottom,
      width: bounds.width,
      height: bounds.height,
      centerX: bounds.left + bounds.width / 2,
      centerY: bounds.top + bounds.height / 2
    }
  })()`)
  if (!rect) throw new Error(`Element missing: ${selector}`)
  return rect
}

function touchPoint(id, x, y) {
  return {
    id,
    x: Math.max(1, Math.min(viewport.width - 1, x)),
    y: Math.max(1, Math.min(viewport.height - 1, y)),
    radiusX: 2,
    radiusY: 2,
    force: 1
  }
}

async function dispatchTouch(cdp, type, points = []) {
  await cdp.call('Input.dispatchTouchEvent', {
    type,
    touchPoints: points,
    modifiers: 0
  })
}

let nextTouchId = 1

async function moveWithJoystick(cdp, { forward = 0, right = 0, durationMs = 500, endType = 'touchEnd' }) {
  const rect = await elementRect(cdp, '.gallery-touch-controls__joystick')
  const radius = Math.min(rect.width, rect.height) * 0.3
  const magnitude = Math.max(1, Math.hypot(forward, right))
  const dx = right / magnitude * radius * 1.08
  const dy = -forward / magnitude * radius * 1.08
  const id = nextTouchId++
  await dispatchTouch(cdp, 'touchStart', [touchPoint(id, rect.centerX, rect.centerY)])
  await delay(50)
  await dispatchTouch(cdp, 'touchMove', [touchPoint(id, rect.centerX + dx, rect.centerY + dy)])
  await delay(durationMs)
  await dispatchTouch(cdp, endType, [])
  await delay(450)
}

async function getPlayerPosition(cdp) {
  const position = await evaluate(cdp, `(() => {
    const value = window.__cloudShadowTouchQaApi?.getPosition?.()
    if (!value) return null
    return {
      x: Number(value.x ?? value[0]),
      y: Number(value.y ?? value[1]),
      z: Number(value.z ?? value[2])
    }
  })()`)
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) {
    throw new Error('Gallery player position is unavailable to the touch QA probe')
  }
  return position
}

async function movePlayerAxis(cdp, axis, target, tolerance = 0.18) {
  const history = []
  for (let attempt = 0; attempt < 14; attempt += 1) {
    const position = await getPlayerPosition(cdp)
    const error = target - position[axis]
    history.push({ ...position, error })
    if (Math.abs(error) <= tolerance) return { reached: true, target, position, history }

    const durationMs = Math.min(1200, Math.max(120, Math.round((Math.abs(error) - tolerance * 0.5) / 2.4 * 1000)))
    if (axis === 'x') {
      await moveWithJoystick(cdp, { right: Math.sign(error), durationMs })
    } else {
      await moveWithJoystick(cdp, { forward: -Math.sign(error), durationMs })
    }
  }
  const position = await getPlayerPosition(cdp)
  return { reached: Math.abs(target - position[axis]) <= tolerance, target, position, history }
}

async function recordWaypoint(cdp, report, axis, target) {
  const waypoint = await movePlayerAxis(cdp, axis, target)
  report.waypoints.push({ axis, ...waypoint })
  console.log(
    `[touch-cdp] waypoint ${axis}=${target.toFixed(2)} -> ` +
    `${waypoint.position[axis].toFixed(2)} (${waypoint.reached ? 'reached' : 'blocked'})`
  )
  return waypoint
}

async function swipeLook(cdp, { deltaX = 0, deltaY = 0, stepPixels = 60 }) {
  if (!deltaX && !deltaY) return
  const rect = await elementRect(cdp, '.gallery-touch-controls__look')
  const chunks = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaY)) / 150))
  const chunkX = deltaX / chunks
  const chunkY = deltaY / chunks

  for (let chunk = 0; chunk < chunks; chunk += 1) {
    const startX = chunkX < 0 ? rect.right - 24 : chunkX > 0 ? rect.left + 24 : rect.centerX
    const startY = chunkY < 0 ? rect.bottom - 40 : chunkY > 0 ? rect.top + 40 : rect.centerY
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(chunkX), Math.abs(chunkY)) / stepPixels))
    const id = nextTouchId++
    await dispatchTouch(cdp, 'touchStart', [touchPoint(id, startX, startY)])
    await delay(25)
    for (let step = 1; step <= steps; step += 1) {
      await dispatchTouch(cdp, 'touchMove', [touchPoint(
        id,
        startX + chunkX * step / steps,
        startY + chunkY * step / steps
      )])
      await delay(30)
    }
    await dispatchTouch(cdp, 'touchEnd', [])
    await delay(60)
  }
  await delay(180)
}

async function tapSelector(cdp, selector) {
  const rect = await elementRect(cdp, selector)
  const id = nextTouchId++
  await dispatchTouch(cdp, 'touchStart', [touchPoint(id, rect.centerX, rect.centerY)])
  await delay(70)
  await dispatchTouch(cdp, 'touchEnd', [])
  await delay(250)
}

async function screenshot(cdp, fileName) {
  const result = await cdp.call('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false
  })
  writeFileSync(join(outputDir, fileName), Buffer.from(result.data, 'base64'))
}

async function collectState(cdp) {
  return evaluate(cdp, `(() => {
    const joystickKnob = document.querySelector('.gallery-touch-controls__joystick-knob')
    const controls = document.querySelector('.gallery-touch-controls')
    const interact = document.querySelector('.gallery-touch-controls__interact')
    const panel = document.querySelector('.exhibit-panel')
    const focus = document.querySelector('.gallery-focus')
    const clone = (value) => value ? JSON.parse(JSON.stringify(value)) : null
    return {
      href: location.href,
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      touchControls: Boolean(controls),
      controlsPaused: controls?.classList.contains('is-paused') || false,
      mobileHints: [...document.querySelectorAll('.gallery-hud__status span')].map((node) => node.textContent.trim()),
      focusText: focus?.innerText || '',
      focusClasses: focus?.className || '',
      reticleActive: document.querySelector('.gallery-reticle')?.classList.contains('active') || false,
      canInteract: Boolean(interact && !interact.disabled && interact.classList.contains('active')),
      interactDisabled: interact?.disabled ?? null,
      joystickTransform: joystickKnob?.style.transform || '',
      panelOpen: Boolean(panel),
      panelTitle: panel?.querySelector('h2')?.textContent?.trim() || '',
      panelCloseLabel: panel?.querySelector('.exhibit-panel__close')?.textContent?.trim() || '',
      playerPosition: (() => {
        const value = window.__cloudShadowTouchQaApi?.getPosition?.()
        return value ? { x: Number(value.x ?? value[0]), y: Number(value.y ?? value[1]), z: Number(value.z ?? value[2]) } : null
      })(),
      probe: clone(window.__cloudShadowTouchQa),
      resources: performance.getEntriesByType('resource')
        .filter((entry) => entry.name.includes('.glb') || entry.name.includes('/api/v1/gallery/zones/'))
        .map((entry) => ({
          name: entry.name,
          responseStatus: entry.responseStatus,
          transferSize: entry.transferSize
        }))
    }
  })()`)
}

async function findFocusedExhibit(cdp) {
  const position = await getPlayerPosition(cdp)
  const target = { x: -11.825, y: 1.65, z: 1.1, slotId: 'ANCHOR_regions_artifact_001' }
  const expectedYaw = Math.atan2(-(target.x - position.x), -(target.z - position.z))
  await swipeLook(cdp, { deltaX: -expectedYaw / 0.0025 })

  if (await evaluate(cdp, `Boolean(document.querySelector('.gallery-touch-controls__interact:not(:disabled)'))`)) {
    return { found: true, pass: 0, step: 0, position, target, expectedYaw }
  }

  // Scan a narrow cone around the contract anchor to tolerate small collision
  // offsets and carrier dimensions without relying on a direct camera setter.
  await swipeLook(cdp, { deltaX: 140 })

  for (let pass = 0; pass < 3; pass += 1) {
    for (let step = 0; step < 28; step += 1) {
      if (await evaluate(cdp, `Boolean(document.querySelector('.gallery-touch-controls__interact:not(:disabled)'))`)) {
        return { found: true, pass, step, position, target, expectedYaw }
      }
      await swipeLook(cdp, { deltaX: -10 })
    }

    // Return to the beginning of the horizontal scan, then try a slightly
    // higher sight line. All adjustments still travel through the touch layer.
    await swipeLook(cdp, { deltaX: 280 })
    await swipeLook(cdp, { deltaY: -24 })
  }
  return { found: false, position, target, expectedYaw }
}

const events = { console: [], exceptions: [], logs: [], failed: [], responses: [] }
const report = {
  targetUrl,
  viewport,
  startedAt: new Date().toISOString(),
  inputProtocol: 'Input.dispatchTouchEvent',
  probe: null,
  checkpoints: [],
  assertions: [],
  events
}

function assertion(name, passed, details = undefined) {
  report.assertions.push({ name, passed: Boolean(passed), ...(details === undefined ? {} : { details }) })
  console.log(`[touch-cdp] ${passed ? 'PASS' : 'FAIL'} ${name}`)
}

async function checkpoint(cdp, id, screenshotName) {
  const state = await collectState(cdp)
  report.checkpoints.push({ id, capturedAt: new Date().toISOString(), screenshot: screenshotName, state })
  if (screenshotName) await screenshot(cdp, screenshotName)
  return state
}

const zoneTouchRoutes = Object.freeze([
  { id: 'origin', expectedMarker: '01', waypoints: [['z', 6.2], ['x', -7.2]] },
  // z=2.4 enters the full Regions volume while staying on the north side of
  // the cartography-table collision. Driving to z=0 at x=-8.6 clips that
  // conservation envelope and tests furniture penetration, not zone entry.
  { id: 'regions', expectedMarker: '02', waypoints: [['z', 6.2], ['x', -8.6], ['z', 2.4]] },
  { id: 'craft', expectedMarker: '03', waypoints: [['z', 6.2], ['x', -7.2], ['z', -6.0]] },
  { id: 'ai-lab', expectedMarker: '06', waypoints: [['z', 6.2], ['x', 7.2]] },
  // The Heritage archive carrier blocks the straight path to z=0 at x=8.6;
  // z=2.4 is inside the authored zone volume and remains collision-safe.
  { id: 'heritage', expectedMarker: '05', waypoints: [['z', 6.2], ['x', 8.6], ['z', 2.4]] },
  { id: 'characters', expectedMarker: '04', waypoints: [['z', 6.2], ['x', 7.2], ['z', -6.0]] }
])

async function runZoneTouchRoute(cdp, route) {
  await cdp.call('Page.navigate', { url: targetUrl })
  await waitForReady(cdp)
  const probe = await installTouchProbe(cdp)
  const result = {
    id: route.id,
    expectedMarker: route.expectedMarker,
    inputProtocol: 'Input.dispatchTouchEvent',
    probe,
    startedAt: new Date().toISOString(),
    waypoints: []
  }

  for (const [axis, target] of route.waypoints) {
    await recordWaypoint(cdp, result, axis, target)
  }

  await delay(350)
  const state = await collectState(cdp)
  const hudMarker = state.focusText.split(/\r?\n/).find((line) => line.trim())?.trim() || ''
  const reachedExpectedZone =
    result.waypoints.every((entry) => entry.reached) &&
    state.focusClasses.includes('is-zone') &&
    hudMarker === route.expectedMarker
  const screenshotName = `touch-zone-${route.id}.png`
  await screenshot(cdp, screenshotName)
  return {
    ...result,
    completedAt: new Date().toISOString(),
    screenshot: screenshotName,
    hudMarker,
    reachedExpectedZone,
    state
  }
}

let cdp
try {
  const page = await waitForDebugger()
  cdp = new CdpClient(page.webSocketDebuggerUrl)
  await cdp.open()

  cdp.on('Runtime.consoleAPICalled', ({ type, args = [] }) => {
    events.console.push({ type, args: args.map(remoteValue) })
  })
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    events.exceptions.push({
      text: exceptionDetails?.text,
      description: exceptionDetails?.exception?.description,
      url: exceptionDetails?.url,
      lineNumber: exceptionDetails?.lineNumber,
      columnNumber: exceptionDetails?.columnNumber
    })
  })
  cdp.on('Log.entryAdded', ({ entry }) => {
    if (entry?.level === 'error' || entry?.level === 'warning') {
      events.logs.push({ level: entry.level, source: entry.source, text: entry.text, url: entry.url })
    }
  })
  cdp.on('Network.loadingFailed', (entry) => {
    events.failed.push({ url: entry.url, errorText: entry.errorText, canceled: entry.canceled })
  })
  cdp.on('Network.responseReceived', ({ response, type }) => {
    if (response?.status >= 400 || response?.url?.includes('.glb') || response?.url?.includes('/api/v1/gallery/')) {
      events.responses.push({
        url: response.url,
        status: response.status,
        mimeType: response.mimeType,
        type,
        fromDiskCache: response.fromDiskCache
      })
    }
  })

  await Promise.all([
    cdp.call('Page.enable'),
    cdp.call('Runtime.enable'),
    cdp.call('Network.enable'),
    cdp.call('Log.enable')
  ])
  await cdp.call('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor,
    mobile: viewport.mobile,
    screenWidth: viewport.width,
    screenHeight: viewport.height
  })
  await cdp.call('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5
  })
  await cdp.call('Page.navigate', { url: targetUrl })
  await waitForReady(cdp)

  report.probe = await installTouchProbe(cdp)
  const entry = await checkpoint(cdp, 'entry', 'touch-entry.png')
  assertion('mobile touch controls are enabled', entry.touchControls && entry.coarsePointer && entry.maxTouchPoints >= 1, {
    coarsePointer: entry.coarsePointer,
    maxTouchPoints: entry.maxTouchPoints
  })
  assertion('mobile HUD uses touch hints', ['摇杆移动', '滑动视角', '点击查看'].every((hint) => entry.mobileHints.includes(hint)), entry.mobileHints)
  assertion('runtime method probe installed', report.probe?.installed === true, report.probe)

  // Exercise every authored zone from a clean entrance using only real CDP
  // touch events. Reloading between routes keeps yaw deterministic and makes a
  // failed route independent from the remaining five.
  report.zoneRoutes = []
  for (const route of zoneTouchRoutes) {
    const zoneResult = await runZoneTouchRoute(cdp, route)
    report.zoneRoutes.push(zoneResult)
    console.log(
      `[touch-cdp] zone ${route.id}: ${zoneResult.hudMarker || 'no HUD marker'} ` +
      `(${zoneResult.reachedExpectedZone ? 'reached' : 'failed'})`
    )
  }
  assertion(
    'touch joystick reaches all six gallery zones with the expected HUD state',
    report.zoneRoutes.every((route) => route.reachedExpectedZone),
    report.zoneRoutes.map((route) => ({
      id: route.id,
      expectedMarker: route.expectedMarker,
      hudMarker: route.hudMarker,
      reachedExpectedZone: route.reachedExpectedZone,
      playerPosition: route.state.playerPosition
    }))
  )

  // Restore the entrance before the detailed move/look/interact/reset journey.
  await cdp.call('Page.navigate', { url: targetUrl })
  await waitForReady(cdp)
  report.probe = await installTouchProbe(cdp)

  // The controls remain the only way the test moves the player. Position is
  // read back solely to close the loop across variable headless frame rates.
  report.waypoints = []
  await recordWaypoint(cdp, report, 'z', 7.6)
  await recordWaypoint(cdp, report, 'x', -8.1)
  const moved = await checkpoint(cdp, 'moved-origin', 'touch-moved-origin.png')
  assertion('joystick pointerup returns the input to zero',
    moved.probe?.moveCalls?.length >= 4 &&
    moved.probe.moveCalls.at(-1)?.forward === 0 &&
    moved.probe.moveCalls.at(-1)?.right === 0 &&
    moved.joystickTransform.includes('0px, 0px'),
  {
    lastMove: moved.probe?.moveCalls?.at(-1),
    joystickTransform: moved.joystickTransform
  })

  // z≈3.05 is the authored passage between the Origin vitrine and Regions
  // table collision envelopes, leading to the inner Regions artifact.
  await recordWaypoint(cdp, report, 'z', 3.0)
  await recordWaypoint(cdp, report, 'x', -10.45)
  const approach = await checkpoint(cdp, 'inner-exhibit-approach', 'touch-inner-exhibit-approach.png')
  writeFileSync(join(outputDir, 'mobile-touch-cdp-progress.json'), JSON.stringify(report, null, 2))
  assertion('touch waypoint journey reaches all collision-safe targets', report.waypoints.every((entry) => entry.reached), report.waypoints)
  assertion('joystick movement reaches a gallery zone', approach.focusClasses.includes('is-zone') || approach.reticleActive, approach.focusText)

  const focusSearch = await findFocusedExhibit(cdp)
  report.focusSearch = focusSearch
  const focused = await checkpoint(cdp, 'focused-exhibit', 'touch-focused-exhibit.png')
  assertion('right-side touch swipes drive look input', focused.probe?.lookCalls?.length > 0, {
    lookCalls: focused.probe?.lookCalls?.length
  })
  assertion('touch look can focus an exhibit', focusSearch.found && focused.canInteract && focused.reticleActive, {
    focusSearch,
    focusText: focused.focusText
  })
  assertion('focused mobile HUD uses the touch interaction hint',
    focused.focusText.includes('点击“查看”') && !focused.focusText.includes('Press E'),
    focused.focusText
  )

  if (focused.canInteract) {
    const resetsBeforeInteract = focused.probe?.resetCalls || 0
    await tapSelector(cdp, '.gallery-touch-controls__interact:not(:disabled)')
    const panelAppeared = await waitFor(cdp, `Boolean(document.querySelector('.exhibit-panel'))`, 4000)
    const panelOpen = await checkpoint(cdp, 'panel-open', 'touch-panel-open.png')
    assertion('contextual touch button opens the focused exhibit', panelAppeared && panelOpen.panelOpen, {
      title: panelOpen.panelTitle,
      interactCalls: panelOpen.probe?.interactCalls
    })
    assertion('opening the exhibit pauses and resets movement input',
      panelOpen.controlsPaused && (panelOpen.probe?.resetCalls || 0) > resetsBeforeInteract,
    {
      controlsPaused: panelOpen.controlsPaused,
      resetCallsBefore: resetsBeforeInteract,
      resetCallsAfter: panelOpen.probe?.resetCalls
    })

    if (panelOpen.panelOpen) {
      const clearsBeforeClose = panelOpen.probe?.clearCalls || 0
      await tapSelector(cdp, '.exhibit-panel__close')
      const panelClosed = await waitFor(cdp, `!document.querySelector('.exhibit-panel')`, 4000)
      await delay(700)
      const closed = await checkpoint(cdp, 'panel-closed', 'touch-panel-closed.png')
      assertion('touch close restores the free-roam controls', panelClosed && !closed.panelOpen && !closed.controlsPaused, {
        panelClosed,
        controlsPaused: closed.controlsPaused
      })
      assertion('panel close clears interaction state and leaves input centered',
        (closed.probe?.clearCalls || 0) > clearsBeforeClose && closed.joystickTransform.includes('0px, 0px'),
      {
        clearCallsBefore: clearsBeforeClose,
        clearCallsAfter: closed.probe?.clearCalls,
        joystickTransform: closed.joystickTransform
      })
    }
  }

  const beforeCancel = await collectState(cdp)
  await moveWithJoystick(cdp, { forward: 1, durationMs: 180, endType: 'touchCancel' })
  const canceled = await checkpoint(cdp, 'pointer-cancel-reset', 'touch-pointer-cancel-reset.png')
  assertion('touch cancellation resets the joystick',
    (canceled.probe?.moveCalls?.length || 0) > (beforeCancel.probe?.moveCalls?.length || 0) &&
    canceled.probe?.moveCalls?.at(-1)?.forward === 0 &&
    canceled.probe?.moveCalls?.at(-1)?.right === 0 &&
    canceled.joystickTransform.includes('0px, 0px'),
  {
    callsBefore: beforeCancel.probe?.moveCalls?.length,
    callsAfter: canceled.probe?.moveCalls?.length,
    lastMove: canceled.probe?.moveCalls?.at(-1),
    joystickTransform: canceled.joystickTransform
  })

  const badResponses = events.responses.filter((entry) => entry.status >= 400)
  const realFailures = events.failed.filter((entry) => !entry.canceled && entry.errorText !== 'net::ERR_ABORTED')
  assertion('gallery assets and APIs have no HTTP errors', badResponses.length === 0, badResponses)
  assertion('touch journey has no JavaScript exceptions', events.exceptions.length === 0, events.exceptions)
  assertion('touch journey has no network failures', realFailures.length === 0, realFailures)

  report.completedAt = new Date().toISOString()
  report.ok = report.assertions.every((entry) => entry.passed)
  writeFileSync(join(outputDir, 'mobile-touch-cdp-report.json'), JSON.stringify(report, null, 2))
  rmSync(join(outputDir, 'mobile-touch-cdp-progress.json'), { force: true })
  console.log(`[touch-cdp] report: ${join(outputDir, 'mobile-touch-cdp-report.json')}`)
  if (!report.ok) process.exitCode = 1
} catch (error) {
  report.failedAt = new Date().toISOString()
  report.error = error?.stack || String(error)
  report.ok = false
  writeFileSync(join(outputDir, 'mobile-touch-cdp-report.json'), JSON.stringify(report, null, 2))
  console.error(error)
  process.exitCode = 1
} finally {
  cdp?.close()
  edge.kill()
  await delay(500)
  writeFileSync(edgeLog, edgeOutput)
  try {
    rmSync(profileDir, { recursive: true, force: true })
  } catch {
    // Edge can briefly retain cache handles on Windows; the temp profile is safe to leave behind.
  }
}
