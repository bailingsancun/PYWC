import { type MouseEvent, useRef, useState } from 'react'
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { ArrowRight, Menu, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

const navigation = [
  { label: '理念', href: '#mission' },
  { label: '探索', href: '/explore' },
  { label: '创作', href: '#create' },
  { label: '社区', href: '#community' },
  { label: '数字体验', href: '#ecosystem' },
]

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const pendingTarget = useRef<string | null>(null)
  const navigate = useNavigate()
  const closeMenu = () => setOpen(false)

  const navigateFromDrawer = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    event.preventDefault()
    pendingTarget.current = href
    closeMenu()
  }

  const completeDrawerNavigation = () => {
    const href = pendingTarget.current
    if (!href) return

    pendingTarget.current = null
    if (href.startsWith('/')) {
      navigate(href)
      return
    }
    window.history.pushState(null, '', href)
    document.querySelector(href)?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: 'start',
    })
  }

  return (
    <header className="site-header">
      <a className="brand" href="#top" aria-label="云上皮影首页" data-magnetic-target="true">
        <img className="brand__mark" src="/media/home/brand-icon.png" alt="" aria-hidden="true" />
        <span className="brand__name">云上皮影</span>
        <span className="brand__latin">CLOUD-SHADOW</span>
      </a>

      <nav className="desktop-nav" aria-label="首页章节">
        {navigation.map((item) => item.href.startsWith('/') ? (
          <Link key={item.href} to={item.href} data-magnetic-target="true">{item.label}</Link>
        ) : (
          <a key={item.href} href={item.href} data-magnetic-target="true">{item.label}</a>
        ))}
      </nav>

      <Button
        className="header-action"
        variant="contained"
        color="primary"
        component={Link}
        to="/explore"
        endIcon={<ArrowRight size={18} aria-hidden="true" />}
        data-magnetic-target="true"
      >
        开始探索
      </Button>

      <Tooltip title="打开导航">
        <IconButton
          className="mobile-menu-button"
          onClick={() => setOpen(true)}
          aria-label="打开导航"
        >
          <Menu aria-hidden="true" />
        </IconButton>
      </Tooltip>

      <Drawer
        anchor="right"
        open={open}
        onClose={closeMenu}
        slotProps={{ transition: { onExited: completeDrawerNavigation } }}
      >
        <div className="mobile-drawer">
          <div className="mobile-drawer__header">
            <span className="mobile-drawer__brand"><img src="/media/home/brand-icon.png" alt="" aria-hidden="true" />浏览云上皮影</span>
            <Tooltip title="关闭导航">
              <IconButton onClick={closeMenu} aria-label="关闭导航">
                <X aria-hidden="true" />
              </IconButton>
            </Tooltip>
          </div>
          <nav aria-label="移动端首页章节">
            {navigation.map((item, index) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(event) => navigateFromDrawer(event, item.href)}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                {item.label}
              </a>
            ))}
          </nav>
          <Button
            variant="contained"
            component={Link}
            to="/explore"
            onClick={(event) => navigateFromDrawer(event, '/explore')}
            endIcon={<ArrowRight size={18} aria-hidden="true" />}
          >
            开始探索
          </Button>
        </div>
      </Drawer>
    </header>
  )
}
