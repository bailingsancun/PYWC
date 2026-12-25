import Button from '@mui/material/Button'
import { ArrowLeft, House } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('页面未找到')

  return (
    <div className="not-found-page">
      <section className="not-found-page__copy" aria-labelledby="not-found-title">
        <p className="page-eyebrow"><span aria-hidden="true" />404 / ARCHIVE GAP</p>
        <div className="not-found-page__code" aria-hidden="true">
          <span>4</span>
          <i><b /></i>
          <span>4</span>
        </div>
        <h1 id="not-found-title">这一页暂未入档</h1>
        <p>你抵达了一处尚未收录的坐标。回到文化探索继续浏览，或从产品首页重新出发。</p>
        <div className="not-found-page__actions">
          <Button component={Link} to="/explore" variant="contained" startIcon={<ArrowLeft size={18} />} data-magnetic-target="true">
            返回文化探索
          </Button>
          <Button component={Link} to="/" variant="text" startIcon={<House size={18} />} data-magnetic-target="true">
            产品首页
          </Button>
        </div>
      </section>

      <div className="not-found-page__locator" aria-hidden="true">
        <div className="not-found-page__locator-ring">
          <span>未定位</span>
          <i /><i /><i />
        </div>
        <p><span>INDEX</span><b />NO. 404</p>
      </div>
    </div>
  )
}
