import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { LogIn, Menu, Moon, Sun, UserRound, X } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useAppearance } from '../appearance/AppearanceContext'
import { AmbientScene } from './AmbientScene'
import { resolveAmbientScene } from './ambientSceneModel'

const navigation = [
  { label: '探索总览', href: '/explore' },
  { label: '影偶图鉴', href: '/explore/puppets' },
  { label: '地域流派', href: '/explore/regions' },
  { label: '制作工艺', href: '/explore/craft' },
  { label: '历史脉络', href: '/explore/history' },
]

export function AppShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const pendingPath = useRef<string | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { colors, effectiveMode, setThemeMode } = useAppearance()
  const ambientScene = resolveAmbientScene(location.pathname, location.search)

  const queueNavigation = (path: string) => {
    pendingPath.current = path
    setDrawerOpen(false)
  }

  const completeNavigation = () => {
    if (!pendingPath.current) return
    const path = pendingPath.current
    pendingPath.current = null
    navigate(path)
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      {ambientScene && <AmbientScene colors={colors} descriptor={ambientScene} colorMode={effectiveMode} />}
      <header className="app-header">
        <div className="app-header__inner">
          <Link className="app-brand" to="/" aria-label="云上皮影首页" data-magnetic-target="true">
            <img src="/media/home/brand-icon.png" alt="" aria-hidden="true" />
            <span><strong>云上皮影</strong><small>CLOUD-SHADOW</small></span>
          </Link>
          <nav className="app-nav" aria-label="文化档案导航">
            {navigation.map((item) => (
              <Link key={item.href} to={item.href} aria-current={location.pathname === item.href ? 'page' : undefined} data-magnetic-target="true">{item.label}</Link>
            ))}
          </nav>
          <div className="app-header__actions">
            <Tooltip title={effectiveMode === 'dark' ? '切换为浅色主题' : '切换为深色主题'}>
              <IconButton
                onClick={(event) => setThemeMode(effectiveMode === 'dark' ? 'light' : 'dark', event.currentTarget)}
                aria-label={effectiveMode === 'dark' ? '切换为浅色主题' : '切换为深色主题'}
                data-magnetic-target="true"
              >
                {effectiveMode === 'dark' ? <Sun /> : <Moon />}
              </IconButton>
            </Tooltip>
            <Button
              component={Link}
              to={user ? '/account' : '/auth?mode=login'}
              variant={user ? 'text' : 'outlined'}
              startIcon={user ? <UserRound size={18} /> : <LogIn size={18} />}
              className="app-header__account"
              data-magnetic-target="true"
            >
              {user ? user.displayName : '登录'}
            </Button>
            <Tooltip title="打开导航">
              <IconButton className="app-header__menu" onClick={() => setDrawerOpen(true)} aria-label="打开导航"><Menu /></IconButton>
            </Tooltip>
          </div>
        </div>
      </header>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)} slotProps={{ transition: { onExited: completeNavigation } }}>
        <div className="app-drawer">
          <div className="app-drawer__header">
            <span>文化档案</span>
            <Tooltip title="关闭导航"><IconButton onClick={() => setDrawerOpen(false)} aria-label="关闭导航"><X /></IconButton></Tooltip>
          </div>
          <nav aria-label="移动端文化档案导航">
            {navigation.map((item) => (
              <button key={item.href} type="button" onClick={() => queueNavigation(item.href)} aria-current={location.pathname === item.href ? 'page' : undefined}>{item.label}</button>
            ))}
          </nav>
          <Button variant="contained" onClick={() => queueNavigation(user ? '/account' : '/auth?mode=login')} startIcon={user ? <UserRound size={18} /> : <LogIn size={18} />}>
            {user ? '账号与设备' : '登录 / 注册'}
          </Button>
        </div>
      </Drawer>

      <main id="main-content" className="app-main">{children}</main>

      <footer className="app-footer">
        <div className="app-footer__inner">
          <div><strong>云上皮影</strong><p>功能开发版本。文化档案正在持续补充与校对。</p></div>
          <nav aria-label="页脚导航">
            <Link to="/privacy">隐私说明</Link>
            <Link to="/terms">使用条款</Link>
            <Link to="/">产品首页</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
