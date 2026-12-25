import Button from '@mui/material/Button'
import { ArrowRight, MapPin } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { CulturalEntity } from '../../api/request'
import { KineticPageTitle } from '../../components/KineticPageTitle'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { QueryState } from './components'
import { ChinaRegionMap } from './ChinaRegionMap'
import { RegionProfileTransition } from './RegionProfileTransition'
import { useArchiveVisibility, useEntities, useEntity } from './api'

export function RegionsPage() {
  useDocumentTitle('地域与流派')
  const visibility = useArchiveVisibility()
  const [params, setParams] = useSearchParams()
  const traditions = useEntities({ type: 'tradition', pageSize: 50, sort: 'name' }, visibility)
  const requested = params.get('tradition')
  const entries = traditions.data?.items.filter((entry) => entry.mapRegionName) ?? []
  const activeSummary = entries.find((item) => item.traditionCode === requested) ?? entries[0]
  const active = useEntity(activeSummary?.id, visibility)
  const [displayedEntity, setDisplayedEntity] = useState<CulturalEntity | null>(null)
  const profile = displayedEntity?.details.tradition

  useEffect(() => {
    if (!displayedEntity && active.data) setDisplayedEntity(active.data)
  }, [active.data, displayedEntity])

  useEffect(() => {
    if (!requested && activeSummary?.traditionCode) {
      setParams({ tradition: activeSummary.traditionCode }, { replace: true, preventScrollReset: true })
    }
  }, [activeSummary?.traditionCode, requested, setParams])

  const selectTradition = useCallback((traditionCode: string) => {
    setParams({ tradition: traditionCode }, { preventScrollReset: true })
  }, [setParams])

  return (
    <div className="archive-page regions-story-page">
      <header className="story-page-heading story-page-heading--regions">
        <div className="story-page-heading__title">
          <p className="page-eyebrow">REGION & TRADITION / 03</p>
          <KineticPageTitle title="一方水土，一套影法" />
        </div>
        <p className="story-page-heading__intro">从省域进入地方皮影档案，比较影偶造型、设色、唱腔和常演剧目。地图表达当前资料索引，不替代真实的流派传播边界。</p>
      </header>

      <QueryState loading={traditions.isLoading} error={traditions.error} empty={!entries.length}>
        <>
          <section className="region-explorer" aria-label="地方皮影交互档案">
            <div className="region-explorer__map">
              <ChinaRegionMap
                entries={entries}
                activeRegionName={activeSummary?.mapRegionName}
                onSelect={selectTradition}
              />
            </div>

            <div className="region-explorer__profile">
              <QueryState
                loading={!displayedEntity && active.isLoading}
                error={!displayedEntity ? active.error : null}
                empty={!displayedEntity && !active.isLoading}
              >
                {displayedEntity && (
                  <RegionProfileTransition
                    displayedEntity={displayedEntity}
                    error={active.error}
                    onDisplay={setDisplayedEntity}
                    targetEntity={active.data}
                    targetId={activeSummary?.id}
                  />
                )}
              </QueryState>
            </div>
          </section>

          {displayedEntity && (
            <section className="region-dossier" aria-labelledby="region-dossier-title">
              <header>
                <div><p className="page-eyebrow">REGIONAL DOSSIER</p><h2 id="region-dossier-title">影法如何在地方生长</h2></div>
                <Button component={Link} to={`/archive/${displayedEntity.id}`} endIcon={<ArrowRight size={18} />}>查看完整档案与来源</Button>
              </header>
              <dl className="region-profile__facts">
                <div><dt><MapPin size={18} />流布区域</dt><dd>{profile?.popularAreas ?? profile?.primaryPlace ?? '待核验'}</dd></div>
                <div><dt>造型</dt><dd>{profile?.stylingFeatures ?? '待核验'}</dd></div>
                <div><dt>设色</dt><dd>{profile?.coloringFeatures ?? '待核验'}</dd></div>
                <div><dt>唱腔</dt><dd>{profile?.singingFeatures ?? '待核验'}</dd></div>
                <div><dt>代表剧目</dt><dd>{profile?.representativePlays ?? '待核验'}</dd></div>
              </dl>
            </section>
          )}
        </>
      </QueryState>
    </div>
  )
}
