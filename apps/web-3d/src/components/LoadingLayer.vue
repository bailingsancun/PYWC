<template>
  <div
    class="loading-layer"
    :class="[`is-${phase}`, { leaving }]"
    :style="layerStyle"
    :aria-label="label"
  >
    <div class="loading-layer__curtain" aria-hidden="true"></div>

    <LoadingMobius :progress="progress" :reveal-progress="revealProgress" />

    <div class="loading-layer__glyphs" aria-hidden="true">
      <span v-for="glyph in glyphs" :key="glyph.id" :style="glyph.style">{{ glyph.char }}</span>
    </div>

    <div class="loading-layer__core" aria-hidden="true">
      <div class="loading-layer__readout">
        <span>{{ readoutLabel }}</span>
        <strong>{{ progressDigits }}</strong>
        <em>%</em>
      </div>
    </div>

    <p class="loading-layer__caption">
      <span>{{ title }}</span>
      <em v-if="subtitle">{{ subtitle }}</em>
    </p>
    <small>{{ displayPhaseLabel }}</small>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import LoadingMobius from './LoadingMobius.vue'

const props = defineProps({
  progress: {
    type: Number,
    required: true
  },
  phase: {
    type: String,
    default: 'loading'
  },
  revealProgress: {
    type: Number,
    default: 0
  },
  leaving: {
    type: Boolean,
    default: false
  },
  label: {
    type: String,
    default: '加载中'
  },
  title: {
    type: String,
    default: 'Cloud Shadow V2'
  },
  subtitle: {
    type: String,
    default: ''
  },
  readoutLabel: {
    type: String,
    default: 'SYS'
  },
  phaseLabel: {
    type: String,
    default: ''
  }
})

const layerStyle = computed(() => {
  const openProgress = props.phase === 'opening'
    ? easeInOutCubic(normalizeSegment(props.revealProgress, 0.5, 1))
    : 0
  const uiOpacity = props.phase === 'morphing' || props.phase === 'opening'
    ? Math.max(0, 1 - normalizeSegment(props.revealProgress, 0.04, 0.28))
    : 1
  const coreOpacity = props.phase === 'opening'
    ? Math.max(0, 1 - normalizeSegment(props.revealProgress, 0.88, 1))
    : 1

  return {
    '--curtain-hole': `${openProgress * 156}vmax`,
    '--curtain-feather': openProgress > 0 ? '4.8vmax' : '0px',
    '--loading-ui-opacity': uiOpacity.toFixed(3),
    '--loading-core-opacity': coreOpacity.toFixed(3)
  }
})

function normalizeSegment(value, start, end) {
  return Math.min(1, Math.max(0, (value - start) / Math.max(end - start, 0.0001)))
}

function easeInOutCubic(value) {
  const x = Math.min(1, Math.max(0, value))
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

const displayPhaseLabel = computed(() => {
  if (props.phaseLabel) return props.phaseLabel
  if (props.phase === 'settling') return 'SHAPE LOCK'
  if (props.phase === 'morphing') return 'RING FORM'
  if (props.phase === 'opening') return 'OPENING FIELD'
  return 'GENERATING FIELD'
})

const progressDigits = computed(() => String(Math.round(props.progress)).padStart(3, '0'))

const glyphChars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ+-*/=%#@$<>[]{}()光影皮戏AI'
const compactGlyphField = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches
const glyphColumns = compactGlyphField ? 32 : 44
const glyphCount = compactGlyphField ? 520 : 920
const glyphs = Array.from({ length: glyphCount }, (_, index) => {
  const col = index % glyphColumns
  const row = Math.floor(index / glyphColumns)
  const jitterX = (seededUnit(index, 13.17) - 0.5) * 1.9
  const jitterY = (seededUnit(index, 37.91) - 0.5) * 1.6
  const char = glyphChars[Math.floor(seededUnit(index, 61.43) * glyphChars.length) % glyphChars.length]

  return {
    id: index,
    char,
    style: {
      left: `${Math.max(0.6, Math.min(99, 1.2 + col * (compactGlyphField ? 3.1 : 2.28) + jitterX))}%`,
      top: `${Math.max(0.6, Math.min(99, 2.4 + row * (compactGlyphField ? 5.8 : 5.1) + jitterY))}%`,
      animationDelay: `${(seededUnit(index, 83.29) * -4.8).toFixed(3)}s`,
      animationDuration: `${(2 + seededUnit(index, 107.71) * 2.8).toFixed(3)}s`,
      fontSize: `${(9 + seededUnit(index, 131.19) * 7).toFixed(2)}px`,
      opacity: `${(0.16 + seededUnit(index, 167.53) * 0.52).toFixed(3)}`
    }
  }
})

function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * salt) * 43758.5453
  return value - Math.floor(value)
}
</script>
