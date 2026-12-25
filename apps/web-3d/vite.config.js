import { defineConfig } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import basicSsl from '@vitejs/plugin-basic-ssl'
import vue from '@vitejs/plugin-vue'

const DEFAULT_BACKEND_ORIGIN = resolveDefaultBackendOrigin()
const projectDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(projectDir, '../..')
const basisDecoderDir = resolve(projectDir, 'node_modules/three/examples/jsm/libs/basis')
const galleryDecoderAssets = [
  { name: 'basis_transcoder.js', contentType: 'text/javascript; charset=utf-8' },
  { name: 'basis_transcoder.wasm', contentType: 'application/wasm' }
]

function galleryDecoderAssetsPlugin({ emitBuildAssets = false } = {}) {
  return {
    name: 'cloud-shadow-gallery-decoder-assets',
    buildStart() {
      if (!emitBuildAssets) return
      galleryDecoderAssets.forEach((asset) => {
        this.emitFile({
          type: 'asset',
          fileName: `assets/decoders/basis/${asset.name}`,
          source: readFileSync(resolve(basisDecoderDir, asset.name))
        })
      })
    },
    configureServer(server) {
      server.middlewares.use('/assets/decoders/basis/', (request, response, next) => {
        const fileName = String(request.url || '').split('?')[0].replace(/^\/+/, '')
        const asset = galleryDecoderAssets.find((item) => item.name === fileName)
        if (!asset) return next()

        response.statusCode = 200
        response.setHeader('Content-Type', asset.contentType)
        response.setHeader('Cache-Control', 'public, max-age=3600')
        response.end(readFileSync(resolve(basisDecoderDir, asset.name)))
      })
    }
  }
}

function resolveLanIp() {
  const interfaces = networkInterfaces()
  const virtualNamePattern = /Loopback|Virtual|VMware|Hyper-V|WSL|Docker|Meta/i
  const preferredIp = process.env.CLOUD_SHADOW_LAN_IP?.trim()
  if (preferredIp) return preferredIp

  const entries = Object.entries(interfaces).sort(([left], [right]) => {
    const priority = (name) => /Ethernet|以太网|有线/i.test(name) ? 0 : (/WLAN|Wi[ -]?Fi|Wireless|无线/i.test(name) ? 2 : 1)
    return priority(left) - priority(right)
  })

  for (const [name, addresses] of entries) {
    if (virtualNamePattern.test(name)) continue

    const match = addresses?.find((item) => (
      item.family === 'IPv4' &&
      !item.internal &&
      !item.address.startsWith('127.') &&
      !item.address.startsWith('169.254.')
    ))

    if (match) return match.address
  }

  return '127.0.0.1'
}

function resolveDefaultBackendOrigin() {
  return `https://${resolveLanIp()}:8080`
}

function resolveHttpsConfig(enabled) {
  if (!enabled) return undefined

  const certFile = process.env.VITE_HTTPS_CERT || resolve(repoRoot, 'certs', 'cloud-shadow-dev.pem')
  const keyFile = process.env.VITE_HTTPS_KEY || resolve(repoRoot, 'certs', 'cloud-shadow-dev-key.pem')

  if (existsSync(certFile) && existsSync(keyFile)) {
    return {
      cert: readFileSync(certFile),
      key: readFileSync(keyFile)
    }
  }

  return {}
}

function resolveProxyTarget() {
  const value = process.env.VITE_PROXY_TARGET || process.env.VITE_API_BASE_URL || DEFAULT_BACKEND_ORIGIN
  if (!/^https:\/\//i.test(value)) return DEFAULT_BACKEND_ORIGIN

  try {
    return new URL(value).origin
  } catch {
    return DEFAULT_BACKEND_ORIGIN
  }
}

const proxyTarget = resolveProxyTarget()
const proxyOptions = {
  target: proxyTarget,
  changeOrigin: true,
  secure: false
}

export default defineConfig(({ command }) => {
  const httpsConfig = resolveHttpsConfig(command !== 'build')

  return {
    plugins: [
      galleryDecoderAssetsPlugin({ emitBuildAssets: command === 'build' }),
      vue(),
      ...(command !== 'build' && !httpsConfig.cert ? [basicSsl()] : [])
    ],
    server: {
      host: '0.0.0.0',
      port: 5190,
      https: httpsConfig,
      proxy: {
        '/api': proxyOptions,
        '/images': proxyOptions,
        '/videos': proxyOptions,
        '/data': proxyOptions
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 4190,
      https: httpsConfig
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('@mediapipe')) return 'vendor-mediapipe'
            if (id.includes('echarts')) return 'vendor-echarts'
            if (id.includes('three')) return 'vendor-three'
            if (id.includes('vue') || id.includes('pinia')) return 'vendor-vue'
            return 'vendor'
          }
        }
      }
    }
  }
})
