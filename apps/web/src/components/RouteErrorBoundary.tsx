import Button from '@mui/material/Button'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'

export function RouteErrorBoundary() {
  const error = useRouteError()
  const title = isRouteErrorResponse(error) && error.status === 404 ? '这一页尚未收录' : '页面暂时无法打开'
  return (
    <main className="route-error" id="main-content">
      <AlertTriangle aria-hidden="true" />
      <p className="page-eyebrow">CLOUD-SHADOW / ERROR</p>
      <h1>{title}</h1>
      <p>你可以返回文化档案，或重新加载当前页面。</p>
      <div className="route-error__actions">
        <Button component={Link} to="/explore" variant="contained" startIcon={<Home size={18} />}>返回探索</Button>
        <Button variant="outlined" onClick={() => window.location.reload()} startIcon={<RotateCcw size={18} />}>重新加载</Button>
      </div>
    </main>
  )
}
