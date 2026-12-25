import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { ArrowLeft, ArrowRight, ExternalLink, MapPin, Sparkles } from 'lucide-react'
import { type MouseEvent, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CulturalEntity } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import type { Visibility } from './api'
import { useEntities } from './api'

type Props = {
  entity: CulturalEntity
  visibility: Visibility
}

export function TraditionDetailView({ entity, visibility }: Props) {
  const navigate = useNavigate()
  const traditions = useEntities({ type: 'tradition', pageSize: 50, sort: 'name' }, visibility)
  const profile = entity.details.tradition
  const schoolCode = entity.schoolCode ?? profile?.schoolCode
  const peers = useMemo(() => {
    const items = traditions.data?.items ?? []
    const matching = schoolCode ? items.filter((item) => item.schoolCode === schoolCode) : []
    const current = matching.some((item) => item.id === entity.id) ? matching : [entity, ...matching]
    return current.sort((left, right) => (left.mapRegionName ?? left.name).localeCompare(right.mapRegionName ?? right.name, 'zh-CN'))
  }, [entity, schoolCode, traditions.data?.items])
  const [activeMediaIndex, setActiveMediaIndex] = useState(0)
  const media = entity.media
  const activeMedia = media[activeMediaIndex] ?? media[0]

  useDocumentTitle(`${entity.name} · ${profile?.schoolName ?? '地域流派'}`)
  useEffect(() => setActiveMediaIndex(0), [entity.id])

  const schoolName = profile?.schoolName ?? entity.schoolName ?? '影系待核验'
  const activeMediaTitle = activeMedia?.caption || activeMedia?.altText || `${entity.name}影像 ${activeMediaIndex + 1}`
  const navigateToPeer = (event: MouseEvent<HTMLAnchorElement>, peerId: string) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    navigate(`/archive/${peerId}`, {
      preventScrollReset: true,
      state: { preserveTraditionScroll: true, scrollPosition: window.scrollY },
    })
  }

  return (
    <div className="tradition-detail">
      <Link className="archive-back" to={`/explore/regions?tradition=${encodeURIComponent(entity.traditionCode ?? '')}`}><ArrowLeft size={18} /> 返回地域流派</Link>
      <header className="tradition-detail__hero">
        <div>
          <p className="page-eyebrow">REGIONAL TRADITION / {schoolName}</p>
          <h1>{entity.name}</h1>
          <p>{entity.summary ?? '地方皮影摘要待核验。'}</p>
        </div>
        <div className="tradition-detail__hero-meta"><MapPin size={18} aria-hidden="true" /><span>{profile?.primaryPlace ?? entity.mapRegionName ?? '地域待核验'}</span><span>{peers.length} 个地区档案</span></div>
      </header>

      <div className="tradition-detail__workspace">
        <aside className="tradition-detail__rail" aria-label={`${schoolName}覆盖地区`}>
          <p className="page-eyebrow">SCHOOL INDEX</p>
          <h2>{schoolName}</h2>
          <p>同一影系下的地方档案。选择地区，比较它们在造型、设色与唱腔上的差异。</p>
          <nav>
            {peers.map((peer) => <Link key={peer.id} to={`/archive/${peer.id}`} onClick={(event) => navigateToPeer(event, peer.id)} preventScrollReset aria-current={peer.id === entity.id ? 'page' : undefined}><span>{peer.mapRegionName ?? peer.name}</span><ArrowRight size={16} /></Link>)}
          </nav>
          <Link className="tradition-detail__map-link" to={`/explore/regions?tradition=${encodeURIComponent(entity.traditionCode ?? '')}`}>回到地图索引 <ArrowRight size={16} /></Link>
        </aside>

        <div className="tradition-detail__content">
          <section className="tradition-observation" aria-labelledby="tradition-observation-title">
            <div className="tradition-observation__media">
              {activeMedia ? <AuthenticatedImage assetId={activeMedia.assetId} profileCode={activeMedia.profileCode} alt={activeMedia.altText} className="tradition-observation__hero-image" /> : <div className="tradition-observation__missing">当前地区暂无影像资料</div>}
              <div className="tradition-observation__media-footer"><span>{String(activeMediaIndex + 1).padStart(2, '0')} / {String(media.length).padStart(2, '0')}</span><p>{activeMediaTitle}</p></div>
            </div>
            <div className="tradition-observation__info">
              <p className="page-eyebrow">PUPPET OBSERVATION</p>
              <h2 id="tradition-observation-title">先看见形，再读懂地方</h2>
              <p>影像来自当前地域档案的媒体绑定。图注、署名和许可状态按原始记录展示。</p>
              <dl>
                <Fact label="影系" value={schoolName} />
                <Fact label="流布区域" value={profile?.popularAreas} />
                <Fact label="影像图注" value={activeMedia?.caption ?? activeMedia?.altText} />
                <Fact label="署名" value={activeMedia?.attribution} />
                <Fact label="许可状态" value={rightsStatusLabel(activeMedia?.rightsStatus)} />
              </dl>
              <div className="tradition-observation__controls" aria-label="切换影像">
                <Tooltip title="上一张影像"><span><IconButton disabled={media.length < 2} onClick={() => setActiveMediaIndex((index) => (index - 1 + media.length) % media.length)} aria-label="上一张影像"><ArrowLeft /></IconButton></span></Tooltip>
                <Tooltip title="下一张影像"><span><IconButton disabled={media.length < 2} onClick={() => setActiveMediaIndex((index) => (index + 1) % media.length)} aria-label="下一张影像"><ArrowRight /></IconButton></span></Tooltip>
              </div>
            </div>
          </section>

          {media.length > 1 && <div className="tradition-observation__thumbs" aria-label="选择影像">
            {media.map((item, index) => <button key={`${item.assetId}-${index}`} type="button" aria-label={`查看影像 ${index + 1}`} aria-current={index === activeMediaIndex ? 'true' : undefined} onClick={() => setActiveMediaIndex(index)}><AuthenticatedImage assetId={item.assetId} profileCode={item.profileCode} alt="" /></button>)}
          </div>}

          <section className="tradition-notes" aria-labelledby="tradition-notes-title">
            <div className="section-heading"><p className="page-eyebrow">LOCAL CHARACTER</p><h2 id="tradition-notes-title">一地一套影法</h2></div>
            <div className="tradition-notes__grid">
              <Note title="造型" value={profile?.stylingFeatures} />
              <Note title="设色" value={profile?.coloringFeatures} />
              <Note title="唱腔" value={profile?.singingFeatures} />
              <Note title="代表剧目" value={profile?.representativePlays} />
            </div>
          </section>

          <section className="tradition-sources" aria-labelledby="tradition-sources-title">
            <div className="section-heading"><p className="page-eyebrow">SOURCES / RIGHTS</p><h2 id="tradition-sources-title">来源与许可</h2></div>
            {entity.sources.length ? <div className="source-list">{entity.sources.map((source, index) => <article key={source.id}><span>{String(index + 1).padStart(2, '0')}</span><div><h3>{source.title}</h3><p>{[source.publisher, source.type, source.locator].filter(Boolean).join(' · ')}</p><small>{source.licenseText ?? '许可说明缺失'} · {source.verificationStatus}</small></div>{source.url && <a href={source.url} target="_blank" rel="noreferrer" aria-label={`打开来源：${source.title}`}><ExternalLink size={19} /></a>}</article>)}</div> : <p className="missing-copy">当前地区尚无来源记录。</p>}
          </section>
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value?: string | null }) {
  return <div><dt>{label}</dt><dd>{value || '待核验'}</dd></div>
}

function Note({ title, value }: { title: string; value?: string | null }) {
  return <article><span><Sparkles size={16} aria-hidden="true" />{title}</span><p>{value || '该字段尚未补齐。'}</p></article>
}

function rightsStatusLabel(value?: string) {
  if (!value || value === 'unknown') return '待核验'
  const labels: Record<string, string> = { cleared: '已确认', restricted: '受限使用', public_domain: '公有领域' }
  return labels[value] ?? value
}
