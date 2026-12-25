import Button from '@mui/material/Button'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CraftKineticTitle } from '../../components/CraftKineticTitle'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { QueryState } from './components'
import { useArchiveVisibility, useEntities, useEntity } from './api'
import { CraftProcessStage } from './CraftProcessStage'

export function CraftPage() {
  useDocumentTitle('制作与操演工艺')
  const visibility = useArchiveVisibility()
  const processes = useEntities({ type: 'craft_process', pageSize: 20, sort: 'name' }, visibility)
  const selectedId = processes.data?.items[0]?.id
  const detail = useEntity(selectedId, visibility)
  const steps = detail.data?.details.craft?.steps ?? []

  return <div className="archive-page craft-story-page">
    <header className="story-page-heading story-page-heading--craft"><div className="story-page-heading__title"><p className="page-eyebrow">CRAFT PROCESS / 04</p><CraftKineticTitle level={1} mode="ambient" title="从一张皮开始" /></div><p className="story-page-heading__intro">八道工序不是八张装饰卡片，而是一条材料逐渐获得轮廓、颜色和动作能力的连续路径。</p></header>
    <QueryState loading={processes.isLoading || detail.isLoading} error={processes.error ?? detail.error} empty={!detail.data || !steps.length}>
      {detail.data && <>
        <CraftProcessStage entity={detail.data} />
        <section className="craft-process-outro">
          <div><p className="page-eyebrow">PROCESS DOSSIER</p><h2>从工序进入完整档案</h2><p>继续查看八道工序的整理依据、媒体说明与来源记录。</p></div>
          <Button component={Link} to={`/archive/${detail.data.id}`} endIcon={<ArrowRight size={18} />} data-magnetic-target="true">查看完整流程来源</Button>
        </section>
      </>}
    </QueryState>
  </div>
}
