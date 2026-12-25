import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LoadingOrbit } from '../../components/LoadingOrbit'
import type { ArchiveLocationState } from './archiveLocationState'
import { PuppetsPage } from './PuppetsPage'

export function PuppetArchiveLayout() {
  const location = useLocation()
  const state = location.state as ArchiveLocationState | null
  const galleryRoute = location.pathname === '/explore/puppets'
  const dialogRoute = state?.background === 'puppets'

  if (!galleryRoute && !dialogRoute) return <Outlet />

  return (
    <>
      <PuppetsPage
        background={dialogRoute}
        backgroundScrollPosition={state?.galleryScrollPosition}
        sourceLocation={dialogRoute ? state?.returnTo : undefined}
      />
      {dialogRoute && (
        <Suspense fallback={<div className="archive-dialog-route-pending" role="status"><LoadingOrbit /><span>正在展开档案</span></div>}>
          <Outlet />
        </Suspense>
      )}
    </>
  )
}
