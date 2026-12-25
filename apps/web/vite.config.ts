import { readFileSync } from 'node:fs'
import { Agent } from 'node:https'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const currentDirectory = dirname(fileURLToPath(import.meta.url))
const certificateDirectory = resolve(currentDirectory, '../../certs')

export default defineConfig(({ command, mode }) => {
  const httpsEnabled = command === 'serve' && mode !== 'http'
  const fileEnvironment = loadEnv(mode, currentDirectory, '')
  const developmentHost = process.env.CLOUD_SHADOW_DEV_HOST
    ?? fileEnvironment.CLOUD_SHADOW_DEV_HOST
    ?? 'cloudshadow.test'
  const proxyTarget = process.env.VITE_PROXY_TARGET
    ?? fileEnvironment.VITE_PROXY_TARGET
    ?? `${httpsEnabled ? 'https' : 'http'}://127.0.0.1:8080`
  const httpsOptions = httpsEnabled
    ? {
        cert: readFileSync(resolve(certificateDirectory, 'cloud-shadow-dev.pem')),
        key: readFileSync(resolve(certificateDirectory, 'cloud-shadow-dev-key.pem')),
      }
    : undefined
  const proxyAgent = httpsEnabled
    ? new Agent({ ca: readFileSync(resolve(certificateDirectory, 'cloud-shadow-dev-ca.pem')) })
    : undefined
  const apiProxy = {
    target: proxyTarget,
    changeOrigin: true,
    secure: true,
    agent: proxyAgent,
  }

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5174,
      strictPort: true,
      allowedHosts: [developmentHost, 'localhost', 'frp-sea.com'],
      https: httpsOptions,
      proxy: {
        '/api': apiProxy,
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 4174,
      allowedHosts: [developmentHost, 'localhost', 'frp-sea.com'],
      https: httpsOptions,
      proxy: {
        '/api': apiProxy,
      },
    },
  }
})
