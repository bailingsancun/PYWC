import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(scriptDir, '..', '..')
const targetUrl = process.argv[2] || 'https://localhost:4192/gallery'
const device = String(process.env.QA_DEVICE || 'desktop').toLowerCase()
const viewport = device === 'mobile'
  ? { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }
  : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }
const outputDir = resolve(
  process.argv[3] || join(projectDir, 'qa-screenshots', 'science-furniture-r4-runtime-final', `zone-cdp-${device}`)
)
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const debugPort = Number(process.env.CDP_PORT || 9237)
const profileDir = join(tmpdir(), `cloud-shadow-zone-cdp-${process.pid}-${Date.now()}`)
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
      canvases: document.querySelectorAll('canvas').length,
      glbs: performance.getEntriesByType('resource').filter((entry) => entry.name.includes('.glb')).length
    }))()`)
    if (state.readyState === 'complete' && state.hud && !state.loading && state.canvases >= 1 && state.glbs >= 3) {
      await delay(1500)
      return state
    }
    await delay(250)
  }
  throw new Error('Gallery did not become ready within 30 seconds')
}

async function dispatchKey(cdp, code, durationMs) {
  const key = code === 'KeyW' ? 'w' : code === 'KeyA' ? 'a' : code === 'KeyD' ? 'd' : code === 'KeyS' ? 's' : ''
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent('keydown', { code: ${JSON.stringify(code)}, key: ${JSON.stringify(key)}, bubbles: true }))`)
  await delay(durationMs)
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent('keyup', { code: ${JSON.stringify(code)}, key: ${JSON.stringify(key)}, bubbles: true }))`)
  await delay(350)
}

async function rotateTowardWall(cdp, side) {
  const direction = side === 'left' ? -1 : 1
  await evaluate(cdp, `(() => {
    const canvas = document.querySelector('.gallery-stage__world canvas:last-of-type') || document.querySelector('canvas')
    if (!canvas) throw new Error('Gallery canvas missing')
    const rect = canvas.getBoundingClientRect()
    const startX = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const pointerId = 17
    canvas.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerId, pointerType: 'mouse', button: 0, buttons: 1, clientX: startX, clientY: y
    }))
    const total = ${direction} * (Math.PI / 2) / 0.0025
    for (let step = 1; step <= 8; step += 1) {
      const x = startX + total * step / 8
      window.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerId, pointerType: 'mouse', button: -1, buttons: 1, clientX: x, clientY: y
      }))
    }
    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, pointerId, pointerType: 'mouse', button: 0, buttons: 0,
      clientX: startX + total, clientY: y
    }))
    return { side: ${JSON.stringify(side)}, total }
  })()`)
  await delay(900)
}

async function screenshot(cdp, filePath) {
  const result = await cdp.call('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false
  })
  writeFileSync(filePath, Buffer.from(result.data, 'base64'))
}

async function collectState(cdp) {
  return evaluate(cdp, `(() => ({
    href: location.href,
    title: document.title,
    readyState: document.readyState,
    loadingLayer: Boolean(document.querySelector('.loading-layer')),
    hud: Boolean(document.querySelector('.gallery-hud')),
    focusText: document.querySelector('.gallery-focus')?.innerText || '',
    canvases: [...document.querySelectorAll('canvas')].map((canvas) => ({
      width: canvas.width,
      height: canvas.height,
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight
    })),
    resources: performance.getEntriesByType('resource')
      .filter((entry) => entry.name.includes('.glb') || entry.name.includes('/api/v1/gallery/zones/'))
      .map((entry) => ({
        name: entry.name,
        duration: Math.round(entry.duration),
        transferSize: entry.transferSize,
        encodedBodySize: entry.encodedBodySize,
        responseStatus: entry.responseStatus
      }))
  }))()`)
}

const requestedRoutes = new Set(
  String(process.env.QA_ROUTES || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
)
const routes = [
  { id: 'entry', hudMarker: 'ENTRY', side: null, moves: [] },
  { id: 'origin', hudMarker: '01', side: 'left', moves: [['KeyW', 1700], ['KeyA', 3000]] },
  { id: 'regions', hudMarker: '02', side: 'left', moves: [['KeyW', 1700], ['KeyA', 3600], ['KeyW', 2600]] },
  { id: 'craft', hudMarker: '03', side: 'left', moves: [['KeyW', 1700], ['KeyA', 3000], ['KeyW', 5250]] },
  { id: 'ai-lab', hudMarker: '06', side: 'right', moves: [['KeyW', 1700], ['KeyD', 3000]] },
  { id: 'heritage', hudMarker: '05', side: 'right', moves: [['KeyW', 1700], ['KeyD', 3600], ['KeyW', 2600]] },
  { id: 'characters', hudMarker: '04', side: 'right', moves: [['KeyW', 1700], ['KeyD', 3000], ['KeyW', 5250]] }
].filter((route) => requestedRoutes.size === 0 || requestedRoutes.has(route.id))

const events = { console: [], exceptions: [], logs: [], failed: [], canceled: [], responses: [] }
const requestUrls = new Map()
const report = {
  targetUrl,
  device,
  viewport,
  startedAt: new Date().toISOString(),
  routes: [],
  events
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
  cdp.on('Network.requestWillBeSent', ({ requestId, request }) => {
    if (requestId && request?.url) requestUrls.set(requestId, request.url)
  })
  cdp.on('Network.loadingFinished', ({ requestId }) => {
    requestUrls.delete(requestId)
  })
  cdp.on('Network.loadingFailed', (entry) => {
    const failure = {
      url: requestUrls.get(entry.requestId) || '',
      errorText: entry.errorText,
      canceled: Boolean(entry.canceled)
    }
    requestUrls.delete(entry.requestId)
    if (failure.canceled) events.canceled.push(failure)
    else events.failed.push(failure)
  })
  cdp.on('Network.responseReceived', ({ response, type }) => {
    if (response?.status >= 400 || response?.url?.includes('.glb')) {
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

  for (const route of routes) {
    const routeStartedAt = new Date().toISOString()
    await cdp.call('Page.navigate', { url: targetUrl })
    await waitForReady(cdp)
    for (const [code, durationMs] of route.moves) {
      await dispatchKey(cdp, code, durationMs)
    }
    const zoneState = await collectState(cdp)
    const zoneHudMarker = zoneState.focusText.split(/\r?\n/).find((line) => line.trim())?.trim() || ''
    const reachedExpectedZone = zoneHudMarker === route.hudMarker
    if (route.side) await rotateTowardWall(cdp, route.side)
    await delay(800)
    const fileName = `zone-${route.id}.png`
    await screenshot(cdp, join(outputDir, fileName))
    const state = await collectState(cdp)
    report.routes.push({
      ...route,
      routeStartedAt,
      capturedAt: new Date().toISOString(),
      screenshot: fileName,
      zoneFocusText: zoneState.focusText,
      zoneHudMarker,
      reachedExpectedZone,
      state
    })
    console.log(`[zone-cdp] captured ${route.id}: ${state.focusText.replace(/\s+/g, ' ').trim() || 'no focused exhibit'}`)
  }

  const failedRoutes = report.routes.filter((route) => !route.reachedExpectedZone)
  report.verification = {
    routesPassed: report.routes.length - failedRoutes.length,
    routesTotal: report.routes.length,
    failedRouteIds: failedRoutes.map((route) => route.id)
  }
  report.completedAt = new Date().toISOString()
  writeFileSync(join(outputDir, 'zone-cdp-report.json'), JSON.stringify(report, null, 2))
  console.log(`[zone-cdp] report: ${join(outputDir, 'zone-cdp-report.json')}`)
  if (failedRoutes.length) {
    console.error(`[zone-cdp] HUD verification failed: ${failedRoutes.map((route) => route.id).join(', ')}`)
    process.exitCode = 1
  }
} catch (error) {
  report.failedAt = new Date().toISOString()
  report.error = error?.stack || String(error)
  writeFileSync(join(outputDir, 'zone-cdp-report.json'), JSON.stringify(report, null, 2))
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
