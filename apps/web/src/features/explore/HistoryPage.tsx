import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { QueryState } from './components'
import { useArchiveVisibility, useEntities } from './api'
import { HistoryTimelineStage } from './HistoryTimelineStage'

export function HistoryPage() {
  useDocumentTitle('历史脉络')
  const visibility = useArchiveVisibility()
  const history = useEntities({ type: 'historical_event', pageSize: 50, sort: 'oldest' }, visibility)

  return <div className="archive-page history-story-page">
    <QueryState loading={history.isLoading} error={history.error} empty={!history.data?.items.length}>
      {history.data?.items && <HistoryTimelineStage events={history.data.items} />}
    </QueryState>
  </div>
}
