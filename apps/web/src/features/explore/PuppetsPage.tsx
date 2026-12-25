import Button from '@mui/material/Button'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { ArrowUpRight, Images, LoaderCircle, ScrollText } from 'lucide-react'
import { type MouseEvent, useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { CulturalEntitySummary } from '../../api/request'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { ArchiveIntro, ArchiveSearch, EntityMedia, QueryState, entityTypeLabels } from './components'
import { type EntityQuery, useArchiveVisibility, useInfiniteEntities } from './api'
import { scrollWindowToInstantPosition } from './scrollPosition'

type PuppetsPageProps = {
  background?: boolean
  backgroundScrollPosition?: number
  sourceLocation?: string
}

const masonryTargets = new Map<Element, () => void>()
let masonryObserver: ResizeObserver | null = null

function observeMasonryItem(target: Element, onResize: () => void) {
  if (typeof ResizeObserver === 'undefined') {
    onResize()
    return () => undefined
  }
  masonryObserver ??= new ResizeObserver((entries) => {
    entries.forEach((entry) => masonryTargets.get(entry.target)?.())
  })
  masonryTargets.set(target, onResize)
  masonryObserver.observe(target)
  onResize()
  return () => {
    masonryObserver?.unobserve(target)
    masonryTargets.delete(target)
    if (!masonryTargets.size) {
      masonryObserver?.disconnect()
      masonryObserver = null
    }
  }
}

export function PuppetsPage({ background = false, backgroundScrollPosition, sourceLocation }: PuppetsPageProps) {
  const visibility = useArchiveVisibility()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const effectiveSearchParams = background && sourceLocation
    ? new URLSearchParams(sourceLocation.split('?')[1] ?? '')
    : searchParams
  const query = effectiveSearchParams.get('q') ?? ''
  const requestedType = effectiveSearchParams.get('type')
  const type: EntityQuery['type'] = requestedType === 'play' ? 'play' : 'cultural_object'
  const entities = useInfiniteEntities({ type, q: query || undefined, pageSize: 50, sort: 'name' }, visibility)
  const items = entities.data?.pages.flatMap((page) => page.items) ?? []
  const total = entities.data?.pages[0]?.total ?? 0
  const loadMoreRef = useRef<HTMLButtonElement | null>(null)
  const preservedScrollRef = useRef<number | null>(null)
  const restoreFrameRef = useRef(0)
  const wasBackgroundRef = useRef(background)

  useLayoutEffect(() => {
    const wasBackground = wasBackgroundRef.current
    if (background && Number.isFinite(backgroundScrollPosition)) {
      preservedScrollRef.current = backgroundScrollPosition as number
    }
    const shouldRestore = background || (wasBackground && !background)
    const scrollPosition = preservedScrollRef.current
    wasBackgroundRef.current = background
    if (!shouldRestore || scrollPosition === null) return

    window.cancelAnimationFrame(restoreFrameRef.current)
    scrollWindowToInstantPosition(scrollPosition)
    restoreFrameRef.current = window.requestAnimationFrame(() => {
      scrollWindowToInstantPosition(scrollPosition)
      restoreFrameRef.current = window.requestAnimationFrame(() => {
        scrollWindowToInstantPosition(scrollPosition)
      })
    })
    return () => window.cancelAnimationFrame(restoreFrameRef.current)
  }, [background, backgroundScrollPosition])

  useEffect(() => {
    const target = loadMoreRef.current
    if (!target || !entities.hasNextPage || entities.isFetchingNextPage || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void entities.fetchNextPage()
    }, { rootMargin: '600px 0px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [entities.fetchNextPage, entities.hasNextPage, entities.isFetchingNextPage])

  useEffect(() => {
    if (background || !items.length) return
    const entityId = window.sessionStorage.getItem('cloud-shadow.gallery-focus')
    if (!entityId) return
    const target = document.querySelector<HTMLElement>(`[data-gallery-entity="${CSS.escape(entityId)}"]`)
    if (!target) return
    target.focus({ preventScroll: true })
    window.sessionStorage.removeItem('cloud-shadow.gallery-focus')
  }, [background, items.length])

  const updateParams = (key: string, value: string) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      value ? next.set(key, value) : next.delete(key)
      return next
    })
  }

  return (
    <div className={`archive-page puppet-gallery-page${background ? ' puppet-gallery-page--background' : ''}`} aria-hidden={background || undefined}>
      {!background && <PuppetsDocumentTitle />}
      <ArchiveIntro
        eyebrow="COLLECTION INDEX / 02"
        title={type === 'play' ? '剧目索引' : '影偶与藏品图鉴'}
        description="先看见形态，再进入档案。沿着造型、材质与馆藏线索观察每一件影偶，点击即可展开完整记录。"
        aside={<><strong>{total}</strong><span>当前图鉴总数</span></>}
      />

      <div className="puppet-gallery-tools">
        <ToggleButtonGroup
          exclusive
          value={type}
          onChange={(_, value: EntityQuery['type'] | null) => { if (value) updateParams('type', value === 'play' ? 'play' : '') }}
          aria-label="图鉴内容类型"
          size="small"
        >
          <ToggleButton value="cultural_object"><Images size={17} aria-hidden="true" />影偶藏品</ToggleButton>
          <ToggleButton value="play"><ScrollText size={17} aria-hidden="true" />剧目</ToggleButton>
        </ToggleButtonGroup>
        <ArchiveSearch defaultValue={query} label="按名称或摘要检索" onSubmit={(value) => updateParams('q', value)} />
      </div>

      <QueryState loading={entities.isLoading} error={entities.error} empty={!items.length}>
        <>
          <section className="puppet-masonry" aria-label="图鉴影像瀑布流">
            {items.map((entity, index) => (
              <MasonryArchiveItem key={entity.id} entity={entity} index={index} returnTo={sourceLocation ?? `${location.pathname}${location.search}`} />
            ))}
          </section>
          <div className="puppet-gallery-pagination" aria-live="polite">
            <span>已展示 {items.length} / {total}</span>
            {entities.hasNextPage && (
              <Button
                ref={loadMoreRef}
                variant="outlined"
                disabled={entities.isFetchingNextPage}
                startIcon={<LoaderCircle size={18} aria-hidden="true" />}
                onClick={() => void entities.fetchNextPage()}
              >
                {entities.isFetchingNextPage ? '正在载入' : '继续载入'}
              </Button>
            )}
          </div>
        </>
      </QueryState>
    </div>
  )
}

function PuppetsDocumentTitle() {
  useDocumentTitle('影偶与藏品图鉴')
  return null
}

function MasonryArchiveItem({ entity, index, returnTo }: { entity: CulturalEntitySummary; index: number; returnTo: string }) {
  const itemRef = useRef<HTMLAnchorElement | null>(null)
  const navigate = useNavigate()
  const featured = index % 13 === 0
  const format = featured ? 'feature' : index % 5 === 1 ? 'tall' : index % 5 === 3 ? 'square' : 'portrait'
  const tone = index % 7 === 0 || index % 7 === 4 ? 'stage' : index % 7 === 2 ? 'tint' : 'paper'

  useLayoutEffect(() => {
    const item = itemRef.current
    const grid = item?.parentElement
    if (!item || !grid) return
    const updateSpan = () => {
      const styles = getComputedStyle(grid)
      const row = Number.parseFloat(styles.gridAutoRows) || 8
      const gap = Number.parseFloat(styles.rowGap) || 18
      const height = item.getBoundingClientRect().height
      item.style.gridRowEnd = `span ${Math.ceil((height + gap) / (row + gap))}`
    }
    return observeMasonryItem(item, updateSpan)
  }, [])

  const openDetail = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
      || event.currentTarget.target === '_blank'
    ) return

    event.preventDefault()
    window.sessionStorage.setItem('cloud-shadow.gallery-focus', entity.id)
    navigate(`/archive/${entity.id}`, {
      preventScrollReset: true,
      state: {
        background: 'puppets',
        galleryScrollPosition: window.scrollY,
        returnTo,
      },
    })
  }

  return (
    <Link
      ref={itemRef}
      className="puppet-masonry__item"
      to={`/archive/${entity.id}`}
      state={{ background: 'puppets', returnTo }}
      preventScrollReset
      data-featured={featured || undefined}
      data-format={format}
      data-tone={tone}
      data-gallery-entity={entity.id}
      onClick={openDetail}
      aria-label={`查看档案：${entity.name}`}
    >
      <div className="puppet-masonry__media" data-magnetic-target="true">
        <EntityMedia entity={entity} lazy />
        <span className="puppet-masonry__index">CS · {String(index + 1).padStart(3, '0')}</span>
        <span className="puppet-masonry__view" aria-hidden="true"><ArrowUpRight /></span>
      </div>
      <div className="puppet-masonry__caption">
        <div className="puppet-masonry__meta"><span>{entityTypeLabels[entity.type] ?? entity.type}</span><i /></div>
        <h2>{entity.name}</h2>
        <p>{entity.summary ?? '摘要待核验。'}</p>
      </div>
    </Link>
  )
}
