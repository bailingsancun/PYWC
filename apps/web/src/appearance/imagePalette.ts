import { QuantizerCelebi, Score, hexFromArgb } from '@material/material-color-utilities'
import { CLOUD_SHADOW_SEED } from '../theme'

const ALGORITHM_VERSION = 'mcu-celebi-v1'
const memoryCache = new Map<string, string>()

function cacheKey(value: string) {
  return `cloud-shadow.palette.${ALGORITHM_VERSION}.${value}`
}

function readCached(value: string) {
  const memory = memoryCache.get(value)
  if (memory) return memory
  try {
    const stored = window.sessionStorage.getItem(cacheKey(value))
    if (stored && /^#[0-9a-f]{6}$/i.test(stored)) {
      memoryCache.set(value, stored)
      return stored
    }
  } catch {
    // Session storage is an optional performance cache.
  }
  return null
}

function storeCached(value: string, color: string) {
  memoryCache.set(value, color)
  try {
    window.sessionStorage.setItem(cacheKey(value), color)
  } catch {
    // Palette extraction remains available when storage is restricted.
  }
}

function loadImage(blob: Blob) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image palette source could not be decoded'))
    }
    image.src = url
  })
}

export async function extractImageSeed(blob: Blob, identity: string) {
  const cached = readCached(identity)
  if (cached) return cached
  if (!blob.type.startsWith('image/')) return CLOUD_SHADOW_SEED

  const image = await loadImage(blob)
  if (!image.naturalWidth || !image.naturalHeight) return CLOUD_SHADOW_SEED
  const sampleSize = 112
  const scale = Math.min(sampleSize / image.naturalWidth, sampleSize / image.naturalHeight, 1)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return CLOUD_SHADOW_SEED
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data
  const pixels: number[] = []
  for (let index = 0; index < data.length; index += 4) {
    if ((data[index + 3] ?? 0) < 200) continue
    const red = data[index] ?? 0
    const green = data[index + 1] ?? 0
    const blue = data[index + 2] ?? 0
    pixels.push((0xff000000 | (red << 16) | (green << 8) | blue) >>> 0)
  }
  if (!pixels.length) return CLOUD_SHADOW_SEED
  const ranked = Score.score(QuantizerCelebi.quantize(pixels, 128), { desired: 4, filter: true })
  const color = ranked[0] ? hexFromArgb(ranked[0]) : CLOUD_SHADOW_SEED
  storeCached(identity, color)
  return color
}
