<template>
  <section class="region-light-map">
    <div class="region-light-map__header">
      <span>REGION STREAM</span>
      <strong>地域流派光幕</strong>
    </div>

    <div class="region-light-map__body">
      <div ref="mapElement" class="region-light-map__chart"></div>
      <aside class="region-light-map__legend">
        <div
          v-for="school in schools"
          :key="school.code || school.name"
          class="region-light-map__legend-item"
          :style="{ '--school-color': school.color }"
        >
          <span></span>
          <b>{{ school.name }}</b>
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { MapChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([MapChart, TooltipComponent, CanvasRenderer])

const props = defineProps({
  mapUrl: {
    type: String,
    required: true
  },
  schools: {
    type: Array,
    default: () => []
  },
  regions: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['select-region', 'hover-region'])
const mapElement = ref(null)
let chart = null
let disposed = false
let registeredMap = null
let chartState = {
  features: [],
  provinceMap: {},
  regionByCode: new Map(),
  featureAnchors: [],
  previewName: ''
}

const MAGNET_RADIUS = 76

function buildProvinceToSchool() {
  const schoolVisuals = new Map(
    props.schools.map((school, index) => [
      school.name,
      {
        color: school.color,
        value: (index + 1) * 100
      }
    ])
  )

  return props.regions.reduce((result, region) => {
    if (!region.provinceName) return result
    const visual = schoolVisuals.get(region.schoolName) || {
      color: '#d7c7a7',
      value: 0
    }
    result[region.provinceName] = {
      ...region,
      color: visual.color,
      value: visual.value
    }
    return result
  }, {})
}

function tooltipFormatter(params) {
  const data = params.data || {}
  const schoolName = data.schoolName || '其他影系'
  const summary = data.summary ? `<div class="tip-summary">${data.summary}</div>` : ''
  return `
    <div class="region-map-tip">
      <strong>${params.name}</strong>
      <span>${schoolName}</span>
      ${summary}
    </div>
  `
}

async function loadChinaMap() {
  const response = await fetch(props.mapUrl)
  if (!response.ok) {
    throw new Error(`Failed to load China map: HTTP ${response.status}`)
  }
  return response.json()
}

function normalizeRegion(region) {
  if (!region) return null
  return {
    ...region,
    school: region.schoolCode
  }
}

function pointInRing(point, ring = []) {
  const [x, y] = point
  let inside = false

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersects) inside = !inside
  }

  return inside
}

function pointInPolygon(point, polygon = []) {
  if (!polygon.length || !pointInRing(point, polygon[0])) return false
  return !polygon.slice(1).some((hole) => pointInRing(point, hole))
}

function pointInFeature(point, feature) {
  const geometry = feature?.geometry
  if (!geometry) return false

  if (geometry.type === 'Polygon') {
    return pointInPolygon(point, geometry.coordinates)
  }

  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((polygon) => pointInPolygon(point, polygon))
  }

  return false
}

function flattenCoordinates(coordinates, result = []) {
  if (!Array.isArray(coordinates)) return result
  if (typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number') {
    result.push(coordinates)
    return result
  }
  coordinates.forEach((item) => flattenCoordinates(item, result))
  return result
}

function createFeatureAnchor(feature, region) {
  const points = flattenCoordinates(feature?.geometry?.coordinates || [])
  if (!points.length || !region?.code) return null

  const bounds = points.reduce(
    (result, [x, y]) => ({
      minX: Math.min(result.minX, x),
      maxX: Math.max(result.maxX, x),
      minY: Math.min(result.minY, y),
      maxY: Math.max(result.maxY, y)
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    }
  )

  return {
    name: feature.properties.name,
    region,
    geoPoint: [
      (bounds.minX + bounds.maxX) / 2,
      (bounds.minY + bounds.maxY) / 2
    ]
  }
}

function emitRegionSelect(region) {
  const normalized = normalizeRegion(region)
  if (!normalized?.code) return
  emit('select-region', normalized)
}

async function renderChart() {
  if (!mapElement.value || !props.mapUrl || !props.schools.length || !props.regions.length) return

  const chinaMap = await loadChinaMap()
  if (disposed || !mapElement.value) return

  const processedMap = JSON.parse(JSON.stringify(chinaMap))
  processedMap.features = processedMap.features.filter((feature) => feature.properties.name !== '南海诸岛')

  registeredMap = `cloud-shadow-china-${Date.now()}`
  echarts.registerMap(registeredMap, processedMap)

  const provinceMap = buildProvinceToSchool()
  const regionByCode = new Map(props.regions.map((region) => [region.code, region]))
  const mapData = processedMap.features.map((feature) => {
    const provinceName = feature.properties.name
    const region = provinceMap[provinceName]
    const color = region?.color || '#43382b'
    return {
      name: provinceName,
      value: region?.value || 0,
      schoolName: region?.schoolName,
      summary: region?.summary,
      region,
      itemStyle: {
        areaColor: region ? color : 'rgba(84,72,58,0.45)'
      }
    }
  })
  chartState = {
    features: processedMap.features,
    provinceMap,
    regionByCode,
    featureAnchors: processedMap.features
      .map((feature) => createFeatureAnchor(feature, provinceMap[feature.properties.name]))
      .filter(Boolean),
    previewName: ''
  }

  chart?.dispose()
  chart = echarts.init(mapElement.value, null, { renderer: 'canvas' })
  chart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: tooltipFormatter,
        backgroundColor: 'rgba(11, 16, 19, 0.88)',
        borderColor: 'rgba(240, 210, 150, 0.48)',
        borderWidth: 1,
        borderRadius: 4,
        padding: 12,
        textStyle: {
          color: '#f5ead7',
          fontSize: 12
        },
        extraCssText: 'box-shadow: 0 16px 36px rgba(0,0,0,.34); backdrop-filter: blur(8px);'
      },
      series: [
        {
          name: 'Shadow Play Regions',
          type: 'map',
          map: registeredMap,
          roam: false,
          layoutCenter: ['50%', '58%'],
          layoutSize: '108%',
          zoom: 1,
          label: {
            show: true,
            color: 'rgba(247,239,219,0.84)',
            fontSize: 12,
            fontWeight: 700,
            textShadowBlur: 6,
            textShadowColor: 'rgba(0,0,0,0.8)'
          },
          itemStyle: {
            borderColor: 'rgba(246,199,111,0.48)',
            borderWidth: 0.8,
            shadowBlur: 10,
            shadowColor: 'rgba(246,199,111,0.16)'
          },
          emphasis: {
            itemStyle: {
              areaColor: '#f4c76f',
              borderColor: '#fff3cf',
              borderWidth: 1.6,
              shadowBlur: 28,
              shadowColor: 'rgba(244,199,111,0.5)'
            },
            label: {
              color: '#20120a',
              fontSize: 13,
              fontWeight: 900
            }
          },
          select: {
            itemStyle: {
              areaColor: '#f4c76f'
            }
          },
          data: mapData,
          animationDuration: 900,
          animationEasing: 'cubicOut'
        }
      ]
    },
    true
  )

  chart.off('click')
  chart.on('click', (params) => {
    emitRegionSelect(params.data?.region)
  })

  chart.off('mouseover')
  chart.on('mouseover', (params) => {
    emit('hover-region', normalizeRegion(params.data?.region))
  })

  chart.off('mouseout')
  chart.on('mouseout', () => {
    emit('hover-region', null)
  })
}

function resizeChart() {
  chart?.resize()
}

function getNearestMagneticRegion(pixel) {
  if (!chart) return null

  let nearest = null
  chartState.featureAnchors.forEach((anchor) => {
    const anchorPixel = chart.convertToPixel({ seriesIndex: 0 }, anchor.geoPoint)
    if (!Array.isArray(anchorPixel) || !Number.isFinite(anchorPixel[0]) || !Number.isFinite(anchorPixel[1])) return

    const distance = Math.hypot(anchorPixel[0] - pixel[0], anchorPixel[1] - pixel[1])
    if (distance <= MAGNET_RADIUS && (!nearest || distance < nearest.distance)) {
      nearest = {
        distance,
        region: anchor.region
      }
    }
  })

  return normalizeRegion(nearest?.region)
}

function getRegionAtPoint(clientX, clientY, options = {}) {
  if (!chart || !mapElement.value) return null

  const rect = mapElement.value.getBoundingClientRect()
  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
    return null
  }

  const pixel = [clientX - rect.left, clientY - rect.top]
  const geoPoint = chart.convertFromPixel({ seriesIndex: 0 }, pixel)
  if (!Array.isArray(geoPoint) || !Number.isFinite(geoPoint[0]) || !Number.isFinite(geoPoint[1])) {
    return null
  }

  const feature = chartState.features.find((item) => pointInFeature(geoPoint, item))
  if (feature?.properties?.name) {
    return normalizeRegion(chartState.provinceMap[feature.properties.name])
  }

  return options.magnetic ? getNearestMagneticRegion(pixel) : null
}

function clearGesturePreview() {
  if (!chart || !chartState.previewName) return
  chart.dispatchAction({
    type: 'downplay',
    seriesIndex: 0,
    name: chartState.previewName
  })
  chartState.previewName = ''
}

function setGesturePreview(regionCode) {
  if (!chart || !regionCode) {
    clearGesturePreview()
    return
  }

  const region = chartState.regionByCode.get(regionCode)
  const provinceName = region?.provinceName
  if (!provinceName) {
    clearGesturePreview()
    return
  }

  if (chartState.previewName === provinceName) return
  clearGesturePreview()
  chart.dispatchAction({
    type: 'highlight',
    seriesIndex: 0,
    name: provinceName
  })
  chartState.previewName = provinceName
}

function selectRegionByCode(regionCode) {
  emitRegionSelect(chartState.regionByCode.get(regionCode))
}

onMounted(() => {
  renderChart().catch((error) => {
    console.error('[CloudShadow] Failed to render region map.', error)
  })
  window.addEventListener('resize', resizeChart)
})

watch(
  () => [props.mapUrl, props.schools, props.regions],
  () => {
    renderChart().catch((error) => {
      console.error('[CloudShadow] Failed to refresh region map.', error)
    })
  },
  { deep: true }
)

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('resize', resizeChart)
  chart?.dispose()
})

defineExpose({
  getRegionAtPoint,
  setGesturePreview,
  clearGesturePreview,
  selectRegionByCode
})
</script>

<style scoped>
.region-light-map {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 0;
  background:
    linear-gradient(135deg, rgba(8, 12, 13, 0.32), rgba(33, 19, 8, 0.24)),
    radial-gradient(circle at 50% 30%, rgba(244, 199, 111, 0.12), transparent 48%);
  box-shadow: inset 0 0 80px rgba(244, 199, 111, 0.08);
}

.region-light-map::before {
  content: '';
  position: absolute;
  inset: 52px clamp(10px, 2vw, 22px) 16px;
  pointer-events: none;
  border: 1px solid rgba(246, 238, 224, 0.12);
  box-shadow: inset 0 0 44px rgba(95, 238, 230, 0.08);
}

.region-light-map__header {
  position: absolute;
  top: 24px;
  left: clamp(16px, 2.8vw, 34px);
  right: clamp(16px, 2.8vw, 34px);
  z-index: 4;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  pointer-events: none;
  color: rgba(246, 238, 224, 0.92);
}

.region-light-map__header span {
  flex: 0 0 auto;
  font: 700 12px/1 "Cascadia Mono", Consolas, monospace;
  color: rgba(244, 199, 111, 0.74);
}

.region-light-map__header strong {
  min-width: 0;
  max-width: 66vw;
  font-size: clamp(22px, 4.2vw, 42px);
  letter-spacing: 0;
  line-height: 1.08;
  text-align: right;
  overflow-wrap: anywhere;
}

.region-light-map__body {
  position: absolute;
  inset: 0;
  z-index: 2;
  min-height: 0;
  flex: 1;
  display: block;
}

.region-light-map__chart {
  width: 100%;
  height: 100%;
  min-height: 420px;
}

.region-light-map__legend {
  position: absolute;
  left: clamp(18px, 3vw, 44px);
  right: clamp(18px, 3vw, 44px);
  bottom: 16px;
  z-index: 3;
  display: grid;
  grid-template-columns: repeat(4, minmax(120px, 1fr));
  gap: 10px;
  pointer-events: none;
}

.region-light-map__legend-item {
  min-height: 34px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  color: rgba(246, 238, 224, 0.88);
  border: 1px solid rgba(246, 238, 224, 0.1);
  background: rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(10px);
}

.region-light-map__legend-item span {
  width: 10px;
  height: 10px;
  background: var(--school-color);
  box-shadow: 0 0 16px var(--school-color);
}

.region-light-map__legend-item b {
  font-size: 13px;
}

:global(.region-map-tip strong) {
  display: block;
  margin-bottom: 6px;
  color: #f4c76f;
  font-size: 15px;
}

:global(.region-map-tip span) {
  display: block;
  color: rgba(246, 238, 224, 0.86);
}

:global(.region-map-tip .tip-summary) {
  max-width: 220px;
  margin-top: 8px;
  color: rgba(246, 238, 224, 0.68);
  line-height: 1.6;
}

@media (max-width: 900px) {
  .region-light-map {
    min-height: 0;
  }

  .region-light-map__legend {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    left: 16px;
    right: 16px;
    bottom: 14px;
  }

  .region-light-map__header {
    top: 18px;
    left: 12px;
    right: 18px;
    gap: 12px;
  }

  .region-light-map__header strong {
    font-size: clamp(21px, 5vw, 30px);
    max-width: 58vw;
  }
}
</style>
