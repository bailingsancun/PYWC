import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import path, { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.env.UNI_INPUT_DIR = path.resolve(process.env.UNI_INPUT_DIR || process.cwd())

/**
 * 把 Web 版的 `calc(N * var(--rpx))` 还原成小程序原生 `Nrpx`。
 * V2 Web 为了在桌面端保住 750rpx 设计基准，把所有 rpx 写成了 calc(N * var(--rpx))；
 * 小程序本来就有 rpx 单位（1rpx = 屏宽/750），直接还原即可，样式文件几乎不用改。
 */
const rpxToNative = () => ({
  postcssPlugin: 'dsh-rpx-to-native',
  Declaration(decl) {
    if (!decl.value || !decl.value.includes('var(--rpx)')) return
    decl.value = decl.value.replace(
      /calc\(\s*(-?\d*\.?\d+)\s*\*\s*var\(--rpx\)\s*\)/g,
      (_, raw) => {
        const value = Number(raw)
        if (!Number.isFinite(value)) return `${raw}rpx`
        if (value === 0) return '0'
        return `${value}rpx`
      }
    )
  }
})
rpxToNative.postcss = true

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

function syncUniCustomDefine(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  const apiBaseUrl = process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL
  const customDefine = process.env.UNI_CUSTOM_DEFINE ? JSON.parse(process.env.UNI_CUSTOM_DEFINE) : {}
  if (apiBaseUrl) {
    customDefine.VITE_API_BASE_URL = apiBaseUrl
  }
  process.env.UNI_CUSTOM_DEFINE = JSON.stringify(customDefine)
}

/**
 * 把样式里的 `url('/images/...')` 改写成完整素材地址。
 * 小程序没有 dev server 的 /images 中间件，Vite 也会把以 / 开头的 url() 当模块解析而报错，
 * 所以统一在构建期拼上素材 origin（VITE_API_BASE_URL）。
 */
const imageUrlToOrigin = (origin) => ({
  postcssPlugin: 'dsh-image-url-origin',
  Declaration(decl) {
    if (!origin) return
    if (!decl.value || !decl.value.includes('url(')) return
    decl.value = decl.value.replace(
      /url\((['"]?)(\/images\/[^)'"]*)\1\)/g,
      (_, quote, path) => `url(${quote}${origin}${path}${quote})`
    )
  }
})
imageUrlToOrigin.postcss = true

/**
 * 小程序端剔除「桌面断点」媒体查询。
 * 源页面为 Web 宽屏（≥600 / ≥900px）写了 clamp()/多列布局，但小程序的媒体查询按工具窗口宽度判定，
 * 在宽屏开发者工具里会把桌面分支误命中（首页标题从 92rpx 变成 clamp(64px, 7.6vw, 118px) 的巨字）。
 * 小程序没有桌面场景，构建 mp-weixin 时直接移除含 min-width 的 @media；H5 构建保留。
 */
const dropDesktopMediaQueries = () => ({
  postcssPlugin: 'dsh-drop-desktop-media-queries',
  AtRule(atRule) {
    // 双重判断：配置阶段与规则执行阶段都确认是小程序平台
    if (!(process.env.UNI_PLATFORM || '').startsWith('mp-')) return
    if (atRule.name !== 'media') return
    if (!/min-width\s*:\s*\d+px/i.test(atRule.params)) return
    atRule.remove()
  }
})
dropDesktopMediaQueries.postcss = true

const isMiniProgram = (process.env.UNI_PLATFORM || '').startsWith('mp-')

export default defineConfig(({ command, mode }) => {
  syncUniCustomDefine(mode)
  const httpsConfig = resolveHttpsConfig(command !== 'build')
  const env = loadEnv(mode, process.cwd(), '')
  const materialOrigin = (process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

  return {
    plugins: [
      uni()
    ],
    css: {
      postcss: {
        plugins: [
          rpxToNative(),
          imageUrlToOrigin(materialOrigin),
          ...(isMiniProgram ? [dropDesktopMediaQueries()] : []),
        ]
      }
    },
    server: {
      host: '0.0.0.0',
      port: 5175,
      https: httpsConfig,
      watch: {
        // 编辑器原子写会创建 .tmpdir 临时目录，监听它会 EBUSY 把 dev 进程打挂
        ignored: [
          '**/*.tmpdir/**',
          '**/*.tmp',
          '**/dist/**',
          '**/node_modules/**',
          '**/_legacy-v1/**',
          '**/static/**'
        ]
      },
      proxy: {
        '/api': proxyOptions,
        '/images': proxyOptions,
        '/videos': proxyOptions,
        '/data': proxyOptions
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 5175,
      https: httpsConfig
    }
  }
})
