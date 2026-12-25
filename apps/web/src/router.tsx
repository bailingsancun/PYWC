import { lazy, Suspense } from 'react'
import LinearProgress from '@mui/material/LinearProgress'
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { AppShell } from './components/AppShell'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'

const HomePage = lazy(() => import('./features/home/HomePage').then((module) => ({ default: module.HomePage })))
const ExplorePage = lazy(() => import('./features/explore/ExplorePage').then((module) => ({ default: module.ExplorePage })))
const PuppetArchiveLayout = lazy(() => import('./features/explore/PuppetArchiveLayout').then((module) => ({ default: module.PuppetArchiveLayout })))
const RegionsPage = lazy(() => import('./features/explore/RegionsPage').then((module) => ({ default: module.RegionsPage })))
const CraftPage = lazy(() => import('./features/explore/CraftPage').then((module) => ({ default: module.CraftPage })))
const HistoryPage = lazy(() => import('./features/explore/HistoryPage').then((module) => ({ default: module.HistoryPage })))
const ArchiveDetailPage = lazy(() => import('./features/explore/ArchiveDetailPage').then((module) => ({ default: module.ArchiveDetailPage })))
const AuthPage = lazy(() => import('./features/auth/AuthPage').then((module) => ({ default: module.AuthPage })))
const VerifyEmailPage = lazy(() => import('./features/auth/VerifyEmailPage').then((module) => ({ default: module.VerifyEmailPage })))
const AccountPage = lazy(() => import('./features/account/AccountPage').then((module) => ({ default: module.AccountPage })))
const LegalPage = lazy(() => import('./features/legal/LegalPage').then((module) => ({ default: module.LegalPage })))
const NotFoundPage = lazy(() => import('./features/legal/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))

function Pending() {
  return <LinearProgress aria-label="页面加载中" className="route-progress" />
}

function LazyOutlet() {
  return <Suspense fallback={<Pending />}><Outlet /></Suspense>
}

function ArchiveShell() {
  return <AppShell><ScrollRestoration /><LazyOutlet /></AppShell>
}

export function RequireAuth() {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <Pending />
  if (!user) return <Navigate to={`/auth?mode=login&redirect=${encodeURIComponent(location.pathname)}`} replace />
  return <Outlet />
}

export const router = createBrowserRouter([
  {
    element: <Suspense fallback={<Pending />}><HomePage /></Suspense>,
    path: '/',
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: <ArchiveShell />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: '/explore', element: <ExplorePage /> },
      {
        element: <PuppetArchiveLayout />,
        children: [
          // PuppetArchiveLayout owns the gallery view; this placeholder keeps the
          // route explicit while the same layout renders background dialogs.
          { path: '/explore/puppets', element: <></> },
          { path: '/archive/:entityId', element: <ArchiveDetailPage /> },
        ],
      },
      { path: '/explore/regions', element: <RegionsPage /> },
      { path: '/explore/craft', element: <CraftPage /> },
      { path: '/explore/history', element: <HistoryPage /> },
      { path: '/auth', element: <AuthPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/privacy', element: <LegalPage type="privacy" /> },
      { path: '/terms', element: <LegalPage type="terms" /> },
      {
        element: <RequireAuth />,
        children: [{ path: '/account', element: <AccountPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
