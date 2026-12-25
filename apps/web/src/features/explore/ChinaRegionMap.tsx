import MenuItem from '@mui/material/MenuItem'
import Select, { type SelectChangeEvent } from '@mui/material/Select'
import { MapChart } from 'echarts/charts'
import { AriaComponent, TooltipComponent } from 'echarts/components'
import { init, registerMap, use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { Check } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CulturalEntitySummary } from '../../api/request'
import { useAppearance } from '../../appearance/AppearanceContext'
import { clearVirtualMagneticTarget, setVirtualMagneticTarget } from '../../appearance/magneticTargetEvents'
import chinaGeoJson from './china.json'

type RegionEntry = CulturalEntitySummary & {
  mapRegionName?: string
  schoolCode?: string
  schoolName?: string
}

type Props = {
  entries: RegionEntry[]
  activeRegionName?: string
  onSelect: (traditionCode: string) => void
}

const schoolColors: Record<string, string> = {
  qinjin: '#b85b4b',
  luanzhou: '#317c78',
  shandong: '#aa812d',
  hangzhou: '#786aa2',
  chuanedian: '#577a49',
  xianggan: '#426f9a',
  chaozhou: '#9e5070',
  other: '#73777d',
}

const schoolOrder = ['qinjin', 'luanzhou', 'shandong', 'hangzhou', 'chuanedian', 'xianggan', 'chaozhou', 'other']

const mapSource = {
  ...chinaGeoJson,
  features: chinaGeoJson.features.filter((feature) => feature.properties.name !== '南海诸岛'),
}

const featureByName = new Map(mapSource.features.map((feature) => [feature.properties.name, feature]))

type Coordinate = [number, number]

function featureRings(feature: (typeof mapSource.features)[number]) {
  const geometry = feature.geometry as {
    coordinates: Coordinate[][] | Coordinate[][][]
    type: 'Polygon' | 'MultiPolygon'
  }
  return geometry.type === 'Polygon'
    ? geometry.coordinates as Coordinate[][]
    : (geometry.coordinates as Coordinate[][][]).flat()
}

function projectedRegionShape(chart: ReturnType<typeof init>, name: string) {
  const feature = featureByName.get(name)
  if (!feature) return null
  const projectedRings = featureRings(feature).map((ring) => {
    const step = Math.max(1, Math.ceil(ring.length / 360))
    const sampled = ring.filter((_, index) => index % step === 0)
    const last = ring.at(-1)
    if (last && sampled.at(-1) !== last) sampled.push(last)
    return sampled.map((coordinate) => chart.convertToPixel({ seriesIndex: 0 }, coordinate) as number[])
  }).filter((ring) => ring.length > 2)

  const points = projectedRings.flat()
  if (!points.length || points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) return null
  const minX = Math.min(...points.map(([x]) => x))
  const maxX = Math.max(...points.map(([x]) => x))
  const minY = Math.min(...points.map(([, y]) => y))
  const maxY = Math.max(...points.map(([, y]) => y))
  const padding = 3
  const width = maxX - minX + padding * 2
  const height = maxY - minY + padding * 2
  const path = projectedRings.map((ring) => ring.map(([x, y], index) => (
    `${index === 0 ? 'M' : 'L'}${(x - minX + padding).toFixed(1)} ${(y - minY + padding).toFixed(1)}`
  )).join(' ') + ' Z').join(' ')

  return {
    height,
    path,
    width,
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  }
}

use([MapChart, TooltipComponent, AriaComponent, CanvasRenderer])
registerMap('cloud-shadow-china', mapSource as never)

function cssColor(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

export function ChinaRegionMap({ entries, activeRegionName, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof init> | null>(null)
  const selectRef = useRef(onSelect)
  const [mapEnabled, setMapEnabled] = useState(() => !window.matchMedia('(max-width: 800px)').matches)
  const selectLabelId = useId()
  const { effectiveMode } = useAppearance()
  const entryByName = useMemo(
    () => new Map(entries.filter((entry) => entry.mapRegionName).map((entry) => [entry.mapRegionName!, entry])),
    [entries],
  )
  const schools = useMemo(() => schoolOrder.flatMap((code) => {
    const entry = entries.find((item) => item.schoolCode === code)
    return entry?.schoolName ? [{ code, name: entry.schoolName, color: schoolColors[code] }] : []
  }), [entries])
  const selectableEntries = useMemo(
    () => entries.filter((entry) => entry.mapRegionName && entry.traditionCode),
    [entries],
  )

  const selectRegion = (event: SelectChangeEvent<string>) => {
    const entry = entryByName.get(event.target.value)
    if (entry?.traditionCode) onSelect(entry.traditionCode)
  }

  useEffect(() => {
    selectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 800px)')
    const update = (event: MediaQueryListEvent) => setMapEnabled(!event.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container || !mapEnabled) return
    const chart = init(container, undefined, { renderer: 'canvas' })
    const projectedShapeCache = new Map<string, ReturnType<typeof projectedRegionShape>>()
    chartRef.current = chart
    const onSurface = cssColor('--cs-sys-color-on-surface', effectiveMode === 'dark' ? '#f4efec' : '#1d1b1a')
    const outline = cssColor('--cs-sys-color-outline-variant', effectiveMode === 'dark' ? '#544945' : '#d0c4bf')
    const surface = cssColor('--cs-sys-color-surface-container-high', effectiveMode === 'dark' ? '#302b29' : '#eee7e3')
    const tooltipSurface = cssColor('--cs-sys-color-surface-container-lowest', effectiveMode === 'dark' ? '#211d1c' : '#fff')
    const regionData = [...entryByName.entries()].map(([name, entry]) => ({
      name,
      value: schoolOrder.indexOf(entry.schoolCode ?? 'other') + 1,
      schoolName: entry.schoolName ?? '影系待核验',
      traditionCode: entry.traditionCode,
      selected: name === activeRegionName,
      itemStyle: { areaColor: schoolColors[entry.schoolCode ?? 'other'] ?? schoolColors.other },
    }))

    chart.setOption({
      animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDuration: 720,
      animationEasing: 'cubicOut',
      backgroundColor: 'transparent',
      aria: { enabled: true, description: '中国地方皮影分布地图，可选择省级地域查看档案。' },
      tooltip: {
        trigger: 'item',
        confine: true,
        borderWidth: 0,
        backgroundColor: tooltipSurface,
        textStyle: { color: onSurface, fontFamily: 'var(--cs-sys-font-body)', fontSize: 13 },
        formatter: (params: { name?: string; data?: { schoolName?: string } }) => {
          const name = params.name ?? '地域'
          return `${name}<br/>${params.data?.schoolName ?? '暂无地域档案'}`
        },
      },
      series: [{
        type: 'map',
        map: 'cloud-shadow-china',
        roam: false,
        selectedMode: 'single',
        zoom: 1.16,
        center: [104.5, 36.5],
        label: { show: false, color: onSurface, fontSize: 10 },
        itemStyle: { areaColor: surface, borderColor: outline, borderWidth: 0.8 },
        emphasis: {
          label: { show: true, color: onSurface, fontSize: 12, fontWeight: 700 },
          itemStyle: { borderColor: onSurface, borderWidth: 1.5, shadowBlur: 18, shadowColor: 'rgba(0,0,0,.2)' },
        },
        select: {
          label: { show: true, color: '#ffffff', fontSize: 12, fontWeight: 700 },
          itemStyle: { borderColor: '#ffffff', borderWidth: 2, shadowBlur: 22, shadowColor: 'rgba(0,0,0,.26)' },
        },
        data: regionData,
      }],
    })

    chart.on('click', (event) => {
      const entry = event.name ? entryByName.get(event.name) : undefined
      if (entry?.traditionCode) selectRef.current(entry.traditionCode)
    })
    chart.on('mouseover', (event) => {
      if (!event.name || !entryByName.has(event.name)) return
      const shape = projectedShapeCache.get(event.name) ?? projectedRegionShape(chart, event.name)
      if (!shape) return
      projectedShapeCache.set(event.name, shape)
      setVirtualMagneticTarget({
        height: shape.height,
        id: `china-region-${event.name}`,
        owner: container,
        path: shape.path,
        width: shape.width,
        x: shape.x,
        y: shape.y,
      })
    })
    chart.on('mouseout', () => clearVirtualMagneticTarget(container))
    const observer = new ResizeObserver(() => {
      projectedShapeCache.clear()
      clearVirtualMagneticTarget(container)
      chart.resize()
    })
    observer.observe(container)
    return () => {
      clearVirtualMagneticTarget(container)
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [activeRegionName, effectiveMode, entryByName, mapEnabled])

  return (
    <section className="region-map" aria-label="地域地图索引">
      <div className="region-map__toolbar">
        <div className="region-map__field">
          <span id={selectLabelId}>地域索引</span>
          <Select<string>
            className="region-map__select"
            value={activeRegionName ?? ''}
            onChange={selectRegion}
            displayEmpty
            renderValue={(value) => value || '选择地域'}
            inputProps={{ 'aria-labelledby': selectLabelId }}
            data-magnetic-target="true"
            MenuProps={{
              anchorOrigin: { horizontal: 'left', vertical: 'bottom' },
              disableScrollLock: true,
              slotProps: {
                paper: { className: 'region-map__menu-paper' },
              },
              transformOrigin: { horizontal: 'left', vertical: 'top' },
            }}
          >
            {selectableEntries.map((entry) => (
              <MenuItem
                className="region-map__menu-item"
                data-magnetic-target="true"
                key={entry.id}
                value={entry.mapRegionName}
              >
                <span>{entry.mapRegionName}</span>
                {entry.mapRegionName === activeRegionName && <Check size={17} aria-hidden="true" />}
              </MenuItem>
            ))}
          </Select>
        </div>
        <span>{entries.length} 个地域档案</span>
      </div>
      <div ref={containerRef} className="region-map__canvas" role="img" aria-label="中国地方皮影分布地图" />
      <ul className="region-map__legend" aria-label="影系图例">
        {schools.map((school) => (
          <li key={school.code}><i style={{ background: school.color }} /><span>{school.name}</span></li>
        ))}
      </ul>
    </section>
  )
}
