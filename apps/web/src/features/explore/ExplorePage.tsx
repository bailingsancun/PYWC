import Button from '@mui/material/Button'
import { ArrowRight, Box, Clock3, Hammer, MapPinned, Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { ArchiveIntro, ArchiveSearch, DossierLine, QueryState } from './components'
import { useArchiveVisibility, useDiscovery } from './api'

const entrances = [
  { type: 'cultural_object', title: '影偶与藏品图鉴', description: '从馆藏编号、材料与出处观察一件真实影偶。', href: '/explore/puppets', icon: Box },
  { type: 'tradition', title: '地域与流派', description: '按地域与传承谱系理解造型、唱腔和表演差异。', href: '/explore/regions', icon: MapPinned },
  { type: 'craft_process', title: '制作与操演工艺', description: '沿选皮、雕刻、敷彩、装订到操演依次展开。', href: '/explore/craft', icon: Hammer },
  { type: 'historical_event', title: '历史脉络', description: '把事实、待考内容和来源状态放在同一时间轴。', href: '/explore/history', icon: Clock3 },
  { type: 'play', title: '剧目与人物关系', description: '从统一档案详情继续追踪剧目、角色与人物。', href: '/explore/puppets?type=play', icon: Search },
] as const

export function ExplorePage() {
  useDocumentTitle('文化探索')
  const visibility = useArchiveVisibility()
  const discovery = useDiscovery(visibility)
  const navigate = useNavigate()
  const counts = new Map(discovery.data?.entries.map((entry) => [entry.type, entry.count]))

  return (
    <div className="archive-page">
      <ArchiveIntro eyebrow="CULTURAL ARCHIVE / 01" title="从一件影偶，读到一方水土" description="沿着影偶、地域、工艺与剧目的线索进入文化档案，在真实影像与馆藏记录之间逐步展开。" aside={<><strong>{discovery.data?.featured.length ?? 0}</strong><span>当前精选条目</span></>} />
      <ArchiveSearch label="搜索名称与摘要" onSubmit={(query) => navigate(`/explore/puppets?q=${encodeURIComponent(query)}`)} />

      <QueryState loading={discovery.isLoading} error={discovery.error} empty={false}>
        <section className="archive-entrances" aria-labelledby="entrances-title">
          <div className="section-heading"><p className="page-eyebrow">INDEX / 五条阅读路径</p><h2 id="entrances-title">选择你要追的线索</h2></div>
          {entrances.map((entrance, index) => {
            const Icon = entrance.icon
            return (
              <Link className="archive-entrance" to={entrance.href} key={entrance.title}>
                <span className="archive-entrance__index">0{index + 1}</span><Icon aria-hidden="true" />
                <div><h3>{entrance.title}</h3><p>{entrance.description}</p></div>
                <span className="archive-entrance__count">{counts.get(entrance.type) ?? 0} 条</span><ArrowRight aria-hidden="true" />
              </Link>
            )
          })}
        </section>

        <section className="featured-dossiers" aria-labelledby="featured-title">
          <div className="section-heading section-heading--inline"><div><p className="page-eyebrow">CURRENT PROJECTION</p><h2 id="featured-title">当前可读档案</h2></div><Button component={Link} to="/explore/puppets" endIcon={<ArrowRight size={18} />}>查看索引</Button></div>
          <QueryState loading={false} error={null} empty={!discovery.data?.featured.length}>
            {discovery.data?.featured.map((entity) => <DossierLine entity={entity} key={entity.id} />)}
          </QueryState>
        </section>
      </QueryState>
    </div>
  )
}
