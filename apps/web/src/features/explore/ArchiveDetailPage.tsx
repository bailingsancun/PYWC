import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { ThemeProvider } from '@mui/material/styles'
import { ArrowLeft, ArrowRight, ExternalLink, X } from 'lucide-react'
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAppearance } from '../../appearance/AppearanceContext'
import { extractImageSeed } from '../../appearance/imagePalette'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { LoadingOrbit } from '../../components/LoadingOrbit'
import { publishArchivePalette } from '../../components/AmbientScene'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { buildCloudShadowTheme, cloudShadowCssVariables, CLOUD_SHADOW_SEED } from '../../theme'
import { ArchiveIntro, QueryState, entityTypeLabels } from './components'
import { CraftDetailView } from './CraftDetailView'
import { TraditionDetailView } from './TraditionDetailView'
import type { ArchiveLocationState } from './archiveLocationState'
import { useArchiveVisibility, useEntity } from './api'
import { scrollWindowToInstantPosition } from './scrollPosition'

type ArchiveEntity = NonNullable<ReturnType<typeof useEntity>['data']>

export function ArchiveDetailPage() {
  const { entityId } = useParams()
  const visibility = useArchiveVisibility()
  const entity = useEntity(entityId, visibility)
  const location = useLocation()
  const navigate = useNavigate()
  const fullScreen = useMediaQuery('(max-width:700px)')
  const state = location.state as ArchiveLocationState | null
  const inDialog = state?.background === 'puppets'
  const closeDialog = () => navigate(-1)
  const [retainedEntity, setRetainedEntity] = useState<ArchiveEntity | null>(null)
  const restoreFrameRef = useRef(0)
  useEffect(() => {
    if (entity.data) setRetainedEntity(entity.data)
  }, [entity.data])
  const retainingTradition = Boolean(state?.preserveTraditionScroll && entity.isLoading && retainedEntity?.type === 'tradition')
  const displayedEntity = entity.data ?? (retainingTradition ? retainedEntity : null)
  useDocumentTitle(displayedEntity?.name ?? '文化档案')

  const restoreGalleryScroll = useCallback(() => {
    if (!inDialog || !Number.isFinite(state?.galleryScrollPosition)) return
    const scrollPosition = state?.galleryScrollPosition as number
    window.cancelAnimationFrame(restoreFrameRef.current)
    scrollWindowToInstantPosition(scrollPosition)
    restoreFrameRef.current = window.requestAnimationFrame(() => {
      scrollWindowToInstantPosition(scrollPosition)
    })
  }, [inDialog, state?.galleryScrollPosition])

  useLayoutEffect(() => {
    if (!state?.preserveTraditionScroll || !Number.isFinite(state.scrollPosition)) return
    const scrollPosition = state.scrollPosition as number
    window.cancelAnimationFrame(restoreFrameRef.current)
    scrollWindowToInstantPosition(scrollPosition)
    restoreFrameRef.current = window.requestAnimationFrame(() => scrollWindowToInstantPosition(scrollPosition))
    return () => window.cancelAnimationFrame(restoreFrameRef.current)
  }, [entity.data?.id, location.key, state?.preserveTraditionScroll, state?.scrollPosition])

  if (inDialog) {
    return (
      <Dialog
        open
        fullScreen={fullScreen}
        maxWidth="xl"
        onClose={closeDialog}
        aria-labelledby="archive-detail-dialog-title"
        slotProps={{
          paper: { className: 'archive-detail-dialog' },
          transition: { onEntered: restoreGalleryScroll },
        }}
      >
        <Tooltip title="关闭档案">
          <IconButton className="archive-detail-dialog__close" onClick={closeDialog} aria-label="关闭档案">
            <X />
          </IconButton>
        </Tooltip>
        <QueryState loading={entity.isLoading} error={entity.error} empty={!entity.data}>
          {entity.data && (entity.data.type === 'tradition'
            ? <TraditionDetailView entity={entity.data} visibility={visibility} />
            : entity.data.type === 'craft_process'
              ? <CraftDetailView entity={entity.data} />
              : <EntityDetail entity={entity.data} modal />)}
        </QueryState>
      </Dialog>
    )
  }

  return (
    <div className={`archive-page archive-detail-page${displayedEntity?.type === 'tradition' ? ' archive-detail-page--tradition' : ''}${displayedEntity?.type === 'craft_process' ? ' archive-detail-page--craft' : ''}`}>
      {retainingTradition && <div className="archive-detail-refresh" role="status"><LoadingOrbit size="compact" /><span>正在切换地区档案</span></div>}
      {displayedEntity && displayedEntity.type !== 'tradition' && displayedEntity.type !== 'craft_process' && <Link className="archive-back" to="/explore"><ArrowLeft size={18} /> 返回文化探索</Link>}
      <QueryState loading={entity.isLoading && !displayedEntity} error={entity.error} empty={!displayedEntity}>
        {displayedEntity && (displayedEntity.type === 'tradition'
          ? <TraditionDetailView entity={displayedEntity} visibility={visibility} />
          : displayedEntity.type === 'craft_process'
            ? <CraftDetailView entity={displayedEntity} />
            : <EntityDetail entity={displayedEntity} />)}
      </QueryState>
    </div>
  )
}

function EntityDetail({ entity, modal = false }: { entity: NonNullable<ReturnType<typeof useEntity>['data']>; modal?: boolean }) {
  const { effectiveMode } = useAppearance()
  const leadMedia = entity.media[0]
  const paletteIdentity = leadMedia ? `${leadMedia.assetId}.${leadMedia.profileCode}` : entity.id
  const [seedColor, setSeedColor] = useState(CLOUD_SHADOW_SEED)
  useEffect(() => setSeedColor(CLOUD_SHADOW_SEED), [paletteIdentity])
  const onBlobReady = useCallback((blob: Blob) => {
    void extractImageSeed(blob, paletteIdentity).then(setSeedColor).catch(() => setSeedColor(CLOUD_SHADOW_SEED))
  }, [paletteIdentity])
  const localMaterial = useMemo(() => buildCloudShadowTheme(seedColor, effectiveMode === 'dark'), [effectiveMode, seedColor])
  const localVariables = useMemo(() => cloudShadowCssVariables(localMaterial.colors) as CSSProperties, [localMaterial.colors])
  useEffect(() => {
    if (!modal) publishArchivePalette(seedColor)
  }, [effectiveMode, modal, seedColor])

  return (
    <ThemeProvider theme={localMaterial.theme}>
      <div className={`local-palette-detail${modal ? ' local-palette-detail--modal' : ''}`} style={localVariables}>
        {modal ? (
          <header className="detail-dialog-heading">
            <p className="page-eyebrow">ARCHIVE / {entityTypeLabels[entity.type] ?? entity.type}</p>
            <h1 id="archive-detail-dialog-title">{entity.name}</h1>
            <p>{entity.summary ?? '该条目暂无已核验摘要。'}</p>
          </header>
        ) : (
          <ArchiveIntro eyebrow={`ARCHIVE / ${entityTypeLabels[entity.type] ?? entity.type}`} title={entity.name} description={entity.summary ?? '该条目暂无已核验摘要。'} />
        )}

        <section className="detail-observation" aria-label="档案影像观察">
          <div className="detail-observation__media">
            {leadMedia ? <AuthenticatedImage assetId={leadMedia.assetId} profileCode={leadMedia.profileCode} alt={leadMedia.altText} onBlobReady={onBlobReady} /> : <div className="entity-media--missing">影像资料缺失</div>}
            {leadMedia && <p>{leadMedia.caption ?? leadMedia.attribution ?? '图注与署名待补充'}</p>}
          </div>
          <div className="detail-observation__facts">
            <p className="page-eyebrow">BASIC RECORD</p><h2>基本信息</h2>
            <dl>
              <Fact label="资料类型" value={entityTypeLabels[entity.type] ?? entity.type} />
              <Fact label="地域代码" value={entity.placeCode} />
              <Fact label="流派代码" value={entity.traditionCode} />
              <Fact label="年代字段" value={entity.periodCode} />
              <DetailFacts entity={entity} />
            </dl>
            {entity.dataGaps.length > 0 && <div className="data-gaps"><span>资料缺口</span>{entity.dataGaps.map((gap) => <Chip key={gap} label={gap} size="small" />)}</div>}
          </div>
        </section>

        {entity.details.craft?.steps?.length ? (
          <section className="detail-section"><div className="section-heading"><p className="page-eyebrow">ORDERED PROCESS</p><h2>工艺步骤</h2></div><ol className="detail-steps">{entity.details.craft.steps.map((step) => <li key={`${step.order}-${step.name}`}><span>{step.order}</span><div><h3>{step.name}</h3><p>{step.description ?? '说明待核验。'}</p></div></li>)}</ol></section>
        ) : null}

        <section className="detail-section" aria-labelledby="relations-title">
          <div className="section-heading"><p className="page-eyebrow">RELATIONS</p><h2 id="relations-title">人物、剧目与地域关系</h2></div>
          {entity.relations.length ? <div className="relation-list">{entity.relations.map((relation) => <Link key={relation.id} to={`/archive/${relation.entity.id}`}><span>{relation.direction === 'incoming' ? '关联自' : '关联到'} · {relation.type}</span><strong>{relation.entity.name}</strong><ArrowRight size={18} /></Link>)}</div> : <p className="missing-copy">当前没有已登记关系。</p>}
        </section>

        <section className="detail-section" aria-labelledby="sources-title">
          <div className="section-heading"><p className="page-eyebrow">SOURCES & RIGHTS</p><h2 id="sources-title">来源与许可</h2></div>
          {entity.sources.length ? <div className="source-list">{entity.sources.map((source, index) => <article key={source.id}><span>{String(index + 1).padStart(2, '0')}</span><div><h3>{source.title}</h3><p>{[source.publisher, source.type, source.locator].filter(Boolean).join(' · ')}</p><small>{source.licenseText ?? '许可说明缺失'} · {source.verificationStatus}</small></div>{source.url && <a href={source.url} target="_blank" rel="noreferrer" aria-label={`打开来源：${source.title}`}><ExternalLink size={19} /></a>}</article>)}</div> : <p className="missing-copy">来源记录缺失，当前条目不能被视为已完成核验。</p>}
        </section>
      </div>
    </ThemeProvider>
  )
}

function Fact({ label, value }: { label: string; value?: string | null }) {
  return <div><dt>{label}</dt><dd>{value || '缺失'}</dd></div>
}

function DetailFacts({ entity }: { entity: NonNullable<ReturnType<typeof useEntity>['data']> }) {
  const object = entity.details.culturalObject
  const place = entity.details.place
  const tradition = entity.details.tradition
  const historical = entity.details.historical
  return (
    <>
      {object && <><Fact label="文化标签" value={object.cultureLabel} /><Fact label="材质" value={object.medium} /><Fact label="尺寸" value={object.dimensions} /><Fact label="收藏机构" value={object.holdingOrganization} /><Fact label="馆藏说明" value={object.creditLine} /></>}
      {place && <><Fact label="地域类型" value={place.kind} /><Fact label="上级地域" value={place.parentName} /></>}
      {tradition && <Fact label="主要地域" value={tradition.primaryPlace} />}
      {historical && <><Fact label="开始年份" value={historical.startYear?.toString()} /><Fact label="结束年份" value={historical.endYear?.toString()} /><Fact label="主要地域" value={historical.primaryPlace} /></>}
    </>
  )
}
