import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

const projectDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(projectDir, '../..')
const DEFAULT_BACKEND_ORIGIN = resolveDefaultBackendOrigin()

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

  if (!existsSync(certFile) || !existsSync(keyFile)) {
    throw new Error('HTTPS certificates not found. Run scripts/setup-mkcert-dev-cert.ps1 first.')
  }

  return {
    cert: readFileSync(certFile),
    key: readFileSync(keyFile)
  }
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

const proxyOptions = {
  target: resolveProxyTarget(),
  changeOrigin: true,
  secure: false
}

export default defineConfig(({ command }) => {
  const httpsConfig = resolveHttpsConfig(command !== 'build')

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      host: '0.0.0.0',
      port: 5177,
      https: httpsConfig,
      proxy: {
        '/api': proxyOptions,
        '/images': proxyOptions,
        '/videos': proxyOptions,
        '/data': proxyOptions
      },
      fs: {
        allow: [
          fileURLToPath(new URL('.', import.meta.url)),
          fileURLToPath(new URL('../../services/backend/server_resources', import.meta.url))
        ]
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 5177,
      https: httpsConfig
    }
  }
})
