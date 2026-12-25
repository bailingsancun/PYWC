import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { ArrowRight, Database, FileQuestion, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { CulturalEntitySummary } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { KineticPageTitle } from '../../components/KineticPageTitle'
import { LoadingOrbit } from '../../components/LoadingOrbit'

export const entityTypeLabels: Record<string, string> = {
  place: '地域', tradition: '流派', person: '人物', organization: '机构', play: '剧目',
  play_version: '剧目版本', cultural_character: '角色', cultural_object: '影偶与藏品',
  craft_process: '制作工艺', historical_event: '历史节点', heritage_project: '保护项目', cultural_event: '文化活动',
}

export function ArchiveIntro({ eyebrow, title, description, aside }: { eyebrow: string; title: string; description: string; aside?: ReactNode }) {
  return (
    <header className="archive-intro">
      <div><p className="page-eyebrow">{eyebrow}</p><KineticPageTitle title={title} /><p>{description}</p></div>
      {aside && <div className="archive-intro__aside">{aside}</div>}
    </header>
  )
}

export function QueryState({ loading, error, empty, children }: { loading: boolean; error: Error | null; empty: boolean; children: ReactNode }) {
  if (loading) return <div className="query-state" role="status" aria-live="polite"><LoadingOrbit /><span>正在读取 V2 档案</span></div>
  if (error) return <Alert severity="error" className="query-alert">{error.message}</Alert>
  if (empty) return <div className="query-state query-state--empty"><FileQuestion aria-hidden="true" /><strong>没有找到匹配的条目</strong><p>可以清除检索条件后重新查看。</p></div>
  return children
}

export function EntityMedia({ entity, className, lazy = false }: { entity: CulturalEntitySummary; className?: string; lazy?: boolean }) {
  const media = entity.media[0]
  if (!media) return <div className={`entity-media entity-media--missing ${className ?? ''}`}><Database aria-hidden="true" /><span>影像资料缺失</span></div>
  return <AuthenticatedImage assetId={media.assetId} profileCode={media.profileCode} alt={media.altText} className={`entity-media ${className ?? ''}`} lazy={lazy} />
}

export function DossierLine({ entity }: { entity: CulturalEntitySummary }) {
  return (
    <article className="dossier-line">
      <div><span>{entityTypeLabels[entity.type] ?? entity.type}</span><h2>{entity.name}</h2></div>
      <p>{entity.summary ?? '摘要待核验。'}</p>
      <Button component={Link} to={`/archive/${entity.id}`} endIcon={<ArrowRight size={18} />}>查看档案</Button>
    </article>
  )
}

export function ArchiveSearch({ defaultValue = '', onSubmit, label = '搜索档案' }: { defaultValue?: string; onSubmit: (value: string) => void; label?: string }) {
  return (
    <form className="archive-search" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSubmit(String(data.get('q') ?? '').trim()) }} role="search">
      <Search size={20} aria-hidden="true" />
      <label htmlFor="archive-search-input">{label}</label>
      <input id="archive-search-input" name="q" defaultValue={defaultValue} maxLength={128} placeholder={label} />
      <Button type="submit" variant="contained">检索</Button>
    </form>
  )
}
